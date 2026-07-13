import { io } from 'socket.io-client';

const API = 'http://localhost:3000/api';
const SOCKET = 'http://localhost:4000';

async function main() {
  const { token } = await (await fetch(`${API}/auth/login`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email: 'driver@demo.com', password: 'driver123', tenant_slug: 'demo-kashmir' }) })).json();
  const H = { authorization: `Bearer ${token}` };
  const vehicle = await (await fetch(`${API}/driver/vehicle`, { headers: H })).json();
  const trip = await (await fetch(`${API}/trips`, { method: 'POST', headers: { ...H, 'content-type': 'application/json' }, body: JSON.stringify({ vehicle_id: vehicle.id, shift: 'morning' }) })).json();
  await fetch(`${API}/trips/${trip.id}/checklist`, { method: 'PATCH', headers: { ...H, 'content-type': 'application/json' }, body: JSON.stringify({ items: { a: true, b: true, c: true, d: true, e: true } }) });
  await fetch(`${API}/trips/${trip.id}/start`, { method: 'PATCH', headers: H });

  const sock = io(SOCKET, { transports: ['websocket'] });
  let got = [];
  sock.on('connect', () => { console.log('socket connected'); sock.emit('join_trip', { trip_id: trip.id }); });
  sock.on('bus:move', (p) => { got.push('bus:move'); console.log('  recv bus:move', p.bus_number, p.speed_kmh); });
  sock.on('alert', (p) => { got.push('alert:' + p.type); console.log('  recv alert', p.type, p.message); });

  await new Promise((r) => setTimeout(r, 800));
  await fetch(`${API}/trips/${trip.id}/ping`, { method: 'POST', headers: { ...H, 'content-type': 'application/json' }, body: JSON.stringify({ lng: 74.81, lat: 34.09, speed_kmh: 80 }) });
  await new Promise((r) => setTimeout(r, 1200));

  await fetch(`${API}/trips/${trip.id}/complete`, { method: 'PATCH', headers: H });
  sock.disconnect();
  console.log(got.includes('bus:move') ? 'PASS: realtime fan-out works' : 'FAIL: no bus:move received');
  process.exit(got.includes('bus:move') ? 0 : 1);
}
main().catch((e) => { console.error('FAIL:', e.message); process.exit(1); });
