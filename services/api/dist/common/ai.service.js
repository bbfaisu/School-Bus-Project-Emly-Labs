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
var AiService_1;
Object.defineProperty(exports, "__esModule", { value: true });
exports.AiService = void 0;
const common_1 = require("@nestjs/common");
const db_service_1 = require("./db.service");
let AiService = AiService_1 = class AiService {
    constructor(db) {
        this.db = db;
        this.logger = new common_1.Logger(AiService_1.name);
        this.base = process.env.AI_SERVICE_URL || 'http://localhost:8000';
    }
    // Pull the last N pings for a trip and ask the AI service to analyse the window.
    // Falls back to a local overspeed check so alerts still fire if AI is down.
    async analyzeWindow(tripId, tenantId, maxSpeed) {
        const rows = await this.db.query(`SELECT ST_X(location::geometry) AS lng, ST_Y(location::geometry) AS lat,
              speed_kmh, battery_pct, accel_x, accel_y, accel_z, gyro_x, gyro_y, gyro_z, ts
         FROM gps_pings WHERE trip_id=$1 ORDER BY ts DESC LIMIT 6`, [tripId]);
        const recent = rows.reverse();
        try {
            const res = await fetch(`${this.base}/analyze/ping`, {
                method: 'POST',
                headers: { 'content-type': 'application/json' },
                body: JSON.stringify({ tenant: { max_speed_kmh: maxSpeed }, recent_pings: recent }),
                signal: AbortSignal.timeout(2000),
            });
            if (!res.ok)
                throw new Error(`ai ${res.status}`);
            const data = (await res.json());
            return data.violations || [];
        }
        catch (e) {
            this.logger.warn(`AI service unavailable, using local fallback: ${e.message}`);
            return this.localFallback(recent, maxSpeed, tripId);
        }
    }
    localFallback(recent, maxSpeed, tripId) {
        const out = [];
        const last = recent[recent.length - 1];
        if (!last)
            return out;
        // ponytail: minimal local overspeed check; full detection lives in FastAPI.
        if (last.speed_kmh != null && last.speed_kmh > maxSpeed) {
            out.push({
                trip_id: tripId,
                vehicle_id: '',
                type: 'overspeed',
                severity: 'warning',
                lng: last.lng,
                lat: last.lat,
                detail: { speed_kmh: last.speed_kmh, max_speed_kmh: maxSpeed },
                ts: last.ts,
            });
        }
        return out;
    }
};
exports.AiService = AiService;
exports.AiService = AiService = AiService_1 = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [db_service_1.DbService])
], AiService);
