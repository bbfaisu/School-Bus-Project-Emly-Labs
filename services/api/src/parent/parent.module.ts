import {
  Module,
  Controller,
  Get,
  Post,
  Param,
  Query,
  Body,
  Req,
  UseGuards,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { Request } from 'express';
import { DbService } from '../common/db.service';
import { JwtAuthGuard, AuthUser } from '../common/jwt-auth.guard';
import { EtaPayload } from '@safebus/types';

function role(req: Request): AuthUser {
  const u = req.user as AuthUser | undefined;
  if (!u) throw new ForbiddenException();
  return u;
}

@Controller()
@UseGuards(JwtAuthGuard)
export class ParentController {
  constructor(private readonly db: DbService) {}

  // Parent finds a bus by number within their tenant.
  @Get('vehicles/search')
  async search(@Req() req: Request, @Query('q') q: string) {
    const u = role(req);
    if (u.role !== 'parent' && u.role !== 'admin') throw new ForbiddenException('parent only');
    return this.db.query(
      `SELECT id, bus_number, school_id FROM vehicles
        WHERE tenant_id=$1 AND bus_number ILIKE $2 LIMIT 20`,
      [u.tenant_id, `%${q ?? ''}%`],
    );
  }

  // Current live trip for a vehicle (so the parent can subscribe to its socket room).
  @Get('vehicles/:id/active-trip')
  async activeTrip(@Req() req: Request, @Param('id') id: string) {
    const u = role(req);
    const rows = await this.db.query(
      `SELECT t.* FROM trips t WHERE t.vehicle_id=$1 AND t.status='in_progress' AND t.tenant_id=$2
       ORDER BY t.created_at DESC LIMIT 1`,
      [id, u.tenant_id],
    );
    return rows[0] ?? null;
  }

  // Stops for a vehicle's active route.
  @Get('vehicles/:id/stops')
  async stops(@Req() req: Request, @Param('id') id: string) {
    const u = role(req);
    const rows = await this.db.query(
      `SELECT s.id, s.name, s."order", s.radius_m, s.skipped,
              ST_X(s.location::geometry) AS lng, ST_Y(s.location::geometry) AS lat
         FROM stops s
         JOIN routes r ON r.id = s.route_id
         JOIN trips t ON t.route_id = r.id
        WHERE t.vehicle_id=$1 AND t.status='in_progress' AND t.tenant_id=$2
        ORDER BY s."order" LIMIT 1`,
      [id, u.tenant_id],
    );
    return rows;
  }

  // ETA of bus arrival at a chosen stop (distance along route / current speed).
  @Get('trips/:id/eta')
  async eta(@Req() req: Request, @Param('id') id: string, @Query('stop_id') stopId: string): Promise<EtaPayload> {
    const u = role(req);
    if (!stopId) throw new NotFoundException('stop_id required');
    const rows = await this.db.query<{
      bus_lng: number; bus_lat: number; speed: number;
      stop_lng: number; stop_lat: number; stop_name: string;
    }>(
      `SELECT ST_X(b.location::geometry) AS bus_lng, ST_Y(b.location::geometry) AS bus_lat,
              b.speed_kmh AS speed,
              ST_X(s.location::geometry) AS stop_lng, ST_Y(s.location::geometry) AS stop_lat, s.name AS stop_name
         FROM (SELECT * FROM gps_pings WHERE trip_id=$1 ORDER BY ts DESC LIMIT 1) b
         CROSS JOIN stops s
        WHERE s.id=$2`,
      [id, stopId],
    );
    const r = rows[0];
    if (!r) throw new NotFoundException('no live position');
    const distM = haversine(r.bus_lat, r.bus_lng, r.stop_lat, r.stop_lng);
    const speedMs = (r.speed || 0) / 3.6;
    let etaMin = speedMs > 0.5 ? distM / (speedMs * 60) : distM / (8.33 * 60); // fallback ~30km/h
    etaMin = Math.max(0, Math.round(etaMin));
    return {
      trip_id: id, stop_id: stopId, stop_name: r.stop_name,
      eta_min: etaMin, confidence_min: Math.round(etaMin * 0.2),
      distance_m: Math.round(distM),
    };
  }

  @Post('complaints')
  async complain(@Req() req: Request, @Body() b: { vehicle_id?: string; category?: string; description: string; media_urls?: string[] }) {
    const u = role(req);
    const r = await this.db.query(
      `INSERT INTO complaints (tenant_id, reporter_id, vehicle_id, category, description, media_urls)
       VALUES ($1,$2,$3,$4,$5,$6) RETURNING *`,
      [u.tenant_id, u.sub, b.vehicle_id ?? null, b.category ?? null, b.description, b.media_urls ?? []],
    );
    return r[0];
  }
}

function haversine(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371000;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a = Math.sin(dLat / 2) ** 2 + Math.cos((lat1 * Math.PI) / 180) * Math.cos((lat2 * Math.PI) / 180) * Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

@Module({ controllers: [ParentController] })
export class ParentModule {}
