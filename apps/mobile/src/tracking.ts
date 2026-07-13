import * as SQLite from 'expo-sqlite';
import { SQLiteDatabase } from 'expo-sqlite';
import * as Location from 'expo-location';
import { Accelerometer, Gyroscope } from 'expo-sensors';
import { API_URL } from './config';

const db: SQLiteDatabase = SQLite.openDatabaseSync('safebus_driver.db');
// ponytail: offline-first queue so tracking survives dead zones.
db.execSync(
  `CREATE TABLE IF NOT EXISTS pings (
     id INTEGER PRIMARY KEY AUTOINCREMENT,
     trip_id TEXT NOT NULL,
     payload TEXT NOT NULL,
     sent INTEGER DEFAULT 0
   )`,
);

let lastAccel = { x: 0, y: 0, z: 0 };
let lastGyro = { x: 0, y: 0, z: 0 };
let accelSub: { remove: () => void } | null = null;
let gyroSub: { remove: () => void } | null = null;
let watchSub: { remove: () => void } | null = null;
let activeToken = '';
let activeTrip = '';

function enqueue(tripId: string, payload: object) {
  db.runSync('INSERT INTO pings (trip_id, payload) VALUES (?, ?)', [
    tripId,
    JSON.stringify(payload),
  ]);
}

export function getQueueCount(cb: (n: number) => void) {
  const row = db.getFirstSync<{ n: number }>(
    'SELECT COUNT(*) AS n FROM pings WHERE sent=0',
  );
  cb(row?.n ?? 0);
}

// Bulk-upload queued pings when network returns.
export async function flushNow(onProgress?: (n: number) => void) {
  if (!activeToken) return;
  const rows = db.getAllSync<{ id: number; trip_id: string; payload: string }>(
    'SELECT * FROM pings WHERE sent=0 ORDER BY id',
  );
  for (const row of rows) {
    try {
      const res = await fetch(`${API_URL}/trips/${row.trip_id}/ping`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', authorization: `Bearer ${activeToken}` },
        body: row.payload,
      });
      if (res.ok) {
        db.runSync('DELETE FROM pings WHERE id=?', [row.id]);
      }
    } catch {
      // ponytail: offline — leave queued, retry on next flush.
      break;
    }
  }
  getQueueCount((n) => onProgress?.(n));
}

export async function startTracking(token: string, tripId: string, onAlert?: (a: any) => void) {
  activeToken = token;
  activeTrip = tripId;

  const { status } = await Location.requestForegroundPermissionsAsync();
  if (status !== 'granted') throw new Error('location permission denied');

  // Sensor fusion for overtake / hard-maneuver detection.
  accelSub = Accelerometer.addListener((d) => (lastAccel = d));
  gyroSub = Gyroscope.addListener((d) => (lastGyro = d));
  Accelerometer.setUpdateInterval(500);
  Gyroscope.setUpdateInterval(500);

  watchSub = await Location.watchPositionAsync(
    { accuracy: Location.Accuracy.High, timeInterval: 5000, distanceInterval: 0 },
    (pos) => {
      const { latitude: lat, longitude: lng, speed, heading } = pos.coords;
      const payload = {
        trip_id: tripId,
        vehicle_id: '',
        lng,
        lat,
        speed_kmh: speed != null ? speed * 3.6 : 0,
        heading: heading ?? 0,
        battery_pct: null,
        accel_x: lastAccel.x,
        accel_y: lastAccel.y,
        accel_z: lastAccel.z,
        gyro_x: lastGyro.x,
        gyro_y: lastGyro.y,
        gyro_z: lastGyro.z,
        ts: new Date().toISOString(),
      };
      enqueue(tripId, payload);
      flushNow(onAlert as any);
    },
  );
}

export function stopTracking() {
  watchSub?.remove();
  accelSub?.remove();
  gyroSub?.remove();
  watchSub = accelSub = gyroSub = null;
}

export function getTrip() {
  return activeTrip;
}
