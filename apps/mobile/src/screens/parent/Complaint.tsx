import React, { useState } from 'react';
import { View, Text, TextInput, Button, StyleSheet, Alert } from 'react-native';
import { api } from '../../api';
import { useStore } from '../../store';

export default function Complaint() {
  const { token, vehicleId, busNumber } = useStore();
  const [category, setCategory] = useState('safety');
  const [description, setDescription] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit() {
    if (!token) return;
    setBusy(true);
    try {
      await api.complain(token, { vehicle_id: vehicleId, category, description });
      Alert.alert('Submitted', 'Thank you — the school will review your report.');
      setDescription('');
    } finally {
      setBusy(false);
    }
  }

  return (
    <View style={styles.wrap}>
      <Text style={styles.h1}>Report a Safety Issue</Text>
      {busNumber && <Text style={styles.sub}>Bus: {busNumber}</Text>}
      <TextInput style={styles.input} placeholder="Category (e.g. overspeed, behavior)" value={category} onChangeText={setCategory} />
      <TextInput style={[styles.input, styles.area]} placeholder="Describe the issue…" value={description} onChangeText={setDescription} multiline />
      <Button title={busy ? '…' : 'Submit'} onPress={submit} disabled={busy || !description} />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, padding: 24, backgroundColor: '#f5f7fa' },
  h1: { fontSize: 22, fontWeight: '700', color: '#1565c0' },
  sub: { color: '#555', marginVertical: 6 },
  input: { backgroundColor: '#fff', borderRadius: 8, padding: 12, marginVertical: 8 },
  area: { height: 120, textAlignVertical: 'top' },
});
