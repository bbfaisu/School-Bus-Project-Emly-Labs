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
exports.ReportsModule = exports.ReportsController = void 0;
const common_1 = require("@nestjs/common");
const db_service_1 = require("../common/db.service");
const jwt_auth_guard_1 = require("../common/jwt-auth.guard");
function role(req) {
    const u = req.user;
    if (!u)
        throw new common_1.ForbiddenException();
    return u;
}
let ReportsController = class ReportsController {
    constructor(db) {
        this.db = db;
    }
    async buildReport(tripId, tenantId) {
        const trip = (await this.db.query(`SELECT * FROM trips WHERE id=$1`, [tripId]))[0];
        if (!trip)
            throw new common_1.NotFoundException();
        const vehicle = (await this.db.query(`SELECT * FROM vehicles WHERE id=$1`, [trip.vehicle_id]))[0];
        const vrows = await this.db.query(`SELECT id, type, severity, detail, ts,
              ST_X(location::geometry) AS lng, ST_Y(location::geometry) AS lat
         FROM violations WHERE trip_id=$1 ORDER BY ts`, [tripId]);
        const violations = vrows.map((v) => ({
            id: v.id, trip_id: tripId, vehicle_id: trip.vehicle_id, type: v.type,
            severity: v.severity, lng: v.lng, lat: v.lat, detail: v.detail, ts: v.ts,
        }));
        const count = (t) => violations.filter((v) => v.type === t).length;
        const summary = {
            overspeed_count: count('overspeed'),
            sudden_stop_count: count('sudden_stop'),
            rough_ride_count: count('rough_ride'),
            overtake_count: count('overtake'),
            traffic_jam_count: count('traffic_jam'),
            deviation_pct: Number((await this.deviationPct(tripId, tenantId)).toFixed(1)),
        };
        const duration_min = trip.started_at && trip.completed_at
            ? Math.round((new Date(trip.completed_at).getTime() - new Date(trip.started_at).getTime()) / 60000)
            : null;
        const smoothness = await this.smoothness(tripId, tenantId, violations);
        return {
            trip, vehicle, scores: { smoothness },
            violations, summary, duration_min,
        };
    }
    async deviationPct(tripId, tenantId) {
        const r = await this.db.query(`SELECT COALESCE(
        (SELECT 100.0*SUM(CASE WHEN d.dist > COALESCE((SELECT (settings->>'deviation_m')::int FROM tenants WHERE id=$2),40) THEN 1 ELSE 0 END)
                / NULLIF(COUNT(*),0)
         FROM (
           SELECT ST_Distance(p.location, ST_SetSRID(ST_MakeLine(ARRAY_AGG(p.location::geometry) OVER ()),4326)::geography) AS dist
           FROM gps_pings p WHERE p.trip_id=$1
         ) d), 0) AS pct`, [tripId, tenantId]);
        return Number(r[0]?.pct ?? 0);
    }
    // ponytail: local smoothness proxy; AI service can override with richer model.
    async smoothness(_tripId, _tenantId, v) {
        const bad = v.filter((x) => ['sudden_stop', 'rough_ride', 'overtake', 'overspeed'].includes(x.type)).length;
        return Math.max(0, 100 - bad * 8);
    }
    async analyticsSummary(req, days) {
        const u = role(req);
        if (u.role !== 'admin')
            throw new common_1.ForbiddenException('admin only');
        const rangeDays = Number(days || 7);
        // 1. General counts
        const general = await this.db.query(`SELECT COUNT(DISTINCT t.id) as total_trips,
              COUNT(DISTINCT t.vehicle_id) as active_buses,
              (SELECT COUNT(*) FROM violations WHERE tenant_id=$1 AND ts >= NOW() - ($2::int * INTERVAL '1 day')) as total_violations
         FROM trips t
        WHERE t.tenant_id = $1 AND t.created_at >= NOW() - ($2::int * INTERVAL '1 day')`, [u.tenant_id, rangeDays]);
        // 2. Violations type breakdown
        const breakdown = await this.db.query(`SELECT type, COUNT(*) as count
         FROM violations
        WHERE tenant_id = $1 AND ts >= NOW() - ($2::int * INTERVAL '1 day')
        GROUP BY type`, [u.tenant_id, rangeDays]);
        // 3. Driver Leaderboard (Violations count)
        const leaderboard = await this.db.query(`SELECT d.name as driver_name,
              COUNT(DISTINCT t.id) as trips_count,
              COUNT(v.id) as violations_count
         FROM trips t
         JOIN users d ON d.id = t.driver_id
         LEFT JOIN violations v ON v.trip_id = t.id AND v.ts >= NOW() - ($2::int * INTERVAL '1 day')
        WHERE t.tenant_id = $1 AND t.created_at >= NOW() - ($2::int * INTERVAL '1 day')
        GROUP BY d.name
        ORDER BY violations_count ASC, trips_count DESC
        LIMIT 10`, [u.tenant_id, rangeDays]);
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
    async report(req, id) {
        const u = role(req);
        const trip = (await this.db.query(`SELECT tenant_id FROM trips WHERE id=$1`, [id]))[0];
        if (!trip || trip.tenant_id !== u.tenant_id)
            throw new common_1.ForbiddenException();
        return this.buildReport(id, u.tenant_id);
    }
    // RTO / admin: recent violations across the tenant.
    async recentViolations(req, limit) {
        const u = role(req);
        if (u.role !== 'admin')
            throw new common_1.ForbiddenException('admin only');
        const lim = Math.min(Number(limit || 100), 500);
        return this.db.query(`SELECT v.id, v.type, v.severity, v.ts, v.trip_id,
              ST_X(v.location::geometry) AS lng, ST_Y(v.location::geometry) AS lat
         FROM violations v JOIN trips t ON t.id=v.trip_id
        WHERE v.tenant_id=$1 ORDER BY v.ts DESC LIMIT $2`, [u.tenant_id, lim]);
    }
    async list(req, vehicleId) {
        const u = role(req);
        if (u.role !== 'admin')
            throw new common_1.ForbiddenException('admin only');
        return this.db.query(`SELECT t.id, t.status, t.shift, t.started_at, t.completed_at, v.bus_number
         FROM trips t JOIN vehicles v ON v.id=t.vehicle_id
        WHERE t.tenant_id=$1 ORDER BY t.created_at DESC LIMIT 100`, [u.tenant_id]);
    }
    // ponytail: PDF is a stub — returns the same report; wire pdfkit/FCM here in prod.
    async pdf(req, id) {
        const u = role(req);
        const trip = (await this.db.query(`SELECT tenant_id FROM trips WHERE id=$1`, [id]))[0];
        if (!trip || trip.tenant_id !== u.tenant_id)
            throw new common_1.ForbiddenException();
        const report = await this.buildReport(id, u.tenant_id);
        return { format: 'application/json', note: 'PDF stub — render this report to PDF in production', report };
    }
};
exports.ReportsController = ReportsController;
__decorate([
    (0, common_1.Get)('analytics/summary'),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Query)('days')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String]),
    __metadata("design:returntype", Promise)
], ReportsController.prototype, "analyticsSummary", null);
__decorate([
    (0, common_1.Get)(':id'),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Param)('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String]),
    __metadata("design:returntype", Promise)
], ReportsController.prototype, "report", null);
__decorate([
    (0, common_1.Get)('violations/recent'),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Query)('limit')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String]),
    __metadata("design:returntype", Promise)
], ReportsController.prototype, "recentViolations", null);
__decorate([
    (0, common_1.Get)(),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Param)('vehicle_id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String]),
    __metadata("design:returntype", Promise)
], ReportsController.prototype, "list", null);
__decorate([
    (0, common_1.Get)(':id/pdf'),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Param)('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String]),
    __metadata("design:returntype", Promise)
], ReportsController.prototype, "pdf", null);
exports.ReportsController = ReportsController = __decorate([
    (0, common_1.Controller)('reports'),
    (0, common_1.UseGuards)(jwt_auth_guard_1.JwtAuthGuard),
    __metadata("design:paramtypes", [db_service_1.DbService])
], ReportsController);
let ReportsModule = class ReportsModule {
};
exports.ReportsModule = ReportsModule;
exports.ReportsModule = ReportsModule = __decorate([
    (0, common_1.Module)({ controllers: [ReportsController] })
], ReportsModule);
