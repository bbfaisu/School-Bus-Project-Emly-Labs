import { Injectable, Logger } from '@nestjs/common';
import { Violation, ViolationType, Severity } from '@safebus/types';
import { DbService } from './db.service';

interface RecentPing {
  lng: number;
  lat: number;
  speed_kmh: number | null;
  battery_pct: number | null;
  accel_x?: number;
  accel_y?: number;
  accel_z?: number;
  gyro_x?: number;
  gyro_y?: number;
  gyro_z?: number;
  ts: string;
}

@Injectable()
export class AiService {
  private readonly logger = new Logger(AiService.name);
  private base = process.env.AI_SERVICE_URL || 'http://localhost:8000';

  constructor(private readonly db: DbService) {}

  // Pull the last N pings for a trip and ask the AI service to analyse the window.
  // Falls back to a local overspeed check so alerts still fire if AI is down.
  async analyzeWindow(tripId: string, tenantId: string, maxSpeed: number): Promise<Violation[]> {
    const rows = await this.db.query<RecentPing>(
      `SELECT ST_X(location::geometry) AS lng, ST_Y(location::geometry) AS lat,
              speed_kmh, battery_pct, accel_x, accel_y, accel_z, gyro_x, gyro_y, gyro_z, ts
         FROM gps_pings WHERE trip_id=$1 ORDER BY ts DESC LIMIT 6`,
      [tripId],
    );
    const recent = rows.reverse();

    try {
      const res = await fetch(`${this.base}/analyze/ping`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ tenant: { max_speed_kmh: maxSpeed }, recent_pings: recent }),
        signal: AbortSignal.timeout(2000),
      });
      if (!res.ok) throw new Error(`ai ${res.status}`);
      const data = (await res.json()) as { violations: Violation[] };
      return data.violations || [];
    } catch (e) {
      this.logger.warn(`AI service unavailable, using local fallback: ${(e as Error).message}`);
      return this.localFallback(recent, maxSpeed, tripId);
    }
  }

  private localFallback(recent: RecentPing[], maxSpeed: number, tripId: string): Violation[] {
    const out: Violation[] = [];
    const last = recent[recent.length - 1];
    if (!last) return out;
    // ponytail: minimal local overspeed check; full detection lives in FastAPI.
    if (last.speed_kmh != null && last.speed_kmh > maxSpeed) {
      out.push({
        trip_id: tripId,
        vehicle_id: '',
        type: 'overspeed' as ViolationType,
        severity: 'warning' as Severity,
        lng: last.lng,
        lat: last.lat,
        detail: { speed_kmh: last.speed_kmh, max_speed_kmh: maxSpeed },
        ts: last.ts,
      });
    }
    return out;
  }
}
