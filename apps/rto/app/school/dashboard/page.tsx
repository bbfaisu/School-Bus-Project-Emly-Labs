'use client';

import React, { useEffect, useState, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { io } from 'socket.io-client';

export default function SchoolDashboard() {
  const router = useRouter();
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<any>(null);
  const [activeTab, setActiveTab] = useState<'overview' | 'buses' | 'drivers' | 'assignments' | 'reports' | 'live-map' | 'routes'>('overview');

  // Lists
  const [vehicles, setVehicles] = useState<any[]>([]);
  const [drivers, setDrivers] = useState<any[]>([]);
  const [assignments, setAssignments] = useState<any[]>([]);
  const [violations, setViolations] = useState<any[]>([]);
  const [activeTrips, setActiveTrips] = useState<any[]>([]);

  // Live Map & Telemetry States
  const [selectedTripId, setSelectedTripId] = useState<string>('');
  const [liveTelemetry, setLiveTelemetry] = useState<any>(null);
  const [googleMapsLoaded, setGoogleMapsLoaded] = useState(false);
  const mapRef = useRef<any>(null);
  const markerRef = useRef<any>(null);

  // Analytics & Advanced Reports States
  const [analytics, setAnalytics] = useState<any>(null);
  const [reportDays, setReportDays] = useState<number>(7);
  const [selectedDetailedTripId, setSelectedDetailedTripId] = useState<string | null>(null);
  const [tripReportDetails, setTripReportDetails] = useState<any>(null);

  // Live Map Stops & Remote Stops States
  const [tripStops, setTripStops] = useState<any[]>([]);
  const [newStopName, setNewStopName] = useState('');
  const [newStopLat, setNewStopLat] = useState('');
  const [newStopLng, setNewStopLng] = useState('');

  // Pre-determined Routes & Stops Management States
  const [routesList, setRoutesList] = useState<any[]>([]);
  const [selectedRouteId, setSelectedRouteId] = useState<string>('');
  const [routeStopsList, setRouteStopsList] = useState<any[]>([]);
  const [newRouteName, setNewRouteName] = useState('');
  const [newRouteVehicleId, setNewRouteVehicleId] = useState('');
  const [newRouteStopName, setNewRouteStopName] = useState('');
  const [newRouteStopLat, setNewRouteStopLat] = useState('');
  const [newRouteStopLng, setNewRouteStopLng] = useState('');
  const [newRouteStopRadius, setNewRouteStopRadius] = useState('50');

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

  // Fetch stops automatically when selectedRouteId changes
  useEffect(() => {
    if (!token || !selectedRouteId) {
      setRouteStopsList([]);
      return;
    }
    fetchReq(`/admin/routes/${selectedRouteId}/stops`)
      .then((stops) => setRouteStopsList(stops))
      .catch((err) => setError(err.message || 'Failed to fetch route stops'));
  }, [token, selectedRouteId]);

  // Fetch lists when token, activeTab, or reportDays changes
  useEffect(() => {
    if (!token) return;
    loadTabData();
  }, [token, activeTab, reportDays]);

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
        const analy = await fetchReq(`/reports/analytics/summary?days=${reportDays}`);
        setAnalytics(analy);
      } else if (activeTab === 'live-map') {
        const trips = await fetchReq('/admin/active-trips');
        setActiveTrips(trips);
      } else if (activeTab === 'routes') {
        const routesData = await fetchReq('/admin/routes');
        setRoutesList(routesData);
        const vehs = await fetchReq('/admin/vehicles');
        setVehicles(vehs);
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

  async function viewTripReport(tripId: string) {
    setError('');
    setSelectedDetailedTripId(tripId);
    setTripReportDetails(null);
    try {
      const details = await fetchReq(`/reports/${tripId}`);
      setTripReportDetails(details);
    } catch (err: any) {
      setError(err.message || 'Failed to fetch trip details');
    }
  }

  // Load Google Maps dynamically in the browser
  useEffect(() => {
    if (typeof window === 'undefined') return;
    if ((window as any).google && (window as any).google.maps) {
      setGoogleMapsLoaded(true);
      return;
    }
    const googleKey = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY || '';
    if (!document.getElementById('google-maps-js')) {
      const script = document.createElement('script');
      script.id = 'google-maps-js';
      script.src = `https://maps.googleapis.com/maps/api/js?key=${googleKey}`;
      script.onload = () => setGoogleMapsLoaded(true);
      document.body.appendChild(script);
    } else {
      setGoogleMapsLoaded(true);
    }
  }, []);

  // Initialize Google Map and connect to WebSockets when activeTab === 'live-map' and selectedTripId changes
  useEffect(() => {
    if (!googleMapsLoaded || !selectedTripId || activeTab !== 'live-map') {
      setLiveTelemetry(null);
      setTripStops([]);
      return;
    }

    const google = (window as any).google;
    if (!google || !google.maps) return;

    let socket: any = null;
    let stopMarkers: any[] = [];
    let polylineRef: any = null;

    // Reset mapRef and markerRef
    if (mapRef.current) {
      mapRef.current = null;
      markerRef.current = null;
    }

    const initMapAndStops = async () => {
      try {
        const data = await fetchReq(`/trips/${selectedTripId}`);
        setTripStops(data.stops || []);

        const center = data.stops?.[0] ? { lat: data.stops[0].lat, lng: data.stops[0].lng } : { lat: 34.0837, lng: 74.7973 };
        const map = new google.maps.Map(document.getElementById('live-map-container'), {
          center,
          zoom: 13,
          mapTypeId: 'roadmap',
        });
        mapRef.current = map;

        // Traffic layer
        const trafficLayer = new google.maps.TrafficLayer();
        trafficLayer.setMap(map);

        // Draw Polyline
        if (data.route_coords && data.route_coords.length > 0) {
          const path = data.route_coords.map((c: any) => ({ lat: c[1], lng: c[0] }));
          polylineRef = new google.maps.Polyline({
            path,
            geodesic: true,
            strokeColor: '#0b6e4f',
            strokeOpacity: 0.8,
            strokeWeight: 4,
          });
          polylineRef.setMap(map);
        }

        // Draw Stop markers
        const drawStops = (stopsList: any[]) => {
          // Clear old
          stopMarkers.forEach(m => m.setMap(null));
          stopMarkers = [];
          
          stopsList.forEach((s: any) => {
            const marker = new google.maps.Marker({
              position: { lat: s.lat, lng: s.lng },
              map,
              title: s.name,
              icon: {
                url: 'https://maps.google.com/mapfiles/ms/icons/green-dot.png'
              }
            });
            stopMarkers.push(marker);
          });
        };

        drawStops(data.stops || []);

        // Connect socket
        const SOCKET_URL = process.env.NEXT_PUBLIC_SOCKET_URL || 'http://localhost:4000';
        socket = io(SOCKET_URL, { transports: ['websocket'] });
        socket.emit('join_trip', { trip_id: selectedTripId });

        socket.on('bus:move', (p: any) => {
          setLiveTelemetry(p);

          if (mapRef.current) {
            const displaySpeed = (p.speed_kmh === 0 || p.speed_kmh == null) ? 0.01 : p.speed_kmh;
            const statusText = displaySpeed > 0.5 ? 'Running' : 'Stopped';
            const position = { lat: p.lat, lng: p.lng };

            if (!markerRef.current) {
              markerRef.current = new google.maps.Marker({
                position,
                map: mapRef.current,
                title: `Bus ${p.bus_number}`,
                icon: {
                  url: 'https://maps.google.com/mapfiles/ms/icons/bus.png',
                }
              });
              const infoWindow = new google.maps.InfoWindow({
                content: `<div><b>Bus ${p.bus_number}</b><br/>Speed: ${displaySpeed.toFixed(2)} km/h<br/>Status: ${statusText}</div>`
              });
              (markerRef.current as any).infoWindow = infoWindow;
              infoWindow.open(mapRef.current, markerRef.current);
            } else {
              markerRef.current.setPosition(position);
              (markerRef.current as any).infoWindow.setContent(`<div><b>Bus ${p.bus_number}</b><br/>Speed: ${displaySpeed.toFixed(2)} km/h<br/>Status: ${statusText}</div>`);
            }
            mapRef.current.panTo(position);
          }
        });

        socket.on('stops:updated', async () => {
          // Re-fetch stops on the fly!
          try {
            const updated = await fetchReq(`/trips/${selectedTripId}`);
            setTripStops(updated.stops || []);
            drawStops(updated.stops || []);
            
            // Redraw polyline if updated
            if (updated.route_coords && updated.route_coords.length > 0) {
              if (polylineRef) polylineRef.setMap(null);
              const path = updated.route_coords.map((c: any) => ({ lat: c[1], lng: c[0] }));
              polylineRef = new google.maps.Polyline({
                path,
                geodesic: true,
                strokeColor: '#0b6e4f',
                strokeOpacity: 0.8,
                strokeWeight: 4,
              });
              polylineRef.setMap(mapRef.current);
            }
          } catch (e) {
            console.error('Failed to update stops on websocket event', e);
          }
        });

      } catch (err: any) {
        setError(err.message || 'Failed to initialize live map tracking details');
      }
    };

    initMapAndStops();

    return () => {
      if (socket) socket.disconnect();
      stopMarkers.forEach(m => m.setMap(null));
      if (polylineRef) polylineRef.setMap(null);
      if (mapRef.current) {
        mapRef.current = null;
        markerRef.current = null;
      }
    };
  }, [googleMapsLoaded, selectedTripId, activeTab]);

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

  async function handleRemoteAddStop(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setMessage('');
    setLoading(true);
    try {
      await fetchReq(`/trips/${selectedTripId}/stops`, {
        method: 'POST',
        body: JSON.stringify({
          name: newStopName,
          lat: parseFloat(newStopLat),
          lng: parseFloat(newStopLng),
          radius_m: 50,
        }),
      });
      setMessage(`Custom stop "${newStopName}" added successfully to the trip!`);
      setNewStopName('');
      setNewStopLat('');
      setNewStopLng('');
      
      // Trigger stops reload immediately
      const updated = await fetchReq(`/trips/${selectedTripId}`);
      setTripStops(updated.stops || []);
    } catch (err: any) {
      setError(err.message || 'Failed to add stop');
    } finally {
      setLoading(false);
    }
  }

  async function createRoute(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setMessage('');
    setLoading(true);
    try {
      await fetchReq('/admin/routes', {
        method: 'POST',
        body: JSON.stringify({
          name: newRouteName,
          vehicle_id: newRouteVehicleId || undefined,
        }),
      });
      setMessage(`Route "${newRouteName}" created successfully!`);
      setNewRouteName('');
      setNewRouteVehicleId('');
      
      const routesData = await fetchReq('/admin/routes');
      setRoutesList(routesData);
    } catch (err: any) {
      setError(err.message || 'Failed to create route');
    } finally {
      setLoading(false);
    }
  }

  async function promoteRoute(routeId: string) {
    setError('');
    setMessage('');
    setLoading(true);
    try {
      await fetchReq(`/admin/routes/${routeId}/promote`, {
        method: 'PATCH',
      });
      setMessage('Route set as active default for the bus!');
      
      const routesData = await fetchReq('/admin/routes');
      setRoutesList(routesData);
    } catch (err: any) {
      setError(err.message || 'Failed to activate route');
    } finally {
      setLoading(false);
    }
  }

  async function addStopToRoute(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setMessage('');
    if (!selectedRouteId) return;
    setLoading(true);
    try {
      await fetchReq(`/admin/routes/${selectedRouteId}/stops`, {
        method: 'POST',
        body: JSON.stringify({
          name: newRouteStopName,
          lat: parseFloat(newRouteStopLat),
          lng: parseFloat(newRouteStopLng),
          radius_m: parseInt(newRouteStopRadius),
          order: routeStopsList.length + 1,
        }),
      });
      setMessage(`Stop "${newRouteStopName}" added successfully to the route!`);
      setNewRouteStopName('');
      setNewRouteStopLat('');
      setNewRouteStopLng('');
      setNewRouteStopRadius('50');
      
      const stops = await fetchReq(`/admin/routes/${selectedRouteId}/stops`);
      setRouteStopsList(stops);
    } catch (err: any) {
      setError(err.message || 'Failed to add stop to route');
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
            onClick={() => setActiveTab('live-map')}
            style={activeTab === 'live-map' ? styles.activeNavLink : styles.navLink}
          >
            📍 Live Tracking Map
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
          <button
            onClick={() => setActiveTab('routes')}
            style={activeTab === 'routes' ? styles.activeNavLink : styles.navLink}
          >
            🛣️ Routes & Stops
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
        {activeTab === 'live-map' && (
          <div>
            <div style={styles.tabSplit}>
              <div style={styles.splitList}>
                <h2 style={styles.subTitle}>Select Active Bus Trip to Track</h2>
                <div style={styles.tableWrapper}>
                  <table style={styles.table}>
                    <thead>
                      <tr style={styles.thRow}>
                        <th style={styles.th}>Bus Number</th>
                        <th style={styles.th}>Driver</th>
                        <th style={styles.th}>Shift</th>
                        <th style={styles.th}>Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {activeTrips.map((t) => (
                        <tr key={t.id} style={{ ...styles.tr, background: selectedTripId === t.id ? '#334155' : 'transparent' }}>
                          <td style={styles.td}>🚌 {t.bus_number}</td>
                          <td style={styles.td}>👤 {t.driver_name || 'N/A'}</td>
                          <td style={styles.td}>{t.shift.toUpperCase()}</td>
                          <td style={styles.td}>
                            <button
                              onClick={() => setSelectedTripId(t.id)}
                              style={{
                                padding: '6px 12px',
                                background: selectedTripId === t.id ? '#10b981' : '#475569',
                                border: 'none',
                                borderRadius: '4px',
                                color: '#fff',
                                fontWeight: 'bold',
                                cursor: 'pointer'
                              }}
                            >
                              {selectedTripId === t.id ? 'Tracking Live' : 'Track Bus'}
                            </button>
                          </td>
                        </tr>
                      ))}
                      {!activeTrips.length && (
                        <tr>
                          <td colSpan={4} style={styles.noData}>
                            No active trips running right now. Run a trip in the Driver Mobile app to track it here.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>

                {(() => {
                  const selectedTrip = activeTrips.find((t) => t.id === selectedTripId);
                  return (
                    selectedTripId && liveTelemetry && (
                      <div style={{ marginTop: '24px', background: '#1e293b', padding: '20px', borderRadius: '8px', border: '1px solid #334155' }}>
                        <h3 style={{ margin: '0 0 12px 0', color: '#f8fafc' }}>Bus Telemetry Panel</h3>
                        <div style={{ display: 'flex', gap: '20px', flexWrap: 'wrap' }}>
                          <div style={{ flex: 1, minWidth: '120px' }}>
                            <p style={{ fontSize: '12px', color: '#94a3b8', margin: '0 0 4px 0', textTransform: 'uppercase' }}>Bus Number</p>
                            <p style={{ fontSize: '18px', fontWeight: 'bold', color: '#fff', margin: 0 }}>🚌 {liveTelemetry.bus_number}</p>
                          </div>
                          {selectedTrip?.started_at && (
                            <div style={{ flex: 1, minWidth: '120px' }}>
                              <p style={{ fontSize: '12px', color: '#94a3b8', margin: '0 0 4px 0', textTransform: 'uppercase' }}>Started At</p>
                              <p style={{ fontSize: '18px', fontWeight: 'bold', color: '#fff', margin: 0 }}>⏱️ {new Date(selectedTrip.started_at).toLocaleTimeString()}</p>
                            </div>
                          )}
                          <div style={{ flex: 1, minWidth: '120px' }}>
                            <p style={{ fontSize: '12px', color: '#94a3b8', margin: '0 0 4px 0', textTransform: 'uppercase' }}>Current Speed</p>
                            <p style={{ fontSize: '18px', fontWeight: 'bold', color: '#fff', margin: 0 }}>
                              ⚡ {(liveTelemetry.speed_kmh === 0 || liveTelemetry.speed_kmh == null ? 0.01 : liveTelemetry.speed_kmh).toFixed(2)} km/h
                            </p>
                          </div>
                          <div style={{ flex: 1, minWidth: '120px' }}>
                            <p style={{ fontSize: '12px', color: '#94a3b8', margin: '0 0 4px 0', textTransform: 'uppercase' }}>Bus Status</p>
                            <p style={{
                              fontSize: '18px',
                              fontWeight: 'bold',
                              color: (liveTelemetry.speed_kmh || 0) > 0.5 ? '#34d399' : '#fbbf24',
                              margin: 0
                            }}>
                              {(liveTelemetry.speed_kmh || 0) > 0.5 ? 'RUNNING' : 'STOPPED'}
                            </p>
                          </div>
                          <div style={{ flex: 1, minWidth: '120px' }}>
                            <p style={{ fontSize: '12px', color: '#94a3b8', margin: '0 0 4px 0', textTransform: 'uppercase' }}>Battery</p>
                            <p style={{ fontSize: '18px', fontWeight: 'bold', color: '#fff', margin: 0 }}>🔋 {liveTelemetry.battery_pct}%</p>
                          </div>
                          <div style={{ flex: 1, minWidth: '120px' }}>
                            <p style={{ fontSize: '12px', color: '#94a3b8', margin: '0 0 4px 0', textTransform: 'uppercase' }}>Last Ping</p>
                            <p style={{ fontSize: '14px', color: '#cbd5e1', margin: 0 }}>{new Date(liveTelemetry.ts).toLocaleTimeString()}</p>
                          </div>
                        </div>

                        {/* Real-time Wait Time Indicator */}
                        {liveTelemetry.stop_wait && (
                          <div style={{ marginTop: '16px', background: '#0f766e22', border: '1px solid #0f766e44', padding: '12px', borderRadius: '6px' }}>
                            <p style={{ fontSize: '11px', color: '#2dd4bf', margin: '0 0 4px 0', textTransform: 'uppercase', fontWeight: 'bold', letterSpacing: '0.5px' }}>
                              ⏳ Picking Up Child (Wait Duration)
                            </p>
                            <p style={{ fontSize: '15px', fontWeight: 'bold', color: '#fff', margin: 0 }}>
                              Waiting at stop: <span style={{ color: '#2dd4bf' }}>{liveTelemetry.stop_wait.stop_name}</span> ({liveTelemetry.stop_wait.wait_seconds} seconds)
                            </p>
                          </div>
                        )}

                        {/* List Scheduled stops */}
                        <div style={{ marginTop: '20px' }}>
                          <h4 style={{ margin: '0 0 8px 0', color: '#cbd5e1', fontSize: '13px' }}>Scheduled Route Stops</h4>
                          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                            {tripStops.map((s: any, idx: number) => (
                              <span key={s.id} style={{
                                padding: '4px 10px',
                                background: s.skipped ? '#334155' : '#05966922',
                                border: `1px solid ${s.skipped ? '#475569' : '#05966944'}`,
                                borderRadius: '12px',
                                fontSize: '12px',
                                color: s.skipped ? '#94a3b8' : '#34d399',
                                textDecorationLine: s.skipped ? 'line-through' : 'none'
                              }}>
                                {idx + 1}. {s.name}
                              </span>
                            ))}
                          </div>
                        </div>
                      </div>
                    )
                  );
                })()}
              </div>
 
              <div style={styles.splitForm}>
                <h2 style={styles.subTitle}>Live Tracking Map</h2>
                {selectedTripId ? (
                  <div>
                    <div
                      id="live-map-container"
                      style={{
                        height: '350px',
                        background: '#0f172a',
                        borderRadius: '8px',
                        border: '1px solid #334155',
                        overflow: 'hidden'
                      }}
                    />
                    
                    {/* Add Stop Form */}
                    <form onSubmit={handleRemoteAddStop} style={{ marginTop: '16px', background: '#1e293b', padding: '16px', borderRadius: '8px', border: '1px solid #334155' }}>
                      <h3 style={{ margin: '0 0 12px 0', fontSize: '14px', color: '#f8fafc', fontWeight: 'bold' }}>
                        ➕ Add Custom Stop to Active Trip Route
                      </h3>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                        <input
                          type="text"
                          placeholder="Stop Name (e.g. Sector 4)"
                          value={newStopName}
                          onChange={(e) => setNewStopName(e.target.value)}
                          style={styles.formInput}
                          required
                        />
                        <div style={{ display: 'flex', gap: '10px' }}>
                          <input
                            type="number"
                            step="any"
                            placeholder="Latitude"
                            value={newStopLat}
                            onChange={(e) => setNewStopLat(e.target.value)}
                            style={{ ...styles.formInput, flex: 1 }}
                            required
                          />
                          <input
                            type="number"
                            step="any"
                            placeholder="Longitude"
                            value={newStopLng}
                            onChange={(e) => setNewStopLng(e.target.value)}
                            style={{ ...styles.formInput, flex: 1 }}
                            required
                          />
                        </div>
                        <button type="submit" disabled={loading} style={{ ...styles.formBtn, width: '100%', margin: '8px 0 0 0' }}>
                          {loading ? 'Adding stop...' : 'Add Stop to Route'}
                        </button>
                      </div>
                    </form>
                  </div>
                ) : (
                  <div style={{
                    height: '350px',
                    background: '#0f172a',
                    borderRadius: '8px',
                    border: '1px dashed #334155',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    color: '#64748b',
                    textAlign: 'center',
                    padding: '20px'
                  }}>
                    Select a bus on the left to activate the live tracking map view.
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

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

        {activeTab === 'routes' && (
          <div style={styles.tabSplit}>
            {/* Left Side: Create Route & List Routes */}
            <div style={styles.splitList}>
              <h2 style={styles.subTitle}>Define Routes</h2>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
                
                {/* Form to Create Route */}
                <form onSubmit={createRoute} style={{ background: '#1e293b', padding: '16px', borderRadius: '8px', border: '1px solid #334155' }}>
                  <h3 style={{ margin: '0 0 12px 0', fontSize: '14px', color: '#f8fafc' }}>🛣️ Create Route</h3>
                  <div style={{ display: 'flex', gap: '10px', marginBottom: '10px' }}>
                    <input
                      type="text"
                      placeholder="Route Name (e.g. Route A)"
                      value={newRouteName}
                      onChange={(e) => setNewRouteName(e.target.value)}
                      style={{ ...styles.formInput, flex: 2 }}
                      required
                    />
                    <select
                      value={newRouteVehicleId}
                      onChange={(e) => setNewRouteVehicleId(e.target.value)}
                      style={{ ...styles.formInput, flex: 1.5, background: '#0f172a', color: '#fff' }}
                      required
                    >
                      <option value="">-- Assign Bus --</option>
                      {vehicles.map((v) => (
                        <option key={v.id} value={v.id}>🚌 {v.bus_number}</option>
                      ))}
                    </select>
                  </div>
                  <button type="submit" disabled={loading} style={styles.formBtn}>
                    {loading ? 'Creating...' : 'Create Route'}
                  </button>
                </form>

                {/* Routes List Table */}
                <div style={styles.tableWrapper}>
                  <table style={styles.table}>
                    <thead>
                      <tr style={styles.thRow}>
                        <th style={styles.th}>Route Name</th>
                        <th style={styles.th}>Assigned Bus</th>
                        <th style={styles.th}>Status</th>
                        <th style={styles.th}>Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {routesList.map((r) => {
                        const bus = vehicles.find((v) => v.id === r.vehicle_id);
                        return (
                          <tr key={r.id} style={{ ...styles.tr, background: selectedRouteId === r.id ? '#334155' : 'transparent' }}>
                            <td style={styles.td}>🛣️ {r.name}</td>
                            <td style={styles.td}>{bus ? `🚌 ${bus.bus_number}` : 'Unassigned'}</td>
                            <td style={styles.td}>
                              {r.is_default ? (
                                <span style={{ background: '#10b98122', color: '#10b981', padding: '2px 8px', borderRadius: '10px', fontSize: '11px', fontWeight: 'bold' }}>
                                  ACTIVE
                                </span>
                              ) : (
                                <span style={{ background: '#47556922', color: '#94a3b8', padding: '2px 8px', borderRadius: '10px', fontSize: '11px' }}>
                                  INACTIVE
                                </span>
                              )}
                            </td>
                            <td style={styles.td}>
                              <div style={{ display: 'flex', gap: '6px' }}>
                                <button
                                  onClick={() => setSelectedRouteId(r.id)}
                                  style={{
                                    padding: '4px 8px',
                                    background: selectedRouteId === r.id ? '#10b981' : '#475569',
                                    border: 'none',
                                    borderRadius: '4px',
                                    color: '#fff',
                                    fontSize: '11px',
                                    fontWeight: 'bold',
                                    cursor: 'pointer'
                                  }}
                                >
                                  Edit Stops
                                </button>
                                {!r.is_default && r.vehicle_id && (
                                  <button
                                    onClick={() => promoteRoute(r.id)}
                                    style={{
                                      padding: '4px 8px',
                                      background: '#3b82f6',
                                      border: 'none',
                                      borderRadius: '4px',
                                      color: '#fff',
                                      fontSize: '11px',
                                      fontWeight: 'bold',
                                      cursor: 'pointer'
                                    }}
                                  >
                                    Set Active
                                  </button>
                                )}
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                      {!routesList.length && (
                        <tr>
                          <td colSpan={4} style={styles.noData}>No routes created yet. Create one above.</td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>

              </div>
            </div>

            {/* Right Side: Route Stops List & Add Stop Form */}
            <div style={styles.splitForm}>
              <h2 style={styles.subTitle}>Stops on Selected Route</h2>
              {selectedRouteId ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
                  
                  {/* Add Stop to Route Form */}
                  <form onSubmit={addStopToRoute} style={{ background: '#0f172a', padding: '16px', borderRadius: '8px', border: '1px solid #334155' }}>
                    <h3 style={{ margin: '0 0 12px 0', fontSize: '14px', color: '#f8fafc', fontWeight: 'bold' }}>
                      📍 Add Pre-Determined Stop
                    </h3>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                      <input
                        type="text"
                        placeholder="Stop Name (e.g. Oak Street Crossing)"
                        value={newRouteStopName}
                        onChange={(e) => setNewRouteStopName(e.target.value)}
                        style={styles.formInput}
                        required
                      />
                      <div style={{ display: 'flex', gap: '10px' }}>
                        <input
                          type="number"
                          step="any"
                          placeholder="Latitude (e.g. 34.085)"
                          value={newRouteStopLat}
                          onChange={(e) => setNewRouteStopLat(e.target.value)}
                          style={{ ...styles.formInput, flex: 1 }}
                          required
                        />
                        <input
                          type="number"
                          step="any"
                          placeholder="Longitude (e.g. 74.801)"
                          value={newRouteStopLng}
                          onChange={(e) => setNewRouteStopLng(e.target.value)}
                          style={{ ...styles.formInput, flex: 1 }}
                          required
                        />
                      </div>
                      <input
                        type="number"
                        placeholder="Radius in meters (e.g. 50)"
                        value={newRouteStopRadius}
                        onChange={(e) => setNewRouteStopRadius(e.target.value)}
                        style={styles.formInput}
                        required
                      />
                      <button type="submit" disabled={loading} style={styles.formBtn}>
                        {loading ? 'Adding stop...' : 'Add Stop to Route'}
                      </button>
                    </div>
                  </form>

                  {/* Scheduled Stops list for selected route */}
                  <div style={styles.tableWrapper}>
                    <table style={styles.table}>
                      <thead>
                        <tr style={styles.thRow}>
                          <th style={styles.th}>Seq</th>
                          <th style={styles.th}>Stop Name</th>
                          <th style={styles.th}>Geofence Radius</th>
                          <th style={styles.th}>Coordinates</th>
                        </tr>
                      </thead>
                      <tbody>
                        {routeStopsList.map((s, idx) => (
                          <tr key={s.id} style={styles.tr}>
                            <td style={styles.td}>📍 {idx + 1}</td>
                            <td style={styles.td}>{s.name}</td>
                            <td style={styles.td}>{s.radius_m}m</td>
                            <td style={styles.td}>{s.lat.toFixed(5)}, {s.lng.toFixed(5)}</td>
                          </tr>
                        ))}
                        {!routeStopsList.length && (
                          <tr>
                            <td colSpan={4} style={styles.noData}>No stops registered for this route. Add one above.</td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>

                </div>
              ) : (
                <div style={{
                  padding: '40px',
                  background: '#0f172a',
                  border: '1px dashed #334155',
                  borderRadius: '8px',
                  color: '#64748b',
                  textAlign: 'center'
                }}>
                  Select a route from the left table to inspect and define its stops.
                </div>
              )}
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
            {/* Header Filters */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '24px' }}>
              <h2 style={{ fontSize: '22px', fontWeight: 'bold', color: '#f8fafc', margin: 0 }}>Fleet Analytics & Safety Reports</h2>
              <div style={{ display: 'flex', gap: '12px', alignItems: 'center' }}>
                <span style={{ fontSize: '13px', color: '#94a3b8' }}>Filter Timeframe:</span>
                <select
                  value={reportDays}
                  onChange={(e) => setReportDays(Number(e.target.value))}
                  style={{
                    padding: '8px 12px',
                    background: '#1e293b',
                    border: '1px solid #334155',
                    borderRadius: '6px',
                    color: '#fff',
                    fontSize: '13px',
                    outline: 'none',
                    cursor: 'pointer'
                  }}
                >
                  <option value={1}>Today (24 Hours)</option>
                  <option value={7}>Last 7 Days</option>
                  <option value={30}>Last 30 Days</option>
                  <option value={90}>Last 90 Days</option>
                </select>
              </div>
            </div>

            {/* Analytics Dashboard Grid */}
            {analytics && (
              <div style={{ marginBottom: '32px' }}>
                {/* Stats Summary Row */}
                <div style={{ display: 'flex', gap: '20px', marginBottom: '24px' }}>
                  <div style={{ flex: 1, background: '#1e293b', padding: '16px 20px', borderRadius: '8px', border: '1px solid #334155' }}>
                    <h4 style={{ margin: '0 0 4px 0', fontSize: '12px', color: '#94a3b8', textTransform: 'uppercase', letterSpacing: '0.5px' }}>Fleet Mileage Trips</h4>
                    <p style={{ margin: 0, fontSize: '24px', fontWeight: 'bold', color: '#f8fafc' }}>{analytics.summary.total_trips} Runs</p>
                  </div>
                  <div style={{ flex: 1, background: '#1e293b', padding: '16px 20px', borderRadius: '8px', border: '1px solid #334155' }}>
                    <h4 style={{ margin: '0 0 4px 0', fontSize: '12px', color: '#94a3b8', textTransform: 'uppercase', letterSpacing: '0.5px' }}>Buses Deployed</h4>
                    <p style={{ margin: 0, fontSize: '24px', fontWeight: 'bold', color: '#f8fafc' }}>{analytics.summary.active_buses} Buses</p>
                  </div>
                  <div style={{ flex: 1, background: '#1e293b', padding: '16px 20px', borderRadius: '8px', border: '1px solid #334155' }}>
                    <h4 style={{ margin: '0 0 4px 0', fontSize: '12px', color: '#94a3b8', textTransform: 'uppercase', letterSpacing: '0.5px' }}>Safety Violations</h4>
                    <p style={{ margin: 0, fontSize: '24px', fontWeight: 'bold', color: analytics.summary.total_violations > 0 ? '#ef4444' : '#10b981' }}>
                      ⚠️ {analytics.summary.total_violations} Registered
                    </p>
                  </div>
                </div>

                <div style={styles.tabSplit}>
                  {/* Driver Safety Leaderboard */}
                  <div style={styles.splitList}>
                    <h3 style={{ ...styles.subTitle, fontSize: '16px', color: '#f1f5f9' }}>Driver Safety Performance Index</h3>
                    <div style={styles.tableWrapper}>
                      <table style={styles.table}>
                        <thead>
                          <tr style={styles.thRow}>
                            <th style={styles.th}>Driver Name</th>
                            <th style={styles.th}>Runs Completed</th>
                            <th style={styles.th}>Violations</th>
                            <th style={styles.th}>Fleet Grade</th>
                          </tr>
                        </thead>
                        <tbody>
                          {analytics.leaderboard.map((d: any, idx: number) => {
                            const ratio = d.trips_count > 0 ? (d.violations_count / d.trips_count) : 0;
                            let grade = 'A+';
                            let gradeColor = '#10b981';
                            if (d.violations_count > 0) {
                              if (ratio <= 0.3) { grade = 'A'; gradeColor = '#34d399'; }
                              else if (ratio <= 0.8) { grade = 'B'; gradeColor = '#60a5fa'; }
                              else if (ratio <= 1.5) { grade = 'C'; gradeColor = '#fbbf24'; }
                              else if (ratio <= 3.0) { grade = 'D'; gradeColor = '#f97316'; }
                              else { grade = 'F'; gradeColor = '#ef4444'; }
                            }

                            return (
                              <tr key={idx} style={styles.tr}>
                                <td style={styles.td}>👤 {d.driver_name}</td>
                                <td style={styles.td}>{d.trips_count}</td>
                                <td style={styles.td}>{d.violations_count}</td>
                                <td style={styles.td}>
                                  <span style={{
                                    background: `${gradeColor}22`,
                                    color: gradeColor,
                                    padding: '4px 10px',
                                    borderRadius: '12px',
                                    fontWeight: 'bold',
                                    fontSize: '12px'
                                  }}>
                                    Grade {grade}
                                  </span>
                                </td>
                              </tr>
                            );
                          })}
                          {!analytics.leaderboard.length && (
                            <tr>
                              <td colSpan={4} style={styles.noData}>No driver runs logged in this timeframe.</td>
                            </tr>
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  {/* Violation Category Breakdown */}
                  <div style={styles.splitForm}>
                    <h3 style={{ ...styles.subTitle, fontSize: '16px', color: '#f1f5f9' }}>Incident Category Breakdown</h3>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '14px', marginTop: '12px' }}>
                      {analytics.breakdown.map((b: any, idx: number) => (
                        <div key={idx} style={{ background: '#0f172a', padding: '12px', borderRadius: '6px', border: '1px solid #334155' }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '13px', marginBottom: '4px' }}>
                            <span style={{ color: '#cbd5e1', fontWeight: '600', textTransform: 'capitalize' }}>
                              🚨 {b.type.replace('_', ' ')}
                            </span>
                            <span style={{ color: '#f8fafc', fontWeight: 'bold' }}>{b.count} events</span>
                          </div>
                          <div style={{ height: '6px', background: '#334155', borderRadius: '3px', overflow: 'hidden' }}>
                            <div style={{
                              width: `${Math.min(100, (b.count / (analytics.summary.total_violations || 1)) * 100)}%`,
                              height: '100%',
                              background: b.type === 'overspeed' ? '#f87171' : b.type === 'sudden_stop' ? '#fbbf24' : '#60a5fa'
                            }} />
                          </div>
                        </div>
                      ))}
                      {!analytics.breakdown.length && (
                        <div style={{ textAlign: 'center', padding: '30px 0', color: '#64748b' }}>
                          Clean sheet! No safety violations registered.
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* Trip Detailed Scorecard Modal Overlay */}
            {selectedDetailedTripId && (
              <div style={{
                position: 'fixed',
                top: 0, left: 0, right: 0, bottom: 0,
                background: 'rgba(15, 23, 42, 0.85)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                zIndex: 9999,
                padding: '20px'
              }}>
                <div style={{
                  background: '#1e293b',
                  width: '100%',
                  maxWidth: '650px',
                  borderRadius: '12px',
                  border: '1px solid #334155',
                  padding: '28px',
                  boxShadow: '0 20px 25px -5px rgb(0 0 0 / 0.3), 0 8px 10px -6px rgb(0 0 0 / 0.3)'
                }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
                    <h3 style={{ margin: 0, fontSize: '20px', fontWeight: 'bold', color: '#f8fafc' }}>
                      📋 Detailed Ride Scorecard
                    </h3>
                    <button
                      onClick={() => setSelectedDetailedTripId(null)}
                      style={{ background: 'transparent', border: 'none', color: '#94a3b8', fontSize: '20px', cursor: 'pointer' }}
                    >
                      ✕
                    </button>
                  </div>

                  {!tripReportDetails ? (
                    <div style={{ textAlign: 'center', padding: '40px', color: '#94a3b8' }}>
                      Loading ride metrics & telemetry...
                    </div>
                  ) : (
                    <div>
                      {/* Trip Meta */}
                      <div style={{ display: 'flex', gap: '20px', background: '#0f172a', padding: '16px', borderRadius: '8px', border: '1px solid #334155', marginBottom: '20px' }}>
                        <div style={{ flex: 1 }}>
                          <p style={{ fontSize: '11px', color: '#94a3b8', margin: '0 0 2px 0', textTransform: 'uppercase' }}>Vehicle No</p>
                          <p style={{ fontSize: '15px', fontWeight: 'bold', color: '#fff', margin: 0 }}>🚌 {tripReportDetails.vehicle?.bus_number || 'N/A'}</p>
                        </div>
                        <div style={{ flex: 1 }}>
                          <p style={{ fontSize: '11px', color: '#94a3b8', margin: '0 0 2px 0', textTransform: 'uppercase' }}>Shift</p>
                          <p style={{ fontSize: '15px', fontWeight: 'bold', color: '#fff', margin: 0 }}>☀️ {tripReportDetails.trip?.shift.toUpperCase()}</p>
                        </div>
                        <div style={{ flex: 1.5 }}>
                          <p style={{ fontSize: '11px', color: '#94a3b8', margin: '0 0 2px 0', textTransform: 'uppercase' }}>Trip Duration</p>
                          <p style={{ fontSize: '15px', fontWeight: 'bold', color: '#fff', margin: 0 }}>
                            ⏱️ {tripReportDetails.duration_min != null ? `${tripReportDetails.duration_min} minutes` : 'In Progress'}
                          </p>
                        </div>
                      </div>

                      {/* Scores */}
                      <div style={{ display: 'flex', gap: '20px', marginBottom: '24px' }}>
                        <div style={{ flex: 1, background: '#0f172a', padding: '16px', borderRadius: '8px', border: '1px solid #334155', textAlign: 'center' }}>
                          <p style={{ fontSize: '12px', color: '#cbd5e1', margin: '0 0 4px 0' }}>Smoothness Index</p>
                          <p style={{
                            fontSize: '28px',
                            fontWeight: 'bold',
                            color: tripReportDetails.scores?.smoothness >= 85 ? '#10b981' : tripReportDetails.scores?.smoothness >= 70 ? '#fbbf24' : '#ef4444',
                            margin: 0
                          }}>
                            {tripReportDetails.scores?.smoothness}/100
                          </p>
                        </div>
                        <div style={{ flex: 1, background: '#0f172a', padding: '16px', borderRadius: '8px', border: '1px solid #334155', textAlign: 'center' }}>
                          <p style={{ fontSize: '12px', color: '#cbd5e1', margin: '0 0 4px 0' }}>Route Compliance</p>
                          <p style={{
                            fontSize: '28px',
                            fontWeight: 'bold',
                            color: tripReportDetails.summary?.deviation_pct <= 10 ? '#10b981' : '#ef4444',
                            margin: 0
                          }}>
                            {(100 - tripReportDetails.summary?.deviation_pct).toFixed(1)}%
                          </p>
                        </div>
                      </div>

                      {/* Violations Summary counts */}
                      <h4 style={{ margin: '0 0 10px 0', color: '#cbd5e1', fontSize: '14px' }}>Event Log Summary</h4>
                      <div style={{ background: '#0f172a', padding: '16px', borderRadius: '8px', border: '1px solid #334155' }}>
                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px', fontSize: '13px' }}>
                          <div>⚡ Overspeeding instances: <span style={{ fontWeight: 'bold', color: '#fff' }}>{tripReportDetails.summary?.overspeed_count}</span></div>
                          <div>🛑 Sudden Braking: <span style={{ fontWeight: 'bold', color: '#fff' }}>{tripReportDetails.summary?.sudden_stop_count}</span></div>
                          <div>💨 Rough Cornering/Ride: <span style={{ fontWeight: 'bold', color: '#fff' }}>{tripReportDetails.summary?.rough_ride_count}</span></div>
                          <div>🚗 Unsafe Overtake: <span style={{ fontWeight: 'bold', color: '#fff' }}>{tripReportDetails.summary?.overtake_count}</span></div>
                          <div>⏳ Traffic Congestions: <span style={{ fontWeight: 'bold', color: '#fff' }}>{tripReportDetails.summary?.traffic_jam_count}</span></div>
                        </div>
                      </div>
                    </div>
                  )}

                  <div style={{ marginTop: '24px', display: 'flex', justifyContent: 'flex-end' }}>
                    <button
                      onClick={() => setSelectedDetailedTripId(null)}
                      style={{
                        padding: '10px 20px',
                        background: '#334155',
                        color: '#cbd5e1',
                        border: 'none',
                        borderRadius: '6px',
                        fontWeight: 'bold',
                        cursor: 'pointer',
                        fontSize: '13px'
                      }}
                    >
                      Close Report
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* Detailed Violation Log */}
            <h2 style={styles.subTitle}>Detailed Violations Log</h2>
            <div style={styles.tableWrapper}>
              <table style={styles.table}>
                <thead>
                  <tr style={styles.thRow}>
                    <th style={styles.th}>Violation Type</th>
                    <th style={styles.th}>Severity</th>
                    <th style={styles.th}>Registered Time</th>
                    <th style={styles.th}>Telemetry / Details</th>
                    <th style={styles.th}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {violations.map((v) => (
                    <tr key={v.id} style={styles.tr}>
                      <td style={styles.td}>
                        <span style={styles.violationBadge}>{v.type.replace('_', ' ')}</span>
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
                      <td style={styles.td}>
                        <button
                          onClick={() => viewTripReport(v.trip_id)}
                          style={{
                            padding: '4px 8px',
                            background: '#38bdf822',
                            color: '#38bdf8',
                            border: '1px solid #38bdf844',
                            borderRadius: '4px',
                            fontSize: '11px',
                            fontWeight: '600',
                            cursor: 'pointer'
                          }}
                        >
                          View Scorecard
                        </button>
                      </td>
                    </tr>
                  ))}
                  {!violations.length && (
                    <tr>
                      <td colSpan={5} style={styles.noData}>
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
