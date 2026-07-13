import React, { useEffect, useRef, useState } from 'react';
import { View, Text, Button, StyleSheet, Alert } from 'react-native';
import { Animated, Easing } from 'react-native';
import MapView, { Marker, AnimatedRegion, Polyline } from 'react-native-maps';
import { io, Socket } from 'socket.io-client';
import * as Location from 'expo-location';
import { api } from '../../api';
import { useStore } from '../../store';
import { SOCKET_URL } from '../../config';

function getDistanceMeters(lat1: number, lon1: number, lat2: number, lon2: number) {
  const R = 6371000; // Radius of the earth in m
  const dLat = (lat2 - lat1) * Math.PI / 180;
  const dLon = (lon2 - lon1) * Math.PI / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
    Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c; // Distance in m
}

export default function TrackMap() {
  const { token, vehicleId, busNumber, tripId, stopId, stopName, setParentTrip } = useStore();
  
  const bus = useRef<any>(
    new AnimatedRegion({ latitude: 34.0837, longitude: 74.7973, latitudeDelta: 0.02, longitudeDelta: 0.02 }),
  ).current;

  const [etaText, setEtaText] = useState('Waiting for bus…');
  const [alert, setAlert] = useState('');

  // Parent telemetry/proximity state
  const [parentLocation, setParentLocation] = useState<Location.LocationObject | null>(null);
  const [busCoords, setBusCoords] = useState<{ latitude: number; longitude: number } | null>(null);
  const [busSpeed, setBusSpeed] = useState<number>(0.01);
  const [busStatus, setBusStatus] = useState<string>('Stopped');
  const [parentEtaText, setParentEtaText] = useState('Acquiring parent GPS...');
  const [tripStartedAt, setTripStartedAt] = useState<string | null>(null);
  const [routeCoords, setRouteCoords] = useState<{ latitude: number; longitude: number }[]>([]);
  const [stopWaitInfo, setStopWaitInfo] = useState<{ stop_name: string; wait_seconds: number } | null>(null);

  // Load trip metadata to find started_at time & route coords
  useEffect(() => {
    if (!token || !tripId) return;
    api.getTrip(token, tripId)
      .then((res: any) => {
        if (res?.trip?.started_at) {
          setTripStartedAt(res.trip.started_at);
        }
        if (res?.route_coords) {
          setRouteCoords(res.route_coords.map((c: any) => ({ latitude: c[1], longitude: c[0] })));
        }
      })
      .catch(() => {});
  }, [token, tripId]);

  // Track parent's location
  useEffect(() => {
    let watcher: Location.LocationSubscription | null = null;
    (async () => {
      let { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        setParentEtaText('Parent location permission denied.');
        return;
      }
      try {
        let loc = await Location.getCurrentPositionAsync({});
        setParentLocation(loc);
        
        watcher = await Location.watchPositionAsync(
          { accuracy: Location.Accuracy.Balanced, timeInterval: 5000, distanceInterval: 10 },
          (newLoc) => setParentLocation(newLoc)
        );
      } catch (err) {
        setParentEtaText('Failed to acquire GPS.');
      }
    })();

    return () => {
      if (watcher) watcher.remove();
    };
  }, []);

  // Listen to bus coordinates and speed
  useEffect(() => {
    if (!token || !tripId) return;
    const sock: Socket = io(SOCKET_URL, { transports: ['websocket'] });
    sock.emit('join_trip', { trip_id: tripId });
    
    sock.on('bus:move', (p: any) => {
      setBusCoords({ latitude: p.lat, longitude: p.lng });
      
      const speed = (p.speed_kmh === 0 || p.speed_kmh == null) ? 0.01 : p.speed_kmh;
      setBusSpeed(speed);
      setBusStatus(speed > 0.5 ? 'Running' : 'Stopped');
      setStopWaitInfo(p.stop_wait || null);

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

  // Proximity ETA calculation
  useEffect(() => {
    if (!busCoords || !parentLocation) {
      setParentEtaText('Waiting for live coordinates update...');
      return;
    }

    const dist = getDistanceMeters(
      busCoords.latitude,
      busCoords.longitude,
      parentLocation.coords.latitude,
      parentLocation.coords.longitude
    );

    const speedMs = (busSpeed * 1000) / 3600;
    const etaSeconds = dist / speedMs;
    const etaMins = Math.round(etaSeconds / 60);

    let displayEta = '';
    if (etaMins > 600) {
      displayEta = '> 10 hours';
    } else if (etaMins >= 60) {
      const hrs = Math.floor(etaMins / 60);
      const mins = etaMins % 60;
      displayEta = `${hrs}h ${mins}m`;
    } else {
      displayEta = `${etaMins} mins`;
    }

    const distStr = dist > 1000 ? `${(dist / 1000).toFixed(2)} km` : `${Math.round(dist)} meters`;
    setParentEtaText(`Bus is ${distStr} away from you.\nProximity ETA: ${displayEta} (@ ${busSpeed.toFixed(2)} km/h)`);
  }, [busCoords, parentLocation, busSpeed]);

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
      <MapView style={styles.map} showsTraffic={true} initialRegion={{ latitude: 34.0837, longitude: 74.7973, latitudeDelta: 0.05, longitudeDelta: 0.05 }}>
        <Polyline coordinates={routeCoords} strokeColor="#0b6e4f" strokeWidth={4} />
        <Marker.Animated coordinate={bus} title={busNumber} pinColor="blue" />
        {parentLocation && (
          <Marker
            coordinate={{
              latitude: parentLocation.coords.latitude,
              longitude: parentLocation.coords.longitude,
            }}
            title="Your Location"
            pinColor="green"
          />
        )}
      </MapView>
      <View style={styles.panel}>
        <Text style={styles.eta}>{etaText}</Text>
        
        <View style={{ backgroundColor: '#f1f5f9', padding: 12, borderRadius: 8, marginVertical: 4 }}>
          <Text style={{ fontWeight: 'bold', color: '#1e293b', marginBottom: 4 }}>Live Proximity Stats:</Text>
          <Text style={{ fontSize: 14, color: '#334155', lineHeight: 20 }}>
            Status: <Text style={{ fontWeight: 'bold', color: busStatus === 'Running' ? '#10b981' : '#f59e0b' }}>{busStatus.toUpperCase()}</Text>
          </Text>
          <Text style={{ fontSize: 14, color: '#334155', lineHeight: 20, marginTop: 2 }}>
            Bus Speed: <Text style={{ fontWeight: 'bold', color: '#1e293b' }}>{busSpeed.toFixed(2)} km/h</Text>
          </Text>
          {stopWaitInfo ? (
            <Text style={{ fontSize: 14, color: '#0f766e', fontWeight: 'bold', marginTop: 4 }}>
              ⏳ Waiting for child at: {stopWaitInfo.stop_name} ({stopWaitInfo.wait_seconds}s)
            </Text>
          ) : null}
          {!!tripStartedAt && (
            <Text style={{ fontSize: 13, color: '#475569', marginTop: 2 }}>
              Trip Started: <Text style={{ fontWeight: '600', color: '#1e293b' }}>{new Date(tripStartedAt).toLocaleTimeString()}</Text>
            </Text>
          )}
          <Text style={{ fontSize: 13, color: '#475569', marginTop: 4 }}>{parentEtaText}</Text>
        </View>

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
