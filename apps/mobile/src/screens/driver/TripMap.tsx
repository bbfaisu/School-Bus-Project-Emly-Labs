import React, { useEffect, useState } from 'react';
import { View, Text, Button, StyleSheet, Alert } from 'react-native';
import MapView, { Marker } from 'react-native-maps';
import * as Location from 'expo-location';
import { api } from '../../api';
import { useStore } from '../../store';
import { startTracking, stopTracking, getQueueCount } from '../../tracking';

export default function TripMap({ route, navigation }: any) {
  const { token, vehicle } = useStore();
  const tripId = route.params?.tripId;
  const [region, setRegion] = useState({ latitude: 34.0837, longitude: 74.7973, latitudeDelta: 0.02, longitudeDelta: 0.02 });
  const [stops, setStops] = useState<any[]>([]);
  const [queue, setQueue] = useState(0);

  useEffect(() => {
    if (!token || !tripId) return;
    api.getTrip(token, tripId).then((t: any) => setStops(t.stops || []));
    startTracking(token, tripId, () => {});
    const id = setInterval(() => getQueueCount(setQueue), 3000);
    const sub = Location.watchPositionAsync({ accuracy: Location.Accuracy.High, timeInterval: 2000 }, (p) => {
      setRegion((r) => ({ ...r, latitude: p.coords.latitude, longitude: p.coords.longitude }));
    });
    return () => {
      clearInterval(id);
      stopTracking();
      sub.then((s) => s.remove());
    };
  }, [token, tripId]);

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
        <Text style={styles.barText}>Offline queue: {queue}</Text>
      </View>
      <Button title="Complete Trip" onPress={complete} />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1 },
  map: { flex: 1 },
  bar: { flexDirection: 'row', justifyContent: 'space-between', padding: 12, backgroundColor: '#0b6e4f' },
  barText: { color: '#fff', fontWeight: '600' },
});
