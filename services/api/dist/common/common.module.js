"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.CommonModule = void 0;
const common_1 = require("@nestjs/common");
const jwt_1 = require("@nestjs/jwt");
const db_service_1 = require("./db.service");
const redis_service_1 = require("./redis.service");
const ai_service_1 = require("./ai.service");
const jwt_auth_guard_1 = require("./jwt-auth.guard");
let CommonModule = class CommonModule {
};
exports.CommonModule = CommonModule;
exports.CommonModule = CommonModule = __decorate([
    (0, common_1.Global)(),
    (0, common_1.Module)({
        imports: [
            jwt_1.JwtModule.register({
                global: true,
                secret: process.env.JWT_SECRET || 'change-me-in-prod',
                signOptions: { expiresIn: process.env.JWT_EXPIRES_IN || '12h' },
            }),
        ],
        providers: [db_service_1.DbService, redis_service_1.RedisService, ai_service_1.AiService, jwt_auth_guard_1.JwtAuthGuard],
        exports: [db_service_1.DbService, redis_service_1.RedisService, ai_service_1.AiService, jwt_auth_guard_1.JwtAuthGuard],
    })
], CommonModule);
