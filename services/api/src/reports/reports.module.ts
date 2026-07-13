import {
  Module,
  Controller,
  Get,
  Param,
  Req,
  Query,
  Body,
  Post,
  UseGuards,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { Request } from 'express';
import { DbService } from '../common/db.service';
import { JwtAuthGuard, AuthUser } from '../common/jwt-auth.guard';
import { RideReport, Violation, ViolationType } from '@safebus/types';

function role(req: Request): AuthUser {
  const u = req.user as AuthUser | undefined;
  if (!u) throw new ForbiddenException();
  return u;
}

@Controller('reports')
@UseGuards(JwtAuthGuard)
export class ReportsController {
  constructor(private readonly db: DbService) {}

  private async buildReport(tripId: string, tenantId: string): Promise<RideReport> {
    const trip = (await this.db.query(`SELECT * FROM trips WHERE id=$1`, [tripId]))[0];
    if (!trip) throw new NotFoundException();
    const vehicle = (await this.db.query(`SELECT * FROM vehicles WHERE id=$1`, [trip.vehicle_id]))[0];
    const vrows = await this.db.query<Violation>(
      `SELECT id, type, severity, detail, ts,
              ST_X(location::geometry) AS lng, ST_Y(location::geometry) AS lat
         FROM violations WHERE trip_id=$1 ORDER BY ts`,
      [tripId],
    );
    const violations: Violation[] = vrows.map((v: any) => ({
      id: v.id, trip_id: tripId, vehicle_id: trip.vehicle_id, type: v.type as ViolationType,
      severity: v.severity, lng: v.lng, lat: v.lat, detail: v.detail, ts: v.ts,
    }));

    const count = (t: string) => violations.filter((v) => v.type === t).length;
    const summary = {
      overspeed_count: count('overspeed'),
      sudden_stop_count: count('sudden_stop'),
      rough_ride_count: count('rough_ride'),
      overtake_count: count('overtake'),
      traffic_jam_count: count('traffic_jam'),
      deviation_pct: Number((await this.deviationPct(tripId, tenantId)).toFixed(1)),
    };

    const duration_min =
      trip.started_at && trip.completed_at
        ? Math.round((new Date(trip.completed_at).getTime() - new Date(trip.started_at).getTime()) / 60000)
        : null;

    const smoothness = await this.smoothness(tripId, tenantId, violations);

    return {
      trip, vehicle, scores: { smoothness },
      violations, summary, duration_min,
    };
  }

  private async deviationPct(tripId: string, tenantId: string): Promise<number> {
    const r = await this.db.query<{ pct: number }>(
      `SELECT COALESCE(
        (SELECT 100.0*SUM(CASE WHEN d.dist > COALESCE((SELECT (settings->>'deviation_m')::int FROM tenants WHERE id=$2),40) THEN 1 ELSE 0 END)
                / NULLIF(COUNT(*),0)
         FROM (
           SELECT ST_Distance(p.location, ST_SetSRID(ST_MakeLine(ARRAY_AGG(p.location::geometry) OVER ()),4326)::geography) AS dist
           FROM gps_pings p WHERE p.trip_id=$1
         ) d), 0) AS pct`,
      [tripId, tenantId],
    );
    return Number(r[0]?.pct ?? 0);
  }

  // ponytail: local smoothness proxy; AI service can override with richer model.
  private async smoothness(_tripId: string, _tenantId: string, v: Violation[]): Promise<number> {
    const bad = v.filter((x) => ['sudden_stop', 'rough_ride', 'overtake', 'overspeed'].includes(x.type)).length;
    return Math.max(0, 100 - bad * 8);
  }

  @Get('analytics/summary')
  async analyticsSummary(@Req() req: Request, @Query('days') days?: string) {
    const u = role(req);
    if (u.role !== 'admin') throw new ForbiddenException('admin only');
    
    const rangeDays = Number(days || 7);
    
    // 1. General counts
    const general = await this.db.query(
      `SELECT COUNT(DISTINCT t.id) as total_trips,
              COUNT(DISTINCT t.vehicle_id) as active_buses,
              (SELECT COUNT(*) FROM violations WHERE tenant_id=$1 AND ts >= NOW() - ($2::int * INTERVAL '1 day')) as total_violations
         FROM trips t
        WHERE t.tenant_id = $1 AND t.created_at >= NOW() - ($2::int * INTERVAL '1 day')`,
      [u.tenant_id, rangeDays],
    );

    // 2. Violations type breakdown
    const breakdown = await this.db.query(
      `SELECT type, COUNT(*) as count
         FROM violations
        WHERE tenant_id = $1 AND ts >= NOW() - ($2::int * INTERVAL '1 day')
        GROUP BY type`,
      [u.tenant_id, rangeDays],
    );

    // 3. Driver Leaderboard (Violations count)
    const leaderboard = await this.db.query(
      `SELECT d.name as driver_name,
              COUNT(DISTINCT t.id) as trips_count,
              COUNT(v.id) as violations_count
         FROM trips t
         JOIN users d ON d.id = t.driver_id
         LEFT JOIN violations v ON v.trip_id = t.id AND v.ts >= NOW() - ($2::int * INTERVAL '1 day')
        WHERE t.tenant_id = $1 AND t.created_at >= NOW() - ($2::int * INTERVAL '1 day')
        GROUP BY d.name
        ORDER BY violations_count ASC, trips_count DESC
        LIMIT 10`,
      [u.tenant_id, rangeDays],
    );

    return {
      range_days: rangeDays,
      summary: {
        total_trips: Number(general[0]?.total_trips || 0),
        active_buses: Number(general[0]?.active_buses || 0),
        total_violations: Number(general[0]?.total_violations || 0),
      },
      breakdown,
      leaderboard,
    };
  }

  @Get(':id')
  async report(@Req() req: Request, @Param('id') id: string) {
    const u = role(req);
    const trip = (await this.db.query(`SELECT tenant_id FROM trips WHERE id=$1`, [id]))[0];
    if (!trip || trip.tenant_id !== u.tenant_id) throw new ForbiddenException();
    return this.buildReport(id, u.tenant_id);
  }

  // RTO / admin: recent violations across the tenant.
  @Get('violations/recent')
  async recentViolations(@Req() req: Request, @Query('limit') limit?: string) {
    const u = role(req);
    if (u.role !== 'admin') throw new ForbiddenException('admin only');
    const lim = Math.min(Number(limit || 100), 500);
    return this.db.query(
      `SELECT v.id, v.type, v.severity, v.ts, v.trip_id,
              ST_X(v.location::geometry) AS lng, ST_Y(v.location::geometry) AS lat
         FROM violations v JOIN trips t ON t.id=v.trip_id
        WHERE v.tenant_id=$1 ORDER BY v.ts DESC LIMIT $2`,
      [u.tenant_id, lim],
    );
  }

  @Get()
  async list(@Req() req: Request, @Param('vehicle_id') vehicleId?: string) {
    const u = role(req);
    if (u.role !== 'admin') throw new ForbiddenException('admin only');
    return this.db.query(
      `SELECT t.id, t.status, t.shift, t.started_at, t.completed_at, v.bus_number
         FROM trips t JOIN vehicles v ON v.id=t.vehicle_id
        WHERE t.tenant_id=$1 ORDER BY t.created_at DESC LIMIT 100`,
      [u.tenant_id],
    );
  }

  // ponytail: PDF is a stub — returns the same report; wire pdfkit/FCM here in prod.
  @Get(':id/pdf')
  async pdf(@Req() req: Request, @Param('id') id: string) {
    const u = role(req);
    const trip = (await this.db.query(`SELECT tenant_id FROM trips WHERE id=$1`, [id]))[0];
    if (!trip || trip.tenant_id !== u.tenant_id) throw new ForbiddenException();
    const report = await this.buildReport(id, u.tenant_id);
    return { format: 'application/json', note: 'PDF stub — render this report to PDF in production', report };
  }
}

@Module({ controllers: [ReportsController] })
export class ReportsModule {}
