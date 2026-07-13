import { Pool } from 'pg';
import * as dotenv from 'dotenv';

dotenv.config({ path: '../infra/.env' });
dotenv.config();

// DPDP Act: detailed GPS breadcrumbs are purged after 90 days.
// Violation events are retained permanently for the compliance record.
async function main() {
  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  const res = await pool.query(
    `DELETE FROM gps_pings WHERE ts < now() - interval '90 days' RETURNING id`,
  );
  console.log(`Retention job: purged ${res.rowCount} GPS pings older than 90 days.`);
  console.log('Violations retained for permanent record.');
  await pool.end();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
