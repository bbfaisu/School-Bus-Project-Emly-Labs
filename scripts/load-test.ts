import { createClient } from 'redis';
import { io, Socket } from 'socket.io-client';
import * as dotenv from 'dotenv';
import { readFileSync } from 'fs';

dotenv.config({ path: '../infra/.env' });
dotenv.config();

const API_URL = process.env.API_URL || 'http://localhost:3000/api';
const SOCKET_URL = process.env.SOCKET_URL || 'http://localhost:4000';
const REDIS_URL = process.env.REDIS_URL || 'redis://localhost:6379';
const BUSES = Number(process.env.BUSES || 1000);
const PARENTS = Number(process.env.PARENTS || 10000);
const DURATION_MS = Number(process.env.DURATION_MS || 30000);

// Synthetic trip rooms the simulated parents subscribe to.
const CHANNELS = Array.from({ length: 20 }, (_, i) => `lt-${i}`);

async function main() {
  const redis = createClient({ url: REDIS_URL });
  await redis.connect();

  // --- 1) 10k parent socket connections -------------------------------
  console.log(`Connecting ${PARENTS} parent sockets…`);
  const parents: Socket[] = [];
  let connected = 0;
  const connectPromises: Promise<void>[] = [];
  for (let i = 0; i < PARENTS; i++) {
    const ch = CHANNELS[i % CHANNELS.length];
    const s = io(SOCKET_URL, { transports: ['websocket'], forceNew: true, reconnection: false });
    s.on('connect', () => { connected++; });
    s.emit('join_trip', { trip_id: ch });
    parents.push(s);
    if (i % 1000 === 0) await new Promise((r) => setTimeout(r, 50));
  }
  await new Promise((r) => setTimeout(r, 5000));
  console.log(`  parent sockets connected: ${connected}/${PARENTS}`);

  // --- 2) 1k buses publishing via realtime pipeline -------------------
  console.log(`Simulating ${BUSES} buses for ${DURATION_MS / 1000}s…`);
  let messages = 0;
  const start = Date.now();
  const busesPerChannel = Math.ceil(BUSES / CHANNELS.length);
  const interval = setInterval(() => {
    for (const ch of CHANNELS) {
      for (let b = 0; b < busesPerChannel; b++) {
        redis.publish(
          `trip:${ch}`,
          JSON.stringify({
            event: 'bus:move',
            payload: {
              trip_id: ch, tenant_id: 'loadtest', vehicle_id: `bus-${b}`,
              bus_number: `BUS-${b}`, lng: 74.8 + Math.random() * 0.05, lat: 34.08 + Math.random() * 0.05,
              speed_kmh: 30 + Math.random() * 30, heading: 0, battery_pct: 80, ts: new Date().toISOString(),
            },
          }),
        );
        messages++;
      }
    }
  }, 5000);
  // ponytail: distribute buses across channels; each tick = 5s of real-world pings.

  // --- 3) real API ping burst (exercises DB + AI + Redis) -------------
  const apiPings = Number(process.env.API_PINGS || 50);
  let apiOk = 0, apiErr = 0;
  try {
    const creds = JSON.parse(readFileSync('../infra/.demo.json', 'utf8'));
    const login = await fetch(`${API_URL}/auth/login`, {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify(creds.driver),
    });
    const { token } = await login.json();
    const vehicles = await (await fetch(`${API_URL}/admin/vehicles`, { headers: { authorization: `Bearer ${token}` } })).json();
    const trip = await (await fetch(`${API_URL}/trips`, {
      method: 'POST', headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
      body: JSON.stringify({ vehicle_id: vehicles[0].id, shift: 'morning' }),
    })).json();
    for (let i = 0; i < apiPings; i++) {
      const r = await fetch(`${API_URL}/trips/${trip.id}/ping`, {
        method: 'POST', headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
        body: JSON.stringify({ lng: 74.8, lat: 34.08, speed_kmh: 55 }),
      });
      r.ok ? apiOk++ : apiErr++;
    }
    console.log(`  API ping burst: ${apiOk} ok / ${apiErr} err`);
  } catch (e) {
    console.log('  API burst skipped (no demo creds / API down):', (e as Error).message);
  }

  await new Promise((r) => setTimeout(r, DURATION_MS));
  clearInterval(interval);
  const secs = (Date.now() - start) / 1000;
  console.log(`  published ${messages} messages in ${secs.toFixed(1)}s (~${(messages / secs).toFixed(0)}/s)`);

  console.log('\n=== Load Test Summary ===');
  console.log(`Parents connected : ${connected} (target ${PARENTS})`);
  console.log(`Buses simulated   : ${BUSES}`);
  console.log(`Message rate      : ${(messages / secs).toFixed(0)}/s`);
  console.log(connected >= PARENTS * 0.95 ? 'PASS: parent capacity met' : 'WARN: parent capacity below target');

  parents.forEach((s) => s.disconnect());
  await redis.quit();
}

main().catch((e) => { console.error(e); process.exit(1); });
