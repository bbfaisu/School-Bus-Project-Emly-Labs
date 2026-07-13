import React, { useState } from 'react';
import { View, Text, Switch, Button, StyleSheet, ScrollView } from 'react-native';
import { api } from '../../api';
import { useStore } from '../../store';

const ITEMS = [
  { key: 'attendant', label: 'Attendant present' },
  { key: 'brakes', label: 'Brakes checked' },
  { key: 'tyres', label: 'Tyres / pressure OK' },
  { key: 'firstaid', label: 'First-aid kit present' },
  { key: 'fuel', label: 'Sufficient fuel' },
];

export default function Checklist({ route, navigation }: any) {
  const { token } = useStore();
  const tripId = route.params?.tripId;
  const [checks, setChecks] = useState<Record<string, boolean>>(
    Object.fromEntries(ITEMS.map((i) => [i.key, false])),
  );
  const [busy, setBusy] = useState(false);

  const allDone = ITEMS.every((i) => checks[i.key]);

  async function submit() {
    if (!token || !tripId) return;
    setBusy(true);
    try {
      await api.checklist(token, tripId, checks);
      await api.start(token, tripId);
      navigation.replace('TripMap', { tripId });
    } finally {
      setBusy(false);
    }
  }

  return (
    <ScrollView contentContainerStyle={styles.wrap}>
      <Text style={styles.h1}>Pre-Trip Safety Checklist</Text>
      {ITEMS.map((i) => (
        <View style={styles.row} key={i.key}>
          <Text style={styles.label}>{i.label}</Text>
          <Switch value={checks[i.key]} onValueChange={(v) => setChecks((c) => ({ ...c, [i.key]: v }))} />
        </View>
      ))}
      <Button title={busy ? '…' : 'Confirm & Start Trip'} onPress={submit} disabled={!allDone || busy} />
      {!allDone && <Text style={styles.note}>All items must be confirmed before starting.</Text>}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  wrap: { padding: 24, flexGrow: 1, backgroundColor: '#fff' },
  h1: { fontSize: 22, fontWeight: '700', marginBottom: 16, color: '#0b6e4f' },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 12, borderBottomWidth: 1, borderColor: '#eee' },
  label: { fontSize: 16 },
  note: { color: '#b00020', marginTop: 12, fontSize: 13 },
});
