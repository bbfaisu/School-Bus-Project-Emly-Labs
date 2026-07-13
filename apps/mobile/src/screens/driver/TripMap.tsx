import React, { useEffect, useState } from 'react';
import { View, Text, Button, StyleSheet, Alert } from 'react-native';
import MapView, { Marker, Polyline } from 'react-native-maps';
import * as Location from 'expo-location';
import { api } from '../../api';
import { useStore } from '../../store';
import { startTracking, stopTracking, getQueueCount } from '../../tracking';

export default function TripMap({ route, navigation }: any) {
  const { token, vehicle } = useStore();
  const tripId = route.params?.tripId;
  const [region, setRegion] = useState({ latitude: 34.0837, longitude: 74.7973, latitudeDelta: 0.02, longitudeDelta: 0.02 });
  const [stops, setStops] = useState<any[]>([]);
  const [routeCoords, setRouteCoords] = useState<{ latitude: number; longitude: number }[]>([]);
  const [queue, setQueue] = useState(0);
  const [currentSpeed, setCurrentSpeed] = useState(0);

  useEffect(() => {
    if (!token || !tripId) return;
    api.getTrip(token, tripId).then((t: any) => {
      setStops(t.stops || []);
      if (t.route_coords) {
        setRouteCoords(t.route_coords.map((c: any) => ({ latitude: c[1], longitude: c[0] })));
      }
    });
    startTracking(token, tripId, () => {});
    const id = setInterval(() => getQueueCount(setQueue), 3000);
    const sub = Location.watchPositionAsync({ accuracy: Location.Accuracy.High, timeInterval: 2000 }, (p) => {
      setRegion((r) => ({ ...r, latitude: p.coords.latitude, longitude: p.coords.longitude }));
      const speed = p.coords.speed && p.coords.speed > 0 ? p.coords.speed * 3.6 : 0;
      setCurrentSpeed(speed);
    });
    return () => {
      clearInterval(id);
      stopTracking();
      sub.then((s) => s.remove());
    };
  }, [token, tripId]);

  async function handleAddStop() {
    if (!token || !tripId) return;
    try {
      const loc = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
      const { latitude, longitude } = loc.coords;
      const stopName = `Stop ${stops.length + 1} (Driver added)`;

      await api.addStop(token, tripId, {
        name: stopName,
        lat: latitude,
        lng: longitude,
        radius_m: 50
      });

      // Reload stops and coordinates
      const t = await api.getTrip(token, tripId);
      setStops(t.stops || []);
      if (t.route_coords) {
        setRouteCoords(t.route_coords.map((c: any) => ({ latitude: c[1], longitude: c[0] })));
      }
      Alert.alert('Success', 'Stop added at your current location.');
    } catch (e: any) {
      Alert.alert('Error', e.message || 'Failed to add stop');
    }
  }

  async function complete() {
    if (!token || !tripId) return;
    try {
      await api.complete(token, tripId);
      stopTracking();
      navigation.replace('Dashboard');
    } catch (e: any) {
      Alert.alert('Error', e.message);
    }
  }

  return (
    <View style={styles.wrap}>
      <MapView style={styles.map} region={region} showsUserLocation>
        <Polyline coordinates={routeCoords} strokeColor="#10b981" strokeWidth={4} />
        {stops.map((s: any) => (
          <Marker
            key={s.id}
            coordinate={{ latitude: s.lat, longitude: s.lng }}
            title={s.name}
            pinColor={s.skipped ? 'grey' : 'green'}
          />
        ))}
      </MapView>
      <View style={styles.bar}>
        <Text style={styles.barText}>Bus: {vehicle?.bus_number}</Text>
        <Text style={styles.barText}>Speed: {(currentSpeed === 0 ? 0.01 : currentSpeed).toFixed(1)} km/h</Text>
        <Text style={styles.barText}>Queue: {queue}</Text>
      </View>
      <View style={{ flexDirection: 'row', gap: 8, padding: 8, backgroundColor: '#1e293b' }}>
        <View style={{ flex: 1 }}>
          <Button title="Add Stop Here" onPress={handleAddStop} color="#10b981" />
        </View>
        <View style={{ flex: 1 }}>
          <Button title="Complete Trip" onPress={complete} color="#ef4444" />
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1 },
  map: { flex: 1 },
  bar: { flexDirection: 'row', justifyContent: 'space-between', padding: 12, backgroundColor: '#0b6e4f' },
  barText: { color: '#fff', fontWeight: '600' },
});
