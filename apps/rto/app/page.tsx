import Link from 'next/link';
import { fetchRto } from '../lib/api';

// Demo token: in production the RTO authenticates and receives a scoped JWT.
const TOKEN = process.env.RTO_TOKEN || '';

export default async function Home() {
  const violations = (await fetchRto(TOKEN, '/reports/violations/recent').catch(() => [])) as any[];
  return (
    <main style={{ padding: 24, maxWidth: 900, margin: '0 auto' }}>
      <h1>SafeBus — RTO Regulatory Dashboard</h1>
      <p>City-wide view of safety violations. Mapbox heatmap integrates here (stub).</p>

      <section style={{ background: '#1e293b', padding: 16, borderRadius: 8, margin: '16px 0' }}>
        <h2>High-Risk Heatmap</h2>
        <div style={{ height: 240, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#64748b', border: '1px dashed #334155' }}>
          [ Mapbox heatmap placeholder — renders violation clusters by lat/lng ]
        </div>
      </section>

      <h2>Recent Violations</h2>
      <table style={{ width: '100%', borderCollapse: 'collapse' }}>
        <thead>
          <tr style={{ textAlign: 'left', color: '#94a3b8' }}>
            <th>Type</th><th>Severity</th><th>When</th><th>Trip</th>
          </tr>
        </thead>
        <tbody>
          {violations.map((v) => (
            <tr key={v.id} style={{ borderTop: '1px solid #334155' }}>
              <td>{v.type}</td>
              <td>{v.severity}</td>
              <td>{v.ts}</td>
              <td><Link href={`/report/${v.trip_id}`} style={{ color: '#38bdf8' }}>view report</Link></td>
            </tr>
          ))}
          {!violations.length && (
            <tr><td colSpan={4} style={{ color: '#64748b' }}>No violations yet.</td></tr>
          )}
        </tbody>
      </table>
    </main>
  );
}
