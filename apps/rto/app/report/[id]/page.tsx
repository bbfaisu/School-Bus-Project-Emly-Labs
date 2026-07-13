import Link from 'next/link';
import { fetchRto } from '../../../lib/api';

const TOKEN = process.env.RTO_TOKEN || '';

export default async function Report({ params }: { params: { id: string } }) {
  const report = (await fetchRto(TOKEN, `/reports/${params.id}`).catch(() => null)) as any;
  if (!report) return <main style={{ padding: 24, color: '#e2e8f0' }}>Report not found.</main>;

  return (
    <main style={{ padding: 24, maxWidth: 900, margin: '0 auto' }}>
      <Link href="/" style={{ color: '#38bdf8' }}>← Back</Link>
      <h1>Ride Report</h1>
      <p>Bus {report.vehicle?.bus_number} · {report.trip?.shift} · {report.duration_min ?? '—'} min</p>

      <section style={{ display: 'flex', gap: 16 }}>
        <div style={{ background: '#1e293b', padding: 16, borderRadius: 8, flex: 1 }}>
          <h3>Smoothness</h3><p style={{ fontSize: 24 }}>{report.scores?.smoothness}/100</p>
        </div>
        <div style={{ background: '#1e293b', padding: 16, borderRadius: 8, flex: 1 }}>
          <h3>Deviation</h3><p style={{ fontSize: 24 }}>{report.summary?.deviation_pct}%</p>
        </div>
      </section>

      <h2>Violation Summary</h2>
      <ul>
        <li>Over-speeding: {report.summary?.overspeed_count}</li>
        <li>Sudden stops: {report.summary?.sudden_stop_count}</li>
        <li>Rough ride: {report.summary?.rough_ride_count}</li>
        <li>Possible unsafe overtake: {report.summary?.overtake_count}</li>
        <li>Traffic jams: {report.summary?.traffic_jam_count}</li>
      </ul>

      <h2>Events</h2>
      <table style={{ width: '100%', borderCollapse: 'collapse' }}>
        <thead><tr style={{ textAlign: 'left', color: '#94a3b8' }}><th>Type</th><th>Severity</th><th>When</th></tr></thead>
        <tbody>
          {report.violations?.map((v: any, i: number) => (
            <tr key={i} style={{ borderTop: '1px solid #334155' }}>
              <td>{v.type}</td><td>{v.severity}</td><td>{v.ts}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </main>
  );
}
