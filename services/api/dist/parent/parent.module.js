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
exports.ParentModule = exports.ParentController = void 0;
const common_1 = require("@nestjs/common");
const db_service_1 = require("../common/db.service");
const jwt_auth_guard_1 = require("../common/jwt-auth.guard");
function role(req) {
    const u = req.user;
    if (!u)
        throw new common_1.ForbiddenException();
    return u;
}
let ParentController = class ParentController {
    constructor(db) {
        this.db = db;
    }
    // Parent finds a bus by number within their tenant.
    async search(req, q) {
        const u = role(req);
        if (u.role !== 'parent' && u.role !== 'admin')
            throw new common_1.ForbiddenException('parent only');
        return this.db.query(`SELECT id, bus_number, school_id FROM vehicles
        WHERE tenant_id=$1 AND bus_number ILIKE $2 LIMIT 20`, [u.tenant_id, `%${q ?? ''}%`]);
    }
    // Current live trip for a vehicle (so the parent can subscribe to its socket room).
    async activeTrip(req, id) {
        const u = role(req);
        const rows = await this.db.query(`SELECT t.* FROM trips t WHERE t.vehicle_id=$1 AND t.status='in_progress' AND t.tenant_id=$2
       ORDER BY t.created_at DESC LIMIT 1`, [id, u.tenant_id]);
        return rows[0] ?? null;
    }
    // Stops for a vehicle's active route.
    async stops(req, id) {
        const u = role(req);
        const rows = await this.db.query(`SELECT s.id, s.name, s."order", s.radius_m, s.skipped,
              ST_X(s.location::geometry) AS lng, ST_Y(s.location::geometry) AS lat
         FROM stops s
         JOIN routes r ON r.id = s.route_id
         JOIN trips t ON t.route_id = r.id
        WHERE t.vehicle_id=$1 AND t.status='in_progress' AND t.tenant_id=$2
        ORDER BY s."order" LIMIT 1`, [id, u.tenant_id]);
        return rows;
    }
    // ETA of bus arrival at a chosen stop (distance along route / current speed).
    async eta(req, id, stopId) {
        const u = role(req);
        if (!stopId)
            throw new common_1.NotFoundException('stop_id required');
        const rows = await this.db.query(`SELECT ST_X(b.location::geometry) AS bus_lng, ST_Y(b.location::geometry) AS bus_lat,
              b.speed_kmh AS speed,
              ST_X(s.location::geometry) AS stop_lng, ST_Y(s.location::geometry) AS stop_lat, s.name AS stop_name
         FROM (SELECT * FROM gps_pings WHERE trip_id=$1 ORDER BY ts DESC LIMIT 1) b
         CROSS JOIN stops s
        WHERE s.id=$2`, [id, stopId]);
        const r = rows[0];
        if (!r)
            throw new common_1.NotFoundException('no live position');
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
    async complain(req, b) {
        const u = role(req);
        const r = await this.db.query(`INSERT INTO complaints (tenant_id, reporter_id, vehicle_id, category, description, media_urls)
       VALUES ($1,$2,$3,$4,$5,$6) RETURNING *`, [u.tenant_id, u.sub, b.vehicle_id ?? null, b.category ?? null, b.description, b.media_urls ?? []]);
        return r[0];
    }
};
exports.ParentController = ParentController;
__decorate([
    (0, common_1.Get)('vehicles/search'),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Query)('q')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String]),
    __metadata("design:returntype", Promise)
], ParentController.prototype, "search", null);
__decorate([
    (0, common_1.Get)('vehicles/:id/active-trip'),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Param)('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String]),
    __metadata("design:returntype", Promise)
], ParentController.prototype, "activeTrip", null);
__decorate([
    (0, common_1.Get)('vehicles/:id/stops'),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Param)('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String]),
    __metadata("design:returntype", Promise)
], ParentController.prototype, "stops", null);
__decorate([
    (0, common_1.Get)('trips/:id/eta'),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Param)('id')),
    __param(2, (0, common_1.Query)('stop_id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, String]),
    __metadata("design:returntype", Promise)
], ParentController.prototype, "eta", null);
__decorate([
    (0, common_1.Post)('complaints'),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", Promise)
], ParentController.prototype, "complain", null);
exports.ParentController = ParentController = __decorate([
    (0, common_1.Controller)(),
    (0, common_1.UseGuards)(jwt_auth_guard_1.JwtAuthGuard),
    __metadata("design:paramtypes", [db_service_1.DbService])
], ParentController);
function haversine(lat1, lon1, lat2, lon2) {
    const R = 6371000;
    const dLat = ((lat2 - lat1) * Math.PI) / 180;
    const dLon = ((lon2 - lon1) * Math.PI) / 180;
    const a = Math.sin(dLat / 2) ** 2 + Math.cos((lat1 * Math.PI) / 180) * Math.cos((lat2 * Math.PI) / 180) * Math.sin(dLon / 2) ** 2;
    return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}
let ParentModule = class ParentModule {
};
exports.ParentModule = ParentModule;
exports.ParentModule = ParentModule = __decorate([
    (0, common_1.Module)({ controllers: [ParentController] })
], ParentModule);
