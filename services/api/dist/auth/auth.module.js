"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
var __param = (this && this.__param) || function (paramIndex, decorator) {
    return function (target, key) { decorator(target, key, paramIndex); }
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.AuthModule = exports.AuthController = exports.AuthService = void 0;
const common_1 = require("@nestjs/common");
const jwt_1 = require("@nestjs/jwt");
const crypto = __importStar(require("crypto"));
const db_service_1 = require("../common/db.service");
const jwt_auth_guard_1 = require("../common/jwt-auth.guard");
function hashPassword(pw) {
    const salt = crypto.randomBytes(8).toString('hex');
    const hash = crypto.scryptSync(pw, salt, 32).toString('hex');
    return `${salt}:${hash}`;
}
function verifyPassword(pw, stored) {
    const [salt, hash] = stored.split(':');
    if (!salt || !hash)
        return false;
    return crypto.scryptSync(pw, salt, 32).toString('hex') === hash;
}
let AuthService = class AuthService {
    constructor(db) {
        this.db = db;
    }
    async register(dto) {
        return this.db.tx(async (q) => {
            const tenants = await q(`INSERT INTO tenants (name, slug, branding, settings)
         VALUES ($1,$2,'{}'::jsonb, $3::jsonb) RETURNING id, tenant_id, name`, [
                dto.tenant_name,
                dto.slug,
                JSON.stringify({ max_speed_kmh: dto.max_speed_kmh ?? 60, stop_radius_m: 50, deviation_m: 40 }),
            ]);
            const tenant = tenants[0];
            const users = await q(`INSERT INTO users (tenant_id, role, email, name, password_hash)
         VALUES ($1,'admin',$2,$3,$4) RETURNING id, role, email, name`, [tenant.id, dto.admin_email, dto.admin_name ?? null, hashPassword(dto.admin_password)]);
            return { tenant_id: tenant.id, user: users[0] };
        });
    }
    async login(dto) {
        const rows = await this.db.query(`SELECT u.id, u.tenant_id, u.role, u.password_hash, u.name
         FROM users u
         JOIN tenants t ON t.id = u.tenant_id
        WHERE u.email=$1 ${dto.tenant_slug ? 'AND t.slug=$2' : ''}`, dto.tenant_slug ? [dto.email, dto.tenant_slug] : [dto.email]);
        const user = rows[0];
        if (!user || !verifyPassword(dto.password, user.password_hash))
            return null;
        return {
            sub: user.id,
            tenant_id: user.tenant_id,
            role: user.role,
            name: user.name ?? undefined,
        };
    }
};
exports.AuthService = AuthService;
exports.AuthService = AuthService = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [db_service_1.DbService])
], AuthService);
let AuthController = class AuthController {
    constructor(svc, jwt) {
        this.svc = svc;
        this.jwt = jwt;
    }
    async register(dto) {
        const r = await this.svc.register(dto);
        const claims = {
            sub: r.user.id,
            tenant_id: r.tenant_id,
            role: r.user.role,
            name: r.user.name ?? undefined,
        };
        return { tenant_id: r.tenant_id, user: r.user, token: this.jwt.sign(claims) };
    }
    async login(dto) {
        const claims = await this.svc.login(dto);
        if (!claims)
            return { error: 'invalid_credentials' };
        return { token: this.jwt.sign(claims), user: claims };
    }
    sign(claims) {
        return this.jwt.sign(claims);
    }
    me(req) {
        return req.user;
    }
};
exports.AuthController = AuthController;
__decorate([
    (0, common_1.Post)('register'),
    __param(0, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", Promise)
], AuthController.prototype, "register", null);
__decorate([
    (0, common_1.Post)('login'),
    __param(0, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", Promise)
], AuthController.prototype, "login", null);
__decorate([
    (0, common_1.UseGuards)(jwt_auth_guard_1.JwtAuthGuard),
    (0, common_1.Get)('me'),
    __param(0, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", void 0)
], AuthController.prototype, "me", null);
exports.AuthController = AuthController = __decorate([
    (0, common_1.Controller)('auth'),
    __metadata("design:paramtypes", [AuthService, jwt_1.JwtService])
], AuthController);
let AuthModule = class AuthModule {
};
exports.AuthModule = AuthModule;
exports.AuthModule = AuthModule = __decorate([
    (0, common_1.Module)({
        controllers: [AuthController],
        providers: [AuthService],
        exports: [AuthService],
    })
], AuthModule);
