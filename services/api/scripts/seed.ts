import { Pool } from 'pg';
import * as crypto from 'crypto';
import * as dotenv from 'dotenv';

dotenv.config({ path: '../../infra/.env' });
dotenv.config();

const pool = new Pool({ connectionString: process.env.DATABASE_URL });

function hash(pw: string) {
  const salt = crypto.randomBytes(8).toString('hex');
  return `${salt}:${crypto.scryptSync(pw, salt, 32).toString('hex')}`;
}

// Demo coordinates around Srinagar, Kashmir.
const ROUTE: [number, number][] = [
  [74.7973, 34.0837],
  [74.802, 34.085],
  [74.808, 34.088],
  [74.815, 34.09],
  [74.822, 34.092],
];
const STOPS = [
  { name: 'Lal Chowk', lng: 74.7973, lat: 34.0837 },
  { name: 'Polo View', lng: 74.802, lat: 34.085 },
  { name: 'Sonwar', lng: 74.815, lat: 34.09 },
  { name: 'Batra Shop', lng: 74.822, lat: 34.092 },
];

async function main() {
  const slug = 'demo-kashmir';
  const existing = await pool.query(`SELECT id FROM tenants WHERE slug=$1`, [slug]);
  if (existing.rows[0]) {
    console.log('Demo tenant already exists. Slug:', slug);
    await pool.end();
    return;
  }

  const t = await pool.query(
    `INSERT INTO tenants (name, slug, branding, settings)
     VALUES ($1,$2,$3,$4) RETURNING id`,
    [
      'Demo Kashmir Schools',
      slug,
      JSON.stringify({ primary_color: '#0b6e4f', logo_url: '' }),
      JSON.stringify({ max_speed_kmh: 50, stop_radius_m: 60, deviation_m: 40 }),
    ],
  );
  const tenantId = t.rows[0].id;

  const school = await pool.query(
    `INSERT INTO schools (tenant_id, name) VALUES ($1,$2) RETURNING id`,
    [tenantId, 'Valley Public School'],
  );
  const schoolId = school.rows[0].id;

  const admin = await pool.query(
    `INSERT INTO users (tenant_id, role, name, email, password_hash)
     VALUES ($1,'admin','Admin','admin@demo.com',$2) RETURNING id`,
    [tenantId, hash('admin123')],
  );
  const driver = await pool.query(
    `INSERT INTO users (tenant_id, role, name, email, password_hash)
     VALUES ($1,'driver','Rajesh','driver@demo.com',$2) RETURNING id`,
    [tenantId, hash('driver123')],
  );
  const parent = await pool.query(
    `INSERT INTO users (tenant_id, role, name, email, password_hash)
     VALUES ($1,'parent','Parent','parent@demo.com',$2) RETURNING id`,
    [tenantId, hash('parent123')],
  );

  const vehicle = await pool.query(
    `INSERT INTO vehicles (tenant_id, school_id, bus_number, rc_expiry, insurance_expiry)
     VALUES ($1,$2,$3,$4,$5) RETURNING id`,
    [tenantId, schoolId, 'JK01-BUS-01', '2026-12-31', '2026-08-01'],
  );
  const vehicleId = vehicle.rows[0].id;

  await pool.query(
    `INSERT INTO assignments (tenant_id, driver_id, vehicle_id, active)
     VALUES ($1,$2,$3,true)`,
    [tenantId, driver.rows[0].id, vehicleId],
  );

  const route = await pool.query(
    `INSERT INTO routes (tenant_id, vehicle_id, school_id, name, is_default, geom)
     VALUES ($1,$2,$3,$4,true, ST_GeomFromGeoJSON($5)) RETURNING id`,
    [tenantId, vehicleId, schoolId, 'Morning Route', JSON.stringify({ type: 'LineString', coordinates: ROUTE })],
  );
  const routeId = route.rows[0].id;

  for (let i = 0; i < STOPS.length; i++) {
    const s = STOPS[i];
    await pool.query(
      `INSERT INTO stops (tenant_id, route_id, name, "order", location, radius_m)
       VALUES ($1,$2,$3,$4, ST_MakePoint($5,$6)::geography, $7)`,
      [tenantId, routeId, s.name, i + 1, s.lng, s.lat, 60],
    );
  }

  console.log('Seed complete.');
  console.log('  Admin : admin@demo.com / admin123');
  console.log('  Driver: driver@demo.com / driver123');
  console.log('  Parent: parent@demo.com / parent123');
  console.log('  Bus   : JK01-BUS-01');
  await pool.end();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
