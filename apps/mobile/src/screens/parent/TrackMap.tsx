import React, { useEffect, useRef, useState } from 'react';
import { View, Text, Button, StyleSheet, Alert } from 'react-native';
import { Animated, Easing } from 'react-native';
import MapView, { Marker, AnimatedRegion } from 'react-native-maps';
import { io, Socket } from 'socket.io-client';
import { api } from '../../api';
import { useStore } from '../../store';
import { SOCKET_URL } from '../../config';

export default function TrackMap() {
  const { token, vehicleId, busNumber, tripId, stopId, stopName, setParentTrip } = useStore();
  // ponytail: AnimatedRegion typings are awkward; keep it loosely typed.
  const bus = useRef<any>(
    new AnimatedRegion({ latitude: 34.0837, longitude: 74.7973, latitudeDelta: 0.02, longitudeDelta: 0.02 }),
  ).current;
  const [etaText, setEtaText] = useState('Waiting for bus…');
  const [alert, setAlert] = useState('');

  useEffect(() => {
    if (!token || !tripId) return;
    const sock: Socket = io(SOCKET_URL, { transports: ['websocket'] });
    sock.emit('join_trip', { trip_id: tripId });
    sock.on('bus:move', (p: any) => {
      AnimatedRegion.timing(bus, {
        latitude: p.lat,
        longitude: p.lng,
        latitudeDelta: 0.02,
        longitudeDelta: 0.02,
        duration: 1000,
        easing: Easing.linear,
        useNativeDriver: false,
      }).start();
    });
    sock.on('alert', (p: any) => setAlert(`⚠ ${p.message}`));
    sock.on('trip_started', () => setAlert('Trip started'));
    return () => { sock.disconnect(); };
  }, [token, tripId]);

  // ETA + proximity poll.
  useEffect(() => {
    if (!token || !tripId || !stopId) return;
    const poll = async () => {
      try {
        const e: any = await api.eta(token, tripId, stopId);
        setEtaText(`${busNumber}: ${e.distance_m}m away · ETA ${e.eta_min}min (±${e.confidence_min})`);
        if (e.distance_m < 500) setAlert(`🚌 Bus is ${e.distance_m}m from ${e.stop_name}`);
      } catch {}
    };
    poll();
    const id = setInterval(poll, 10000);
    return () => clearInterval(id);
  }, [token, tripId, stopId]);

  async function markAbsent() {
    if (!token || !tripId || !stopId) {
      Alert.alert('No stop selected', 'Pick a stop first.');
      return;
    }
    await api.markAbsent(token, tripId, stopId);
    Alert.alert('Marked absent', `Driver notified to skip ${stopName}.`);
  }

  return (
    <View style={styles.wrap}>
      <MapView style={styles.map} initialRegion={{ latitude: 34.0837, longitude: 74.7973, latitudeDelta: 0.05, longitudeDelta: 0.05 }}>
        <Marker.Animated coordinate={bus} title={busNumber} pinColor="blue" />
      </MapView>
      <View style={styles.panel}>
        <Text style={styles.eta}>{etaText}</Text>
        {!!stopName && <Text style={styles.stop}>Your stop: {stopName}</Text>}
        {!!alert && <Text style={styles.alert}>{alert}</Text>}
        <Button title="Mark My Child's Stop Absent" onPress={markAbsent} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1 },
  map: { flex: 1 },
  panel: { padding: 16, backgroundColor: '#fff', gap: 8 },
  eta: { fontSize: 16, fontWeight: '600' },
  stop: { color: '#1565c0' },
  alert: { color: '#b00020', fontWeight: '600' },
});
