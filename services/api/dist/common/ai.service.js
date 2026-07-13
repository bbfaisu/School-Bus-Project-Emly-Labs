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
        let violations = [];
        try {
            const res = await fetch(`${this.base}/analyze/ping`, {
                method: 'POST',
                headers: { 'content-type': 'application/json' },
                body: JSON.stringify({ tenant: { max_speed_kmh: maxSpeed }, recent_pings: recent }),
                signal: AbortSignal.timeout(2000),
            });
            if (res.ok) {
                const data = (await res.json());
                violations = data.violations || [];
            }
            else {
                violations = this.localFallback(recent, maxSpeed, tripId);
            }
        }
        catch (e) {
            this.logger.warn(`AI service unavailable, using local fallback: ${e.message}`);
            violations = this.localFallback(recent, maxSpeed, tripId);
        }
        // Google Maps Traffic Congestion Check (Appends traffic_jam alert if stuck)
        try {
            const trafficJam = await this.checkGoogleMapsTraffic(recent, tripId);
            if (trafficJam) {
                violations.push(trafficJam);
            }
        }
        catch (err) {
            this.logger.error(`Google Maps traffic check failed: ${err.message}`);
        }
        return violations;
    }
    async checkGoogleMapsTraffic(recent, tripId) {
        const last = recent[recent.length - 1];
        if (!last)
            return null;
        // Check if the bus is currently inside any stop geofence of this trip's route.
        // If it is, then the bus is picking up children (not stuck in traffic).
        const insideStop = await this.db.query(`SELECT s.id 
         FROM stops s JOIN trips t ON t.route_id = s.route_id
        WHERE t.id = $1 AND s.skipped = false
          AND ST_Distance(s.location, ST_MakePoint($2, $3)::geography) <= s.radius_m
        LIMIT 1`, [tripId, last.lng, last.lat]);
        if (insideStop[0]) {
            return null;
        }
        // Check if the bus is moving slowly (speed < 10 km/h)
        const isMovingSlowly = last.speed_kmh != null && last.speed_kmh > 0 && last.speed_kmh < 10;
        if (!isMovingSlowly)
            return null;
        const apiKey = process.env.GOOGLE_MAPS_API_KEY;
        if (apiKey) {
            // Find destination coordinates (next stop on the trip route)
            const stops = await this.db.query(`SELECT ST_X(s.location::geometry) AS lng, ST_Y(s.location::geometry) AS lat
           FROM stops s JOIN routes r ON r.id = s.route_id
          WHERE r.id = (SELECT route_id FROM trips WHERE id = $1)
          ORDER BY s."order" LIMIT 1`, [tripId]);
            if (stops[0]) {
                const origin = `${last.lat},${last.lng}`;
                const dest = `${stops[0].lat},${stops[0].lng}`;
                const url = `https://maps.googleapis.com/maps/api/directions/json?origin=${origin}&destination=${dest}&departure_time=now&traffic_model=best_guess&key=${apiKey}`;
                const res = await fetch(url);
                if (res.ok) {
                    const json = await res.json();
                    const route = json.routes?.[0];
                    const leg = route?.legs?.[0];
                    if (leg) {
                        const duration = leg.duration?.value || 1; // standard duration in seconds
                        const durationInTraffic = leg.duration_in_traffic?.value || duration; // in traffic duration in seconds
                        // If congestion delay exceeds standard time by 30%
                        if (durationInTraffic > 1.30 * duration) {
                            return {
                                trip_id: tripId,
                                vehicle_id: '',
                                type: 'traffic_jam',
                                severity: 'warning',
                                lng: last.lng,
                                lat: last.lat,
                                detail: {
                                    speed_kmh: last.speed_kmh,
                                    duration_sec: duration,
                                    duration_in_traffic_sec: durationInTraffic,
                                    delay_factor: (durationInTraffic / duration).toFixed(2),
                                    summary: route.summary || 'Google Traffic Delay'
                                },
                                ts: last.ts,
                            };
                        }
                    }
                }
            }
        }
        // Fallback heuristic: If last 4 pings show speed between 0.01 and 8 km/h, flag a traffic jam
        if (recent.length >= 4 && recent.every(p => p.speed_kmh != null && p.speed_kmh > 0 && p.speed_kmh < 8)) {
            return {
                trip_id: tripId,
                vehicle_id: '',
                type: 'traffic_jam',
                severity: 'warning',
                lng: last.lng,
                lat: last.lat,
                detail: {
                    speed_kmh: last.speed_kmh,
                    message: 'Telemetry Heuristic: Low speed sustained over multiple pings (Google Maps API key not set)'
                },
                ts: last.ts,
            };
        }
        return null;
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
