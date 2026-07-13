import React, { useState } from 'react';
import { View, Text, TextInput, Button, StyleSheet, FlatList, TouchableOpacity, Alert } from 'react-native';
import { api, Vehicle } from '../../api';
import { useStore } from '../../store';

export default function SearchBus({ navigation }: any) {
  const { token, setBus, setParentTrip, setStop, logout } = useStore();
  const [q, setQ] = useState('JK01');
  const [results, setResults] = useState<Vehicle[]>([]);
  const [busy, setBusy] = useState(false);

  async function search() {
    if (!token) return;
    setBusy(true);
    try {
      const v: Vehicle[] = await api.searchBus(token, q);
      setResults(v);
    } finally {
      setBusy(false);
    }
  }

  async function select(v: Vehicle) {
    if (!token) return;
    const trip: any = await api.activeTrip(token, v.id);
    if (!trip) {
      Alert.alert('Not running', `Bus ${v.bus_number} has no active trip right now.`);
      return;
    }
    setBus(v.id, v.bus_number);
    setParentTrip(trip.id);
    const stops: any[] = await api.stops(token, v.id);
    if (stops[0]) setStop(stops[0].id, stops[0].name);
    navigation.navigate('Track');
  }

  return (
    <View style={styles.wrap}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <Text style={styles.h1}>Track a Bus</Text>
        <TouchableOpacity onPress={logout}>
          <Text style={{ color: '#b00020', fontWeight: '600' }}>Logout</Text>
        </TouchableOpacity>
      </View>
      <Text style={styles.sub}>Enter bus number — no student details needed.</Text>
      <View style={styles.row}>
        <TextInput style={styles.input} placeholder="Bus number" value={q} onChangeText={setQ} />
        <Button title={busy ? '…' : 'Search'} onPress={search} disabled={busy} />
      </View>
      <FlatList
        data={results}
        keyExtractor={(i) => i.id}
        renderItem={({ item }) => (
          <TouchableOpacity style={styles.item} onPress={() => select(item)}>
            <Text style={styles.itemText}>🚌 {item.bus_number}</Text>
          </TouchableOpacity>
        )}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, padding: 24, backgroundColor: '#f5f7fa' },
  h1: { fontSize: 24, fontWeight: '700', color: '#1565c0' },
  sub: { color: '#555', marginVertical: 8 },
  row: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  input: { flex: 1, backgroundColor: '#fff', borderRadius: 8, padding: 12 },
  item: { backgroundColor: '#fff', padding: 16, borderRadius: 8, marginVertical: 6 },
  itemText: { fontSize: 16, fontWeight: '600' },
});
