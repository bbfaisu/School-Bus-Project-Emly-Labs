import {
  Module,
  Controller,
  Post,
  Get,
  Patch,
  Body,
  Param,
  Query,
  Req,
  UseGuards,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { Request } from 'express';
import { DbService } from '../common/db.service';
import { JwtAuthGuard, AuthUser } from '../common/jwt-auth.guard';

function adminOnly(req: Request) {
  const u = req.user as AuthUser | undefined;
  if (!u || u.role !== 'admin') throw new ForbiddenException('admin only');
  return u;
}

@Controller('admin')
@UseGuards(JwtAuthGuard)
export class AdminController {
  constructor(private readonly db: DbService) {}

  @Post('schools')
  async createSchool(@Req() req: Request, @Body() b: { name: string; address?: string }) {
    const u = adminOnly(req);
    const r = await this.db.query(
      `INSERT INTO schools (tenant_id, name, address) VALUES ($1,$2,$3) RETURNING *`,
      [u.tenant_id, b.name, b.address ?? null],
    );
    return r[0];
  }

  @Get('schools')
  async listSchools(@Req() req: Request) {
    const u = adminOnly(req);
    return this.db.query(`SELECT * FROM schools WHERE tenant_id=$1 ORDER BY name`, [u.tenant_id]);
  }

  @Post('vehicles')
  async createVehicle(@Req() req: Request, @Body() b: { bus_number: string; school_id?: string; rc_expiry?: string; insurance_expiry?: string }) {
    const u = adminOnly(req);
    const r = await this.db.query(
      `INSERT INTO vehicles (tenant_id, school_id, bus_number, rc_expiry, insurance_expiry)
       VALUES ($1,$2,$3,$4,$5) RETURNING *`,
      [u.tenant_id, b.school_id ?? null, b.bus_number, b.rc_expiry ?? null, b.insurance_expiry ?? null],
    );
    return r[0];
  }

  @Get('vehicles')
  async listVehicles(@Req() req: Request) {
    const u = adminOnly(req);
    return this.db.query(`SELECT * FROM vehicles WHERE tenant_id=$1 ORDER BY bus_number`, [u.tenant_id]);
  }

  @Post('drivers')
  async createDriver(@Req() req: Request, @Body() b: { name: string; email: string; phone?: string; password: string }) {
    const u = adminOnly(req);
    const salt = require('crypto').randomBytes(8).toString('hex');
    const hash = require('crypto').scryptSync(b.password, salt, 32).toString('hex');
    const r = await this.db.query(
      `INSERT INTO users (tenant_id, role, name, email, phone, password_hash)
       VALUES ($1,'driver',$2,$3,$4,$5) RETURNING id, name, email, phone`,
      [u.tenant_id, b.name, b.email, b.phone ?? null, `${salt}:${hash}`],
    );
    return r[0];
  }

  @Post('assignments')
  async assign(@Req() req: Request, @Body() b: { driver_id: string; vehicle_id: string }) {
    const u = adminOnly(req);
    return this.db.tx(async (q) => {
      await q(`UPDATE assignments SET active=false WHERE vehicle_id=$1 AND active=true`, [b.vehicle_id]);
      const r = await q(
        `INSERT INTO assignments (tenant_id, driver_id, vehicle_id, active)
         VALUES ($1,$2,$3,true) RETURNING *`,
        [u.tenant_id, b.driver_id, b.vehicle_id],
      );
      return r[0];
    });
  }

  // Route = predetermined path. coordinates: [[lng,lat],...]
  @Post('routes')
  async createRoute(@Req() req: Request, @Body() b: { name: string; coordinates: [number, number][]; vehicle_id?: string; school_id?: string; is_default?: boolean }) {
    const u = adminOnly(req);
    if (!b.coordinates?.length) throw new NotFoundException('coordinates required');
    const geojson = JSON.stringify({ type: 'LineString', coordinates: b.coordinates });
    const r = await this.db.query(
      `INSERT INTO routes (tenant_id, vehicle_id, school_id, name, is_default, geom)
       VALUES ($1,$2,$3,$4,$5, ST_GeomFromGeoJSON($6)) RETURNING id, name, is_default`,
      [u.tenant_id, b.vehicle_id ?? null, b.school_id ?? null, b.name, b.is_default ?? false, geojson],
    );
    return r[0];
  }

  @Get('routes')
  async listRoutes(@Req() req: Request, @Query('vehicle_id') vehicleId?: string) {
    const u = adminOnly(req);
    const rows = await this.db.query(
      `SELECT id, name, is_default,
              ST_AsGeoJSON(geom)::jsonb AS geojson
         FROM routes WHERE tenant_id=$1 ${vehicleId ? 'AND vehicle_id=$2' : ''} ORDER BY is_default DESC`,
      vehicleId ? [u.tenant_id, vehicleId] : [u.tenant_id],
    );
    return rows.map((r: any) => ({ ...r, coordinates: r.geojson?.coordinates ?? [] }));
  }

  // Promote a route to the predetermined default for its vehicle.
  @Patch('routes/:id/promote')
  async promoteRoute(@Req() req: Request, @Param('id') id: string) {
    const u = adminOnly(req);
    return this.db.tx(async (q) => {
      const route = await q(`SELECT vehicle_id FROM routes WHERE id=$1 AND tenant_id=$2`, [id, u.tenant_id]);
      if (!route[0]) throw new NotFoundException();
      const vid = route[0].vehicle_id;
      if (vid) await q(`UPDATE routes SET is_default=false WHERE vehicle_id=$1 AND tenant_id=$2`, [vid, u.tenant_id]);
      const r = await q(`UPDATE routes SET is_default=true WHERE id=$1 RETURNING id, is_default`, [id]);
      return r[0];
    });
  }

  @Post('routes/:id/stops')
  async createStops(@Req() req: Request, @Param('id') id: string, @Body() b: { stops: { name: string; lng: number; lat: number; radius_m?: number }[] }) {
    const u = adminOnly(req);
    const out: any[] = [];
    for (let i = 0; i < b.stops.length; i++) {
      const s = b.stops[i];
      const r = await this.db.query(
        `INSERT INTO stops (tenant_id, route_id, name, "order", location, radius_m)
         VALUES ($1,$2,$3,$4, ST_MakePoint($5,$6)::geography, $7) RETURNING *`,
        [u.tenant_id, id, s.name, i + 1, s.lng, s.lat, s.radius_m ?? 50],
      );
      out.push(r[0]);
    }
    return out;
  }

  @Get('routes/:id/stops')
  async listStops(@Req() req: Request, @Param('id') id: string) {
    const u = adminOnly(req);
    return this.db.query(
      `SELECT id, route_id, name, "order", radius_m, skipped,
              ST_X(location::geometry) AS lng, ST_Y(location::geometry) AS lat
         FROM stops WHERE route_id=$1 ORDER BY "order"`,
      [id],
    );
  }

  @Get('drivers')
  async listDrivers(@Req() req: Request) {
    const u = adminOnly(req);
    return this.db.query(
      `SELECT id, name, email, phone, created_at FROM users WHERE tenant_id=$1 AND role='driver' ORDER BY name`,
      [u.tenant_id],
    );
  }

  @Get('assignments')
  async listAssignments(@Req() req: Request) {
    const u = adminOnly(req);
    return this.db.query(
      `SELECT a.id, a.active, a.created_at,
              d.name as driver_name, d.email as driver_email,
              v.bus_number
         FROM assignments a
         JOIN users d ON d.id = a.driver_id
         JOIN vehicles v ON v.id = a.vehicle_id
        WHERE a.tenant_id = $1 AND a.active = true
        ORDER BY a.created_at DESC`,
      [u.tenant_id],
    );
  }

  @Get('active-trips')
  async listActiveTrips(@Req() req: Request) {
    const u = adminOnly(req);
    return this.db.query(
      `SELECT t.id, t.status, t.shift, t.started_at,
              v.bus_number, d.name as driver_name
         FROM trips t
         JOIN vehicles v ON v.id = t.vehicle_id
         LEFT JOIN users d ON d.id = t.driver_id
        WHERE t.tenant_id = $1 AND t.status = 'in_progress'
        ORDER BY t.started_at DESC`,
      [u.tenant_id],
    );
  }
}

// Public school discovery (no auth) — used by apps at launch.
@Controller('schools')
export class SchoolsPublicController {
  constructor(private readonly db: DbService) {}

  @Get('search')
  async search(@Query('q') q: string) {
    const rows = await this.db.query(
      `SELECT t.id AS tenant_id, t.name AS tenant_name, t.slug, t.branding,
              s.id AS school_id, s.name AS school_name
         FROM schools s JOIN tenants t ON t.id = s.tenant_id
        WHERE s.name ILIKE $1 OR t.name ILIKE $1 OR t.slug ILIKE $1
        LIMIT 20`,
      [`%${q ?? ''}%`],
    );
    return rows;
  }

  @Get(':id/config')
  async config(@Param('id') id: string) {
    const rows = await this.db.query(
      `SELECT t.id AS tenant_id, t.name, t.branding, t.settings, s.name AS school_name
         FROM schools s JOIN tenants t ON t.id = s.tenant_id WHERE s.id=$1`,
      [id],
    );
    return rows[0] ?? null;
  }
}

@Module({
  controllers: [AdminController, SchoolsPublicController],
  providers: [],
})
export class AdminModule {}
