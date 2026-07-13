import React, { useEffect, useState } from 'react';
import { View, Text, Button, StyleSheet, ScrollView, TouchableOpacity } from 'react-native';
import { api } from '../../api';
import { useStore } from '../../store';
import { io, Socket } from 'socket.io-client';
import { SOCKET_URL } from '../../config';

export default function Dashboard({ navigation }: any) {
  const { token, user, vehicle, setVehicle, setTrip, trip, pushAlert, logout } = useStore();
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!token) return;
    api.myVehicle(token).then((v: any) => {
      if (v) setVehicle(v);
      else pushAlert({ message: 'No vehicle assigned — ask admin', severity: 'warning', ts: new Date().toISOString() });
    });
  }, [token]);

  // Listen for parent "absent" + admin alerts on this trip's socket room.
  useEffect(() => {
    if (!trip?.id) return;
    const sock: Socket = io(SOCKET_URL, { transports: ['websocket'] });
    sock.emit('join_trip', { trip_id: trip.id });
    sock.on('absent', (p: any) => pushAlert({ message: `Skip stop: ${p.stop_name}`, severity: 'warning', ts: p.ts }));
    sock.on('alert', (p: any) => pushAlert({ message: p.message, severity: p.severity, ts: p.ts }));
    return () => { sock.disconnect(); };
  }, [trip?.id]);

  async function newTrip() {
    if (!token || !vehicle) return;
    setLoading(true);
    try {
      const t = await api.createTrip(token, vehicle.id, 'morning');
      setTrip(t);
      navigation.navigate('Checklist', { tripId: t.id });
    } finally {
      setLoading(false);
    }
  }

  const status = trip?.status ?? 'idle';

  return (
    <ScrollView contentContainerStyle={styles.wrap}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <Text style={styles.h1}>Mission Control</Text>
        <TouchableOpacity onPress={logout}>
          <Text style={{ color: '#b00020', fontWeight: '600' }}>Logout</Text>
        </TouchableOpacity>
      </View>
      <Text style={styles.sub}>{vehicle ? `Bus ${vehicle.bus_number}` : 'No vehicle'}</Text>
      <Text style={styles.status}>Trip state: {status.toUpperCase()}</Text>

      {status === 'idle' && (
        <Button title={loading ? '…' : 'Start New Trip'} onPress={newTrip} disabled={!vehicle || loading} />
      )}
      {status === 'completed' && (
        <Button title="New Trip" onPress={() => setTrip(undefined as any)} disabled={!vehicle} />
      )}

      {trip && status !== 'idle' && (
        <Button
          title={status === 'checklist' ? 'Open Checklist' : 'Open Live Map'}
          onPress={() => navigation.navigate(status === 'checklist' ? 'Checklist' : 'TripMap', { tripId: trip.id })}
        />
      )}

      <RecentAlerts />
    </ScrollView>
  );
}

function RecentAlerts() {
  const alerts = useStore((s) => s.alerts);
  if (!alerts.length) return null;
  return (
    <View style={styles.alerts}>
      <Text style={styles.h2}>Alerts</Text>
      {alerts.slice(0, 5).map((a) => (
        <Text key={a.id} style={styles.alertItem}>• {a.message}</Text>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { padding: 24, backgroundColor: '#f5f7f6', flexGrow: 1 },
  h1: { fontSize: 26, fontWeight: '700', color: '#0b6e4f' },
  sub: { fontSize: 16, color: '#555', marginVertical: 4 },
  status: { fontSize: 14, color: '#333', marginVertical: 12 },
  alerts: { marginTop: 24 },
  h2: { fontSize: 18, fontWeight: '600', marginBottom: 6 },
  alertItem: { fontSize: 14, color: '#b00020', marginVertical: 2 },
});
