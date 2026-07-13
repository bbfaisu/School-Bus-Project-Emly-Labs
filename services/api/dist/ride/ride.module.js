"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
var __param = (this && this.__param) || function (paramIndex, decorator) {
    return function (target, key) { decorator(target, key, paramIndex); }
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.RideModule = exports.RideController = void 0;
const common_1 = require("@nestjs/common");
const db_service_1 = require("../common/db.service");
const redis_service_1 = require("../common/redis.service");
const ai_service_1 = require("../common/ai.service");
const jwt_auth_guard_1 = require("../common/jwt-auth.guard");
function role(req) {
    const u = req.user;
    if (!u)
        throw new common_1.ForbiddenException();
    return u;
}
async function assertTripAccess(db, u, tripId) {
    const rows = await db.query(`SELECT tenant_id, driver_id, vehicle_id FROM trips WHERE id=$1`, [tripId]);
    const t = rows[0];
    if (!t)
        throw new common_1.NotFoundException();
    if (t.tenant_id !== u.tenant_id)
        throw new common_1.ForbiddenException();
    if (u.role === 'driver' && t.driver_id !== u.sub)
        throw new common_1.ForbiddenException('not your trip');
    return t;
}
let RideController = class RideController {
    constructor(db, redis, ai) {
        this.db = db;
        this.redis = redis;
        this.ai = ai;
    }
    async create(req, b) {
        const u = role(req);
        if (u.role !== 'driver' && u.role !== 'admin')
            throw new common_1.ForbiddenException('driver only');
        // If a trip is already active for this bus, automatically complete it to allow restarting a fresh trip session
        await this.db.query(`UPDATE trips SET status='completed', completed_at=now() WHERE vehicle_id=$1 AND status IN ('idle', 'checklist', 'in_progress')`, [b.vehicle_id]);
        const def = await this.db.query(`SELECT id FROM routes WHERE vehicle_id=$1 AND is_default=true AND tenant_id=$2 LIMIT 1`, [b.vehicle_id, u.tenant_id]);
        const r = await this.db.query(`INSERT INTO trips (tenant_id, vehicle_id, driver_id, route_id, shift, status)
       VALUES ($1,$2,$3,$4,$5,'idle') RETURNING *`, [u.tenant_id, b.vehicle_id, u.sub, def[0]?.id ?? null, b.shift]);
        return r[0];
    }
    async get(req, id) {
        const u = role(req);
        await assertTripAccess(this.db, u, id);
        const trip = (await this.db.query(`SELECT * FROM trips WHERE id=$1`, [id]))[0];
        const stops = await this.db.query(`SELECT s.id, s.name, s."order", s.radius_m, s.skipped,
              ST_X(s.location::geometry) AS lng, ST_Y(s.location::geometry) AS lat
         FROM stops s JOIN routes r ON r.id=s.route_id
        WHERE r.id = (SELECT route_id FROM trips WHERE id=$1)
        ORDER BY s."order"`, [id]);
        const route = await this.db.query(`SELECT ST_AsGeoJSON(geom)::jsonb AS geojson FROM routes WHERE id=(SELECT route_id FROM trips WHERE id=$1)`, [id]);
        return { trip, stops, route_coords: route[0]?.geojson?.coordinates ?? [] };
    }
    async checklist(req, id, b) {
        const u = role(req);
        await assertTripAccess(this.db, u, id);
        const r = await this.db.query(`UPDATE trips SET status='checklist', checklist=$2::jsonb WHERE id=$1 RETURNING *`, [id, JSON.stringify(b.items)]);
        return r[0];
    }
    async start(req, id) {
        const u = role(req);
        const t = await assertTripAccess(this.db, u, id);
        const r = await this.db.query(`UPDATE trips SET status='in_progress', started_at=now() WHERE id=$1 RETURNING *`, [id]);
        await this.redis.publish(id, 'trip_started', { trip_id: id, tenant_id: t.tenant_id });
        return r[0];
    }
    async complete(req, id) {
        const u = role(req);
        const t = await assertTripAccess(this.db, u, id);
        const r = await this.db.query(`UPDATE trips SET status='completed', completed_at=now() WHERE id=$1 RETURNING *`, [id]);
        // Predetermined path: if no default route exists for the vehicle, promote this ride's trace.
        const hasDefault = await this.db.query(`SELECT 1 FROM routes WHERE vehicle_id=$1 AND is_default=true LIMIT 1`, [t.vehicle_id]);
        if (!hasDefault[0]) {
            await this.db.query(`INSERT INTO routes (tenant_id, vehicle_id, name, is_default, geom)
         SELECT tenant_id, $2, 'Auto '||bus_number, true,
                ST_SetSRID(ST_MakeLine(ARRAY_AGG(location::geometry ORDER BY ts)),4326)
         FROM gps_pings p JOIN vehicles v ON v.id=p.vehicle_id
         WHERE p.trip_id=$1 AND p.vehicle_id=$2
         HAVING COUNT(*) > 1`, [id, t.vehicle_id]);
        }
        return r[0];
    }
    async ping(req, id, b) {
        const u = role(req);
        await assertTripAccess(this.db, u, id);
        const t = (await this.db.query(`SELECT vehicle_id, tenant_id FROM trips WHERE id=$1`, [id]))[0];
        await this.db.query(`INSERT INTO gps_pings (tenant_id, trip_id, vehicle_id, location, speed_kmh, heading, battery_pct,
        accel_x, accel_y, accel_z, gyro_x, gyro_y, gyro_z, ts)
       VALUES ($1,$2,$3, ST_MakePoint($4,$5)::geography, $6,$7,$8,$9,$10,$11,$12,$13,$14, COALESCE($15::timestamptz, now()))`, [
            t.tenant_id, id, t.vehicle_id, b.lng, b.lat, b.speed_kmh ?? null, b.heading ?? null,
            b.battery_pct ?? null, b.accel_x ?? null, b.accel_y ?? null, b.accel_z ?? null,
            b.gyro_x ?? null, b.gyro_y ?? null, b.gyro_z ?? null, b.ts ?? null,
        ]);
        // Tenant settings for thresholds.
        const settings = (await this.db.query(`SELECT (settings->>'max_speed_kmh')::int AS max_speed,
              (settings->>'deviation_m')::int AS dev FROM tenants WHERE id=$1`, [t.tenant_id]))[0];
        const maxSpeed = settings?.max_speed ?? 60;
        // Analyse window via AI service (falls back locally).
        const violations = await this.ai.analyzeWindow(id, t.tenant_id, maxSpeed);
        for (const v of violations) {
            v.vehicle_id = t.vehicle_id;
            const ins = await this.db.query(`INSERT INTO violations (tenant_id, trip_id, vehicle_id, type, severity, location, detail, ts)
         VALUES ($1,$2,$3,$4,$5, ST_MakePoint($6,$7)::geography, $8::jsonb, COALESCE($9::timestamptz, now()))
         RETURNING id`, [
                t.tenant_id, id, t.vehicle_id, v.type, v.severity,
                v.lng ?? b.lng, v.lat ?? b.lat, JSON.stringify(v.detail ?? {}), v.ts ?? null,
            ]);
            v.id = ins[0].id;
            await this.redis.publish(id, 'alert', {
                trip_id: id, tenant_id: t.tenant_id, vehicle_id: t.vehicle_id, type: v.type, severity: v.severity,
                message: violationMessage(v), ts: v.ts ?? new Date().toISOString(),
            });
        }
        // Low battery safeguard.
        if (b.battery_pct != null && b.battery_pct < 15) {
            await this.redis.publish(id, 'alert', {
                trip_id: id, tenant_id: t.tenant_id, vehicle_id: t.vehicle_id, type: 'low_battery', severity: 'critical',
                message: `Driver phone battery at ${b.battery_pct}% — call driver`,
                ts: new Date().toISOString(),
            });
        }
        // Check if the bus is inside a stop geofence
        let stopWait = null;
        const closestStops = await this.db.query(`SELECT s.id, s.name, s.radius_m, 
              ST_Distance(s.location, ST_MakePoint($2, $3)::geography) AS dist
         FROM stops s
         JOIN trips t ON t.route_id = s.route_id
        WHERE t.id = $1 AND s.skipped = false
        ORDER BY dist ASC LIMIT 1`, [id, b.lng, b.lat]);
        const closestStop = closestStops[0];
        if (closestStop && closestStop.dist <= closestStop.radius_m) {
            // Find the first ping in this trip that entered this stop's geofence
            const entryPing = await this.db.query(`SELECT MIN(ts) AS min_ts
           FROM gps_pings
          WHERE trip_id = $1
            AND ST_Distance(location, (SELECT location FROM stops WHERE id = $2)::geography) <= $3`, [id, closestStop.id, closestStop.radius_m]);
            const entryTime = entryPing[0]?.min_ts ? new Date(entryPing[0].min_ts) : new Date();
            const waitSeconds = Math.max(0, Math.round((new Date().getTime() - entryTime.getTime()) / 1000));
            stopWait = {
                stop_name: closestStop.name,
                wait_seconds: waitSeconds,
            };
        }
        // Fan out live position to parents/admins.
        const busNum = (await this.db.query(`SELECT bus_number FROM vehicles WHERE id=$1`, [t.vehicle_id]))[0]?.bus_number;
        await this.redis.publish(id, 'bus:move', {
            trip_id: id, tenant_id: t.tenant_id, vehicle_id: t.vehicle_id, bus_number: busNum, lng: b.lng, lat: b.lat,
            speed_kmh: b.speed_kmh ?? 0, heading: b.heading ?? 0, battery_pct: b.battery_pct ?? 100,
            ts: b.ts ?? new Date().toISOString(),
            stop_wait: stopWait,
        });
        return { ok: true, violations: violations.length };
    }
    async addStop(req, id, b) {
        const u = role(req);
        await assertTripAccess(this.db, u, id);
        const trip = (await this.db.query(`SELECT route_id, tenant_id, vehicle_id FROM trips WHERE id=$1`, [id]))[0];
        if (!trip)
            throw new common_1.NotFoundException('Trip not found');
        let routeId = trip.route_id;
        if (!routeId) {
            // Create ad-hoc route if none exists
            const newRoute = await this.db.query(`INSERT INTO routes (tenant_id, vehicle_id, name, is_default)
         VALUES ($1, $2, $3, false) RETURNING id`, [trip.tenant_id, trip.vehicle_id, `Ad-hoc Route for Trip ${id.substring(0, 8)}`]);
            routeId = newRoute[0].id;
            // Link route to trip
            await this.db.query(`UPDATE trips SET route_id=$1 WHERE id=$2`, [routeId, id]);
        }
        // Get max order
        const maxOrderRow = await this.db.query(`SELECT COALESCE(MAX("order"), 0) as max_order FROM stops WHERE route_id=$1`, [routeId]);
        const order = maxOrderRow[0].max_order + 1;
        const radius = b.radius_m || 50;
        const r = await this.db.query(`INSERT INTO stops (tenant_id, route_id, name, "order", location, radius_m)
       VALUES ($1, $2, $3, $4, ST_MakePoint($5, $6)::geography, $7)
       RETURNING id, name, "order", radius_m, ST_X(location::geometry) as lng, ST_Y(location::geometry) as lat`, [trip.tenant_id, routeId, b.name, order, b.lng, b.lat, radius]);
        // Broadcast update so map users reload stops
        await this.redis.publish(id, 'stops:updated', { trip_id: id });
        return r[0];
    }
    async violations(req, id) {
        const u = role(req);
        await assertTripAccess(this.db, u, id);
        return this.db.query(`SELECT id, type, severity, detail, ts,
              ST_X(location::geometry) AS lng, ST_Y(location::geometry) AS lat
         FROM violations WHERE trip_id=$1 ORDER BY ts`, [id]);
    }
    // Parent marks a stop absent -> skip it, notify driver.
    async markAbsent(req, id, stopId) {
        const u = role(req);
        if (u.role !== 'parent' && u.role !== 'admin')
            throw new common_1.ForbiddenException('parent only');
        await assertTripAccess(this.db, u, id);
        await this.db.tx(async (q) => {
            await q(`INSERT INTO absences (tenant_id, trip_id, stop_id) VALUES ($1,$2,$3)
              ON CONFLICT (trip_id, stop_id) DO NOTHING`, [u.tenant_id, id, stopId]);
            await q(`UPDATE stops SET skipped=true WHERE id=$1`, [stopId]);
        });
        const stop = (await this.db.query(`SELECT name FROM stops WHERE id=$1`, [stopId]))[0];
        await this.redis.publish(id, 'absent', {
            trip_id: id, tenant_id: u.tenant_id, stop_id: stopId, stop_name: stop?.name, message: `Stop ${stop?.name} marked absent — skip it`,
            ts: new Date().toISOString(),
        });
        return { ok: true };
    }
};
exports.RideController = RideController;
__decorate([
    (0, common_1.Post)(),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", Promise)
], RideController.prototype, "create", null);
__decorate([
    (0, common_1.Get)(':id'),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Param)('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String]),
    __metadata("design:returntype", Promise)
], RideController.prototype, "get", null);
__decorate([
    (0, common_1.Patch)(':id/checklist'),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Param)('id')),
    __param(2, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, Object]),
    __metadata("design:returntype", Promise)
], RideController.prototype, "checklist", null);
__decorate([
    (0, common_1.Patch)(':id/start'),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Param)('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String]),
    __metadata("design:returntype", Promise)
], RideController.prototype, "start", null);
__decorate([
    (0, common_1.Patch)(':id/complete'),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Param)('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String]),
    __metadata("design:returntype", Promise)
], RideController.prototype, "complete", null);
__decorate([
    (0, common_1.Post)(':id/ping'),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Param)('id')),
    __param(2, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, Object]),
    __metadata("design:returntype", Promise)
], RideController.prototype, "ping", null);
__decorate([
    (0, common_1.Post)(':id/stops'),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Param)('id')),
    __param(2, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, Object]),
    __metadata("design:returntype", Promise)
], RideController.prototype, "addStop", null);
__decorate([
    (0, common_1.Get)(':id/violations'),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Param)('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String]),
    __metadata("design:returntype", Promise)
], RideController.prototype, "violations", null);
__decorate([
    (0, common_1.Post)(':id/stops/:stopId/absent'),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Param)('id')),
    __param(2, (0, common_1.Param)('stopId')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, String]),
    __metadata("design:returntype", Promise)
], RideController.prototype, "markAbsent", null);
exports.RideController = RideController = __decorate([
    (0, common_1.Controller)('trips'),
    (0, common_1.UseGuards)(jwt_auth_guard_1.JwtAuthGuard),
    __metadata("design:paramtypes", [db_service_1.DbService,
        redis_service_1.RedisService,
        ai_service_1.AiService])
], RideController);
function violationMessage(v) {
    switch (v.type) {
        case 'overspeed': return `Over-speeding at ${Math.round(Number(v.detail?.speed_kmh ?? 0))} km/h`;
        case 'sudden_stop': return 'Sudden stop detected';
        case 'rough_ride': return 'Rough ride segment';
        case 'overtake': return 'Possible unsafe overtake maneuver';
        case 'deviation': return 'Route deviation';
        case 'traffic_jam': return 'Traffic jam detected';
        case 'low_battery': return 'Low battery';
        default: return v.type;
    }
}
let RideModule = class RideModule {
};
exports.RideModule = RideModule;
exports.RideModule = RideModule = __decorate([
    (0, common_1.Module)({ controllers: [RideController] })
], RideModule);
