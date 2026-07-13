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
exports.AdminModule = exports.SchoolsPublicController = exports.AdminController = void 0;
const common_1 = require("@nestjs/common");
const db_service_1 = require("../common/db.service");
const jwt_auth_guard_1 = require("../common/jwt-auth.guard");
function adminOnly(req) {
    const u = req.user;
    if (!u || u.role !== 'admin')
        throw new common_1.ForbiddenException('admin only');
    return u;
}
let AdminController = class AdminController {
    constructor(db) {
        this.db = db;
    }
    async createSchool(req, b) {
        const u = adminOnly(req);
        const r = await this.db.query(`INSERT INTO schools (tenant_id, name, address) VALUES ($1,$2,$3) RETURNING *`, [u.tenant_id, b.name, b.address ?? null]);
        return r[0];
    }
    async listSchools(req) {
        const u = adminOnly(req);
        return this.db.query(`SELECT * FROM schools WHERE tenant_id=$1 ORDER BY name`, [u.tenant_id]);
    }
    async createVehicle(req, b) {
        const u = adminOnly(req);
        const r = await this.db.query(`INSERT INTO vehicles (tenant_id, school_id, bus_number, rc_expiry, insurance_expiry)
       VALUES ($1,$2,$3,$4,$5) RETURNING *`, [u.tenant_id, b.school_id ?? null, b.bus_number, b.rc_expiry ?? null, b.insurance_expiry ?? null]);
        return r[0];
    }
    async listVehicles(req) {
        const u = adminOnly(req);
        return this.db.query(`SELECT * FROM vehicles WHERE tenant_id=$1 ORDER BY bus_number`, [u.tenant_id]);
    }
    async createDriver(req, b) {
        const u = adminOnly(req);
        const salt = require('crypto').randomBytes(8).toString('hex');
        const hash = require('crypto').scryptSync(b.password, salt, 32).toString('hex');
        const r = await this.db.query(`INSERT INTO users (tenant_id, role, name, email, phone, password_hash)
       VALUES ($1,'driver',$2,$3,$4,$5) RETURNING id, name, email, phone`, [u.tenant_id, b.name, b.email, b.phone ?? null, `${salt}:${hash}`]);
        return r[0];
    }
    async assign(req, b) {
        const u = adminOnly(req);
        return this.db.tx(async (q) => {
            await q(`UPDATE assignments SET active=false WHERE vehicle_id=$1 AND active=true`, [b.vehicle_id]);
            const r = await q(`INSERT INTO assignments (tenant_id, driver_id, vehicle_id, active)
         VALUES ($1,$2,$3,true) RETURNING *`, [u.tenant_id, b.driver_id, b.vehicle_id]);
            return r[0];
        });
    }
    // Route = predetermined path. coordinates: [[lng,lat],...]
    async createRoute(req, b) {
        const u = adminOnly(req);
        if (!b.coordinates?.length)
            throw new common_1.NotFoundException('coordinates required');
        const geojson = JSON.stringify({ type: 'LineString', coordinates: b.coordinates });
        const r = await this.db.query(`INSERT INTO routes (tenant_id, vehicle_id, school_id, name, is_default, geom)
       VALUES ($1,$2,$3,$4,$5, ST_GeomFromGeoJSON($6)) RETURNING id, name, is_default`, [u.tenant_id, b.vehicle_id ?? null, b.school_id ?? null, b.name, b.is_default ?? false, geojson]);
        return r[0];
    }
    async listRoutes(req, vehicleId) {
        const u = adminOnly(req);
        const rows = await this.db.query(`SELECT id, name, is_default,
              ST_AsGeoJSON(geom)::jsonb AS geojson
         FROM routes WHERE tenant_id=$1 ${vehicleId ? 'AND vehicle_id=$2' : ''} ORDER BY is_default DESC`, vehicleId ? [u.tenant_id, vehicleId] : [u.tenant_id]);
        return rows.map((r) => ({ ...r, coordinates: r.geojson?.coordinates ?? [] }));
    }
    // Promote a route to the predetermined default for its vehicle.
    async promoteRoute(req, id) {
        const u = adminOnly(req);
        return this.db.tx(async (q) => {
            const route = await q(`SELECT vehicle_id FROM routes WHERE id=$1 AND tenant_id=$2`, [id, u.tenant_id]);
            if (!route[0])
                throw new common_1.NotFoundException();
            const vid = route[0].vehicle_id;
            if (vid)
                await q(`UPDATE routes SET is_default=false WHERE vehicle_id=$1 AND tenant_id=$2`, [vid, u.tenant_id]);
            const r = await q(`UPDATE routes SET is_default=true WHERE id=$1 RETURNING id, is_default`, [id]);
            return r[0];
        });
    }
    async createStops(req, id, b) {
        const u = adminOnly(req);
        const out = [];
        for (let i = 0; i < b.stops.length; i++) {
            const s = b.stops[i];
            const r = await this.db.query(`INSERT INTO stops (tenant_id, route_id, name, "order", location, radius_m)
         VALUES ($1,$2,$3,$4, ST_MakePoint($5,$6)::geography, $7) RETURNING *`, [u.tenant_id, id, s.name, i + 1, s.lng, s.lat, s.radius_m ?? 50]);
            out.push(r[0]);
        }
        return out;
    }
    async listStops(req, id) {
        const u = adminOnly(req);
        return this.db.query(`SELECT id, route_id, name, "order", radius_m, skipped,
              ST_X(location::geometry) AS lng, ST_Y(location::geometry) AS lat
         FROM stops WHERE route_id=$1 ORDER BY "order"`, [id]);
    }
    async listDrivers(req) {
        const u = adminOnly(req);
        return this.db.query(`SELECT id, name, email, phone, created_at FROM users WHERE tenant_id=$1 AND role='driver' ORDER BY name`, [u.tenant_id]);
    }
    async listAssignments(req) {
        const u = adminOnly(req);
        return this.db.query(`SELECT a.id, a.active, a.created_at,
              d.name as driver_name, d.email as driver_email,
              v.bus_number
         FROM assignments a
         JOIN users d ON d.id = a.driver_id
         JOIN vehicles v ON v.id = a.vehicle_id
        WHERE a.tenant_id = $1 AND a.active = true
        ORDER BY a.created_at DESC`, [u.tenant_id]);
    }
    async listActiveTrips(req) {
        const u = adminOnly(req);
        return this.db.query(`SELECT t.id, t.status, t.shift, t.started_at,
              v.bus_number, d.name as driver_name
         FROM trips t
         JOIN vehicles v ON v.id = t.vehicle_id
         LEFT JOIN users d ON d.id = t.driver_id
        WHERE t.tenant_id = $1 AND t.status = 'in_progress'
        ORDER BY t.started_at DESC`, [u.tenant_id]);
    }
};
exports.AdminController = AdminController;
__decorate([
    (0, common_1.Post)('schools'),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", Promise)
], AdminController.prototype, "createSchool", null);
__decorate([
    (0, common_1.Get)('schools'),
    __param(0, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", Promise)
], AdminController.prototype, "listSchools", null);
__decorate([
    (0, common_1.Post)('vehicles'),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", Promise)
], AdminController.prototype, "createVehicle", null);
__decorate([
    (0, common_1.Get)('vehicles'),
    __param(0, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", Promise)
], AdminController.prototype, "listVehicles", null);
__decorate([
    (0, common_1.Post)('drivers'),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", Promise)
], AdminController.prototype, "createDriver", null);
__decorate([
    (0, common_1.Post)('assignments'),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", Promise)
], AdminController.prototype, "assign", null);
__decorate([
    (0, common_1.Post)('routes'),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", Promise)
], AdminController.prototype, "createRoute", null);
__decorate([
    (0, common_1.Get)('routes'),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Query)('vehicle_id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String]),
    __metadata("design:returntype", Promise)
], AdminController.prototype, "listRoutes", null);
__decorate([
    (0, common_1.Patch)('routes/:id/promote'),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Param)('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String]),
    __metadata("design:returntype", Promise)
], AdminController.prototype, "promoteRoute", null);
__decorate([
    (0, common_1.Post)('routes/:id/stops'),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Param)('id')),
    __param(2, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, Object]),
    __metadata("design:returntype", Promise)
], AdminController.prototype, "createStops", null);
__decorate([
    (0, common_1.Get)('routes/:id/stops'),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Param)('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String]),
    __metadata("design:returntype", Promise)
], AdminController.prototype, "listStops", null);
__decorate([
    (0, common_1.Get)('drivers'),
    __param(0, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", Promise)
], AdminController.prototype, "listDrivers", null);
__decorate([
    (0, common_1.Get)('assignments'),
    __param(0, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", Promise)
], AdminController.prototype, "listAssignments", null);
__decorate([
    (0, common_1.Get)('active-trips'),
    __param(0, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", Promise)
], AdminController.prototype, "listActiveTrips", null);
exports.AdminController = AdminController = __decorate([
    (0, common_1.Controller)('admin'),
    (0, common_1.UseGuards)(jwt_auth_guard_1.JwtAuthGuard),
    __metadata("design:paramtypes", [db_service_1.DbService])
], AdminController);
// Public school discovery (no auth) — used by apps at launch.
let SchoolsPublicController = class SchoolsPublicController {
    constructor(db) {
        this.db = db;
    }
    async search(q) {
        const rows = await this.db.query(`SELECT t.id AS tenant_id, t.name AS tenant_name, t.slug, t.branding,
              s.id AS school_id, s.name AS school_name
         FROM schools s JOIN tenants t ON t.id = s.tenant_id
        WHERE s.name ILIKE $1 OR t.name ILIKE $1 OR t.slug ILIKE $1
        LIMIT 20`, [`%${q ?? ''}%`]);
        return rows;
    }
    async config(id) {
        const rows = await this.db.query(`SELECT t.id AS tenant_id, t.name, t.branding, t.settings, s.name AS school_name
         FROM schools s JOIN tenants t ON t.id = s.tenant_id WHERE s.id=$1`, [id]);
        return rows[0] ?? null;
    }
};
exports.SchoolsPublicController = SchoolsPublicController;
__decorate([
    (0, common_1.Get)('search'),
    __param(0, (0, common_1.Query)('q')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", Promise)
], SchoolsPublicController.prototype, "search", null);
__decorate([
    (0, common_1.Get)(':id/config'),
    __param(0, (0, common_1.Param)('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", Promise)
], SchoolsPublicController.prototype, "config", null);
exports.SchoolsPublicController = SchoolsPublicController = __decorate([
    (0, common_1.Controller)('schools'),
    __metadata("design:paramtypes", [db_service_1.DbService])
], SchoolsPublicController);
let AdminModule = class AdminModule {
};
exports.AdminModule = AdminModule;
exports.AdminModule = AdminModule = __decorate([
    (0, common_1.Module)({
        controllers: [AdminController, SchoolsPublicController],
        providers: [],
    })
], AdminModule);
