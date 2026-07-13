'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';

export default function SchoolDashboard() {
  const router = useRouter();
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<any>(null);
  const [activeTab, setActiveTab] = useState<'overview' | 'buses' | 'drivers' | 'assignments' | 'reports'>('overview');

  // Lists
  const [vehicles, setVehicles] = useState<any[]>([]);
  const [drivers, setDrivers] = useState<any[]>([]);
  const [assignments, setAssignments] = useState<any[]>([]);
  const [violations, setViolations] = useState<any[]>([]);

  // Form Inputs
  const [busNumber, setBusNumber] = useState('');
  const [driverName, setDriverName] = useState('');
  const [driverEmail, setDriverEmail] = useState('');
  const [driverPhone, setDriverPhone] = useState('');
  const [driverPassword, setDriverPassword] = useState('');

  const [selectedDriverId, setSelectedDriverId] = useState('');
  const [selectedVehicleId, setSelectedVehicleId] = useState('');

  // Statuses
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3000/api';

  useEffect(() => {
    const t = localStorage.getItem('safebus_admin_token');
    const uStr = localStorage.getItem('safebus_admin_user');
    if (!t || !uStr) {
      router.push('/school/login');
      return;
    }
    setToken(t);
    setUser(JSON.parse(uStr));
  }, []);

  // Fetch lists when token or activeTab changes
  useEffect(() => {
    if (!token) return;
    loadTabData();
  }, [token, activeTab]);

  async function loadTabData() {
    setError('');
    setMessage('');
    try {
      if (activeTab === 'overview') {
        const viols = await fetchReq('/reports/violations/recent');
        setViolations(viols);
        // Quick loads for counters
        const vehs = await fetchReq('/admin/vehicles');
        setVehicles(vehs);
        const drvs = await fetchReq('/admin/drivers');
        setDrivers(drvs);
      } else if (activeTab === 'buses') {
        const vehs = await fetchReq('/admin/vehicles');
        setVehicles(vehs);
      } else if (activeTab === 'drivers') {
        const drvs = await fetchReq('/admin/drivers');
        setDrivers(drvs);
      } else if (activeTab === 'assignments') {
        const assigns = await fetchReq('/admin/assignments');
        setAssignments(assigns);
        const vehs = await fetchReq('/admin/vehicles');
        setVehicles(vehs);
        const drvs = await fetchReq('/admin/drivers');
        setDrivers(drvs);
      } else if (activeTab === 'reports') {
        const viols = await fetchReq('/reports/violations/recent');
        setViolations(viols);
      }
    } catch (err: any) {
      setError(err.message || 'Failed to fetch data');
    }
  }

  async function fetchReq(path: string, opts: RequestInit = {}) {
    const res = await fetch(`${API_URL}${path}`, {
      ...opts,
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
        ...(opts.headers || {}),
      },
    });
    if (!res.ok) throw new Error(`HTTP ${res.status} on ${path}`);
    return res.json();
  }

  async function addBus(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setMessage('');
    setLoading(true);
    try {
      await fetchReq('/admin/vehicles', {
        method: 'POST',
        body: JSON.stringify({ bus_number: busNumber }),
      });
      setMessage(`Bus ${busNumber} created successfully!`);
      setBusNumber('');
      loadTabData();
    } catch (err: any) {
      setError(err.message || 'Failed to create vehicle');
    } finally {
      setLoading(false);
    }
  }

  async function addDriver(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setMessage('');
    setLoading(true);
    try {
      await fetchReq('/admin/drivers', {
        method: 'POST',
        body: JSON.stringify({
          name: driverName,
          email: driverEmail,
          phone: driverPhone || undefined,
          password: driverPassword,
        }),
      });
      setMessage(`Driver ${driverName} registered! Credentials email: ${driverEmail}`);
      setDriverName('');
      setDriverEmail('');
      setDriverPhone('');
      setDriverPassword('');
      loadTabData();
    } catch (err: any) {
      setError(err.message || 'Failed to create driver');
    } finally {
      setLoading(false);
    }
  }

  async function linkDriverBus(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setMessage('');
    if (!selectedDriverId || !selectedVehicleId) {
      setError('Please select both a driver and a bus');
      return;
    }
    setLoading(true);
    try {
      await fetchReq('/admin/assignments', {
        method: 'POST',
        body: JSON.stringify({
          driver_id: selectedDriverId,
          vehicle_id: selectedVehicleId,
        }),
      });
      setMessage('Driver linked to bus successfully!');
      setSelectedDriverId('');
      setSelectedVehicleId('');
      loadTabData();
    } catch (err: any) {
      setError(err.message || 'Failed to create assignment');
    } finally {
      setLoading(false);
    }
  }

  function logout() {
    localStorage.removeItem('safebus_admin_token');
    localStorage.removeItem('safebus_admin_user');
    router.push('/school/login');
  }

  if (!token) return <div style={styles.container}>Loading dashboard...</div>;

  return (
    <div style={styles.dashboard}>
      {/* Sidebar */}
      <aside style={styles.sidebar}>
        <div style={styles.logoWrap}>
          <TextLogo />
        </div>
        <nav style={styles.nav}>
          <button
            onClick={() => setActiveTab('overview')}
            style={activeTab === 'overview' ? styles.activeNavLink : styles.navLink}
          >
            📊 Overview
          </button>
          <button
            onClick={() => setActiveTab('buses')}
            style={activeTab === 'buses' ? styles.activeNavLink : styles.navLink}
          >
            🚌 Buses
          </button>
          <button
            onClick={() => setActiveTab('drivers')}
            style={activeTab === 'drivers' ? styles.activeNavLink : styles.navLink}
          >
            👤 Drivers
          </button>
          <button
            onClick={() => setActiveTab('assignments')}
            style={activeTab === 'assignments' ? styles.activeNavLink : styles.navLink}
          >
            🔗 Assignments
          </button>
          <button
            onClick={() => setActiveTab('reports')}
            style={activeTab === 'reports' ? styles.activeNavLink : styles.navLink}
          >
            ⚠️ Safety Reports
          </button>
        </nav>
        <div style={styles.sidebarFooter}>
          <p style={styles.userName}>Logged in as: {user?.name || 'Admin'}</p>
          <button onClick={logout} style={styles.logoutBtn}>
            Log Out
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <main style={styles.content}>
        <header style={styles.header}>
          <h1 style={styles.headerTitle}>
            {activeTab.charAt(0).toUpperCase() + activeTab.slice(1)} Console
          </h1>
          <p style={styles.headerSubtitle}>Manage school buses, drivers, and safety records</p>
        </header>

        {/* Global Message Banners */}
        {!!error && <div style={styles.errorBanner}>{error}</div>}
        {!!message && <div style={styles.successBanner}>{message}</div>}

        {/* Tab Renderers */}
        {activeTab === 'overview' && (
          <div>
            <div style={styles.statsRow}>
              <div style={styles.statCard}>
                <h3 style={styles.statLabel}>Total Fleet</h3>
                <p style={styles.statVal}>{vehicles.length} Buses</p>
              </div>
              <div style={styles.statCard}>
                <h3 style={styles.statLabel}>Active Crew</h3>
                <p style={styles.statVal}>{drivers.length} Drivers</p>
              </div>
              <div style={styles.statCard}>
                <h3 style={styles.statLabel}>Violations Warning</h3>
                <p style={{ ...styles.statVal, color: '#ef4444' }}>
                  {violations.filter((v) => v.severity === 'critical' || v.severity === 'warning').length} Logged
                </p>
              </div>
            </div>

            <h2 style={styles.subTitle}>Recent Violations (Real-Time Feed)</h2>
            <div style={styles.tableWrapper}>
              <table style={styles.table}>
                <thead>
                  <tr style={styles.thRow}>
                    <th style={styles.th}>Type</th>
                    <th style={styles.th}>Severity</th>
                    <th style={styles.th}>Time</th>
                    <th style={styles.th}>Details</th>
                  </tr>
                </thead>
                <tbody>
                  {violations.slice(0, 10).map((v) => (
                    <tr key={v.id} style={styles.tr}>
                      <td style={styles.td}>
                        <span style={styles.violationBadge}>{v.type}</span>
                      </td>
                      <td style={styles.td}>
                        <span
                          style={{
                            color:
                              v.severity === 'critical'
                                ? '#f87171'
                                : v.severity === 'warning'
                                ? '#fbbf24'
                                : '#34d399',
                            fontWeight: 'bold',
                          }}
                        >
                          {v.severity.toUpperCase()}
                        </span>
                      </td>
                      <td style={styles.td}>{new Date(v.ts).toLocaleString()}</td>
                      <td style={styles.td}>
                        {v.detail ? JSON.stringify(v.detail) : 'No details'}
                      </td>
                    </tr>
                  ))}
                  {!violations.length && (
                    <tr>
                      <td colSpan={4} style={styles.noData}>
                        No violations registered yet.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {activeTab === 'buses' && (
          <div style={styles.tabSplit}>
            <div style={styles.splitList}>
              <h2 style={styles.subTitle}>Fleet List</h2>
              <div style={styles.tableWrapper}>
                <table style={styles.table}>
                  <thead>
                    <tr style={styles.thRow}>
                      <th style={styles.th}>Bus Number</th>
                      <th style={styles.th}>Added On</th>
                    </tr>
                  </thead>
                  <tbody>
                    {vehicles.map((v) => (
                      <tr key={v.id} style={styles.tr}>
                        <td style={styles.td}>🚌 {v.bus_number}</td>
                        <td style={styles.td}>{new Date(v.created_at).toLocaleDateString()}</td>
                      </tr>
                    ))}
                    {!vehicles.length && (
                      <tr>
                        <td colSpan={2} style={styles.noData}>
                          No buses registered. Use the form to add one.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            <form onSubmit={addBus} style={styles.splitForm}>
              <h2 style={styles.subTitle}>Register New Bus</h2>
              <div style={styles.formGroup}>
                <label style={styles.formLabel}>Bus Number / License Plate</label>
                <input
                  type="text"
                  placeholder="e.g. JK01-BUS-99"
                  value={busNumber}
                  onChange={(e) => setBusNumber(e.target.value)}
                  style={styles.formInput}
                  required
                />
              </div>
              <button type="submit" disabled={loading} style={styles.formBtn}>
                {loading ? 'Saving...' : 'Add Bus'}
              </button>
            </form>
          </div>
        )}

        {activeTab === 'drivers' && (
          <div style={styles.tabSplit}>
            <div style={styles.splitList}>
              <h2 style={styles.subTitle}>Driver Roster</h2>
              <div style={styles.tableWrapper}>
                <table style={styles.table}>
                  <thead>
                    <tr style={styles.thRow}>
                      <th style={styles.th}>Name</th>
                      <th style={styles.th}>Email</th>
                      <th style={styles.th}>Phone</th>
                    </tr>
                  </thead>
                  <tbody>
                    {drivers.map((d) => (
                      <tr key={d.id} style={styles.tr}>
                        <td style={styles.td}>👤 {d.name}</td>
                        <td style={styles.td}>{d.email}</td>
                        <td style={styles.td}>{d.phone || 'N/A'}</td>
                      </tr>
                    ))}
                    {!drivers.length && (
                      <tr>
                        <td colSpan={3} style={styles.noData}>
                          No drivers registered. Use the form to create accounts.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            <form onSubmit={addDriver} style={styles.splitForm}>
              <h2 style={styles.subTitle}>Create Driver Login</h2>
              <div style={styles.formGroup}>
                <label style={styles.formLabel}>Full Name</label>
                <input
                  type="text"
                  placeholder="e.g. Rajesh Kumar"
                  value={driverName}
                  onChange={(e) => setDriverName(e.target.value)}
                  style={styles.formInput}
                  required
                />
              </div>
              <div style={styles.formGroup}>
                <label style={styles.formLabel}>Email Address</label>
                <input
                  type="email"
                  placeholder="driver@school.com"
                  value={driverEmail}
                  onChange={(e) => setDriverEmail(e.target.value)}
                  style={styles.formInput}
                  required
                />
              </div>
              <div style={styles.formGroup}>
                <label style={styles.formLabel}>Phone Number (Optional)</label>
                <input
                  type="text"
                  placeholder="e.g. +91 99999 88888"
                  value={driverPhone}
                  onChange={(e) => setDriverPhone(e.target.value)}
                  style={styles.formInput}
                />
              </div>
              <div style={styles.formGroup}>
                <label style={styles.formLabel}>Credentials Password</label>
                <input
                  type="password"
                  placeholder="Minimum 6 characters"
                  value={driverPassword}
                  onChange={(e) => setDriverPassword(e.target.value)}
                  style={styles.formInput}
                  required
                />
              </div>
              <button type="submit" disabled={loading} style={styles.formBtn}>
                {loading ? 'Creating...' : 'Register Driver'}
              </button>
            </form>
          </div>
        )}

        {activeTab === 'assignments' && (
          <div style={styles.tabSplit}>
            <div style={styles.splitList}>
              <h2 style={styles.subTitle}>Active Bus Links</h2>
              <div style={styles.tableWrapper}>
                <table style={styles.table}>
                  <thead>
                    <tr style={styles.thRow}>
                      <th style={styles.th}>Driver</th>
                      <th style={styles.th}>Assigned Bus</th>
                      <th style={styles.th}>Linked On</th>
                    </tr>
                  </thead>
                  <tbody>
                    {assignments.map((a) => (
                      <tr key={a.id} style={styles.tr}>
                        <td style={styles.td}>👤 {a.driver_name} ({a.driver_email})</td>
                        <td style={styles.td}>🚌 {a.bus_number}</td>
                        <td style={styles.td}>{new Date(a.created_at).toLocaleDateString()}</td>
                      </tr>
                    ))}
                    {!assignments.length && (
                      <tr>
                        <td colSpan={3} style={styles.noData}>
                          No active driver-to-bus assignments found. Link them below.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            <form onSubmit={linkDriverBus} style={styles.splitForm}>
              <h2 style={styles.subTitle}>Link Driver to Bus</h2>
              <div style={styles.formGroup}>
                <label style={styles.formLabel}>Select Driver</label>
                <select
                  value={selectedDriverId}
                  onChange={(e) => setSelectedDriverId(e.target.value)}
                  style={styles.formSelect}
                  required
                >
                  <option value="">-- Choose Driver --</option>
                  {drivers.map((d) => (
                    <option key={d.id} value={d.id}>
                      👤 {d.name} ({d.email})
                    </option>
                  ))}
                </select>
              </div>

              <div style={styles.formGroup}>
                <label style={styles.formLabel}>Select Bus</label>
                <select
                  value={selectedVehicleId}
                  onChange={(e) => setSelectedVehicleId(e.target.value)}
                  style={styles.formSelect}
                  required
                >
                  <option value="">-- Choose Bus --</option>
                  {vehicles.map((v) => (
                    <option key={v.id} value={v.id}>
                      🚌 {v.bus_number}
                    </option>
                  ))}
                </select>
              </div>

              <button type="submit" disabled={loading} style={styles.formBtn}>
                {loading ? 'Linking...' : 'Establish Active Link'}
              </button>
            </form>
          </div>
        )}

        {activeTab === 'reports' && (
          <div>
            <h2 style={styles.subTitle}>All Logged Violations</h2>
            <div style={styles.tableWrapper}>
              <table style={styles.table}>
                <thead>
                  <tr style={styles.thRow}>
                    <th style={styles.th}>Violation Type</th>
                    <th style={styles.th}>Severity</th>
                    <th style={styles.th}>Registered Time</th>
                    <th style={styles.th}>Telemetry / Details</th>
                  </tr>
                </thead>
                <tbody>
                  {violations.map((v) => (
                    <tr key={v.id} style={styles.tr}>
                      <td style={styles.td}>
                        <span style={styles.violationBadge}>{v.type}</span>
                      </td>
                      <td style={styles.td}>
                        <span
                          style={{
                            color:
                              v.severity === 'critical'
                                ? '#f87171'
                                : v.severity === 'warning'
                                ? '#fbbf24'
                                : '#34d399',
                            fontWeight: 'bold',
                          }}
                        >
                          {v.severity.toUpperCase()}
                        </span>
                      </td>
                      <td style={styles.td}>{new Date(v.ts).toLocaleString()}</td>
                      <td style={styles.td}>
                        {v.detail ? JSON.stringify(v.detail) : 'No details'}
                      </td>
                    </tr>
                  ))}
                  {!violations.length && (
                    <tr>
                      <td colSpan={4} style={styles.noData}>
                        No violations logged.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}

function TextLogo() {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
      <span style={{ fontSize: '24px' }}>🛡️</span>
      <div>
        <h2 style={{ fontSize: '18px', fontWeight: 'bold', color: '#fff', margin: 0 }}>SafeBus</h2>
        <p style={{ fontSize: '11px', color: '#10b981', margin: 0, textTransform: 'uppercase', letterSpacing: '1px' }}>School Admin</p>
      </div>
    </div>
  );
}

const styles = {
  container: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: '100vh',
    background: '#0f172a',
    color: '#94a3b8',
  },
  dashboard: {
    display: 'flex',
    minHeight: '100vh',
    background: '#0f172a',
    color: '#e2e8f0',
    fontFamily: 'system-ui, sans-serif',
  },
  sidebar: {
    width: '260px',
    background: '#1e293b',
    borderRight: '1px solid #334155',
    display: 'flex',
    flexDirection: 'column' as const,
    padding: '24px 16px',
  },
  logoWrap: {
    marginBottom: '32px',
    paddingLeft: '8px',
  },
  nav: {
    display: 'flex',
    flexDirection: 'column' as const,
    gap: '8px',
    flex: 1,
  },
  navLink: {
    textAlign: 'left' as const,
    padding: '12px 16px',
    background: 'transparent',
    border: 'none',
    color: '#cbd5e1',
    borderRadius: '6px',
    cursor: 'pointer',
    fontSize: '14px',
    fontWeight: '600' as const,
  },
  activeNavLink: {
    textAlign: 'left' as const,
    padding: '12px 16px',
    background: '#334155',
    border: 'none',
    color: '#f8fafc',
    borderRadius: '6px',
    cursor: 'pointer',
    fontSize: '14px',
    fontWeight: 'bold' as const,
    borderLeft: '4px solid #10b981',
  },
  sidebarFooter: {
    borderTop: '1px solid #334155',
    paddingTop: '16px',
  },
  userName: {
    fontSize: '12px',
    color: '#94a3b8',
    marginBottom: '12px',
    paddingLeft: '8px',
  },
  logoutBtn: {
    width: '100%',
    padding: '8px',
    background: '#7f1d1d',
    color: '#fca5a5',
    border: '1px solid #991b1b',
    borderRadius: '6px',
    cursor: 'pointer',
    fontSize: '12px',
    fontWeight: 'bold' as const,
  },
  content: {
    flex: 1,
    padding: '40px',
    overflowY: 'auto' as const,
  },
  header: {
    marginBottom: '32px',
  },
  headerTitle: {
    fontSize: '28px',
    fontWeight: 'bold',
    color: '#f8fafc',
    margin: '0 0 4px 0',
  },
  headerSubtitle: {
    fontSize: '14px',
    color: '#94a3b8',
    margin: 0,
  },
  errorBanner: {
    background: '#7f1d1d',
    color: '#fca5a5',
    padding: '12px 16px',
    borderRadius: '6px',
    fontSize: '14px',
    marginBottom: '20px',
    border: '1px solid #991b1b',
  },
  successBanner: {
    background: '#064e3b',
    color: '#a7f3d0',
    padding: '12px 16px',
    borderRadius: '6px',
    fontSize: '14px',
    marginBottom: '20px',
    border: '1px solid #047857',
  },
  statsRow: {
    display: 'flex',
    gap: '20px',
    marginBottom: '32px',
  },
  statCard: {
    flex: 1,
    background: '#1e293b',
    padding: '20px',
    borderRadius: '10px',
    border: '1px solid #334155',
  },
  statLabel: {
    fontSize: '12px',
    fontWeight: 'bold' as const,
    color: '#94a3b8',
    textTransform: 'uppercase' as const,
    margin: '0 0 6px 0',
  },
  statVal: {
    fontSize: '24px',
    fontWeight: 'bold' as const,
    color: '#f8fafc',
    margin: 0,
  },
  subTitle: {
    fontSize: '18px',
    fontWeight: 'bold',
    color: '#cbd5e1',
    marginBottom: '16px',
    marginTop: '0px',
  },
  tableWrapper: {
    background: '#1e293b',
    borderRadius: '8px',
    border: '1px solid #334155',
    overflow: 'hidden',
  },
  table: {
    width: '100%',
    borderCollapse: 'collapse' as const,
    fontSize: '14px',
  },
  thRow: {
    background: '#0f172a',
    textAlign: 'left' as const,
  },
  th: {
    padding: '12px 16px',
    color: '#94a3b8',
    fontWeight: '600',
    borderBottom: '1px solid #334155',
  },
  tr: {
    borderBottom: '1px solid #334155',
  },
  td: {
    padding: '14px 16px',
    color: '#cbd5e1',
  },
  violationBadge: {
    background: '#334155',
    color: '#e2e8f0',
    padding: '4px 8px',
    borderRadius: '4px',
    fontSize: '12px',
    fontWeight: 'bold' as const,
  },
  noData: {
    padding: '24px',
    textAlign: 'center' as const,
    color: '#64748b',
  },
  tabSplit: {
    display: 'flex',
    gap: '30px',
    alignItems: 'flex-start',
  },
  splitList: {
    flex: 1.6,
  },
  splitForm: {
    flex: 1,
    background: '#1e293b',
    padding: '24px',
    borderRadius: '8px',
    border: '1px solid #334155',
  },
  formGroup: {
    marginBottom: '16px',
  },
  formLabel: {
    display: 'block',
    fontSize: '12px',
    fontWeight: 'bold' as const,
    color: '#94a3b8',
    marginBottom: '6px',
    textTransform: 'uppercase' as const,
  },
  formInput: {
    width: '100%',
    padding: '10px 12px',
    background: '#0f172a',
    border: '1px solid #334155',
    borderRadius: '6px',
    color: '#fff',
    fontSize: '14px',
    outline: 'none',
  },
  formSelect: {
    width: '100%',
    padding: '10px 12px',
    background: '#0f172a',
    border: '1px solid #334155',
    borderRadius: '6px',
    color: '#fff',
    fontSize: '14px',
    outline: 'none',
  },
  formBtn: {
    width: '100%',
    padding: '12px',
    background: '#10b981',
    color: '#fff',
    border: 'none',
    borderRadius: '6px',
    fontWeight: 'bold' as const,
    cursor: 'pointer',
    fontSize: '14px',
    marginTop: '8px',
  },
};
