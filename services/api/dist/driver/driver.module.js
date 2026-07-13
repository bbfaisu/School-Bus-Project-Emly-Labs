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
exports.DriverModule = exports.DriverController = void 0;
const common_1 = require("@nestjs/common");
const db_service_1 = require("../common/db.service");
const jwt_auth_guard_1 = require("../common/jwt-auth.guard");
let DriverController = class DriverController {
    constructor(db) {
        this.db = db;
    }
    // Driver fetches the bus they are currently assigned to.
    async myVehicle(req) {
        const u = req.user;
        if (!u)
            throw new common_1.ForbiddenException();
        if (u.role !== 'driver' && u.role !== 'admin')
            throw new common_1.ForbiddenException('driver only');
        const rows = await this.db.query(`SELECT v.id, v.bus_number, v.school_id, v.rc_expiry, v.insurance_expiry
         FROM assignments a JOIN vehicles v ON v.id=a.vehicle_id
        WHERE a.driver_id=$1 AND a.active=true LIMIT 1`, [u.sub]);
        return rows[0] ?? null;
    }
};
exports.DriverController = DriverController;
__decorate([
    (0, common_1.Get)('vehicle'),
    __param(0, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", Promise)
], DriverController.prototype, "myVehicle", null);
exports.DriverController = DriverController = __decorate([
    (0, common_1.Controller)('driver'),
    (0, common_1.UseGuards)(jwt_auth_guard_1.JwtAuthGuard),
    __metadata("design:paramtypes", [db_service_1.DbService])
], DriverController);
let DriverModule = class DriverModule {
};
exports.DriverModule = DriverModule;
exports.DriverModule = DriverModule = __decorate([
    (0, common_1.Module)({ controllers: [DriverController] })
], DriverModule);
