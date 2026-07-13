import React, { useState } from 'react';
import { View, Text, TextInput, Button, StyleSheet, Alert, TouchableOpacity } from 'react-native';
import { api } from '../api';
import { useStore } from '../store';

export default function Login() {
  const [email, setEmail] = useState('driver@demo.com');
  const [password, setPassword] = useState('driver123');
  const [slug, setSlug] = useState('demo-kashmir');
  const [busy, setBusy] = useState(false);
  const setAuth = useStore((s) => s.setAuth);

  async function submit() {
    if (!email || !password || !slug) {
      Alert.alert('Error', 'Please fill in all fields');
      return;
    }
    setBusy(true);
    try {
      const res = await api.login(email, password, slug || undefined);
      if (res.error) throw new Error('Invalid credentials');
      setAuth(res.token, res.user);
    } catch (e: any) {
      Alert.alert('Login failed', e.message || 'Please check your inputs and network connection.');
    } finally {
      setBusy(false);
    }
  }

  function prefill(role: 'driver' | 'parent') {
    if (role === 'driver') {
      setEmail('driver@demo.com');
      setPassword('driver123');
    } else {
      setEmail('parent@demo.com');
      setPassword('parent123');
    }
    setSlug('demo-kashmir');
  }

  return (
    <View style={styles.wrap}>
      <View style={styles.card}>
        <Text style={styles.title}>SafeBus Mobile</Text>
        <Text style={styles.subtitle}>Enter your details below to log in</Text>

        <TextInput 
          style={styles.input} 
          placeholder="School slug" 
          value={slug} 
          onChangeText={setSlug} 
          autoCapitalize="none" 
        />
        <TextInput 
          style={styles.input} 
          placeholder="Email" 
          value={email} 
          onChangeText={setEmail} 
          autoCapitalize="none" 
          keyboardType="email-address"
        />
        <TextInput 
          style={styles.input} 
          placeholder="Password" 
          value={password} 
          onChangeText={setPassword} 
          secureTextEntry 
        />

        <TouchableOpacity 
          style={[styles.loginBtn, busy && styles.disabled]} 
          onPress={submit} 
          disabled={busy}
        >
          <Text style={styles.loginBtnText}>{busy ? 'Logging in...' : 'Login'}</Text>
        </TouchableOpacity>

        <View style={styles.divider}>
          <View style={styles.line} />
          <Text style={styles.dividerText}>DEMO LOGINS</Text>
          <View style={styles.line} />
        </View>

        <View style={styles.demoRow}>
          <TouchableOpacity style={styles.demoBtn} onPress={() => prefill('driver')}>
            <Text style={styles.demoBtnText}>Driver Account</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.demoBtn} onPress={() => prefill('parent')}>
            <Text style={styles.demoBtnText}>Parent Account</Text>
          </TouchableOpacity>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, justifyContent: 'center', padding: 24, backgroundColor: '#0f172a' },
  card: { backgroundColor: '#1e293b', borderRadius: 16, padding: 24, shadowColor: '#000', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.3, shadowRadius: 8, elevation: 5 },
  title: { fontSize: 28, color: '#fff', fontWeight: '700', textAlign: 'center', marginBottom: 4 },
  subtitle: { fontSize: 14, color: '#94a3b8', textAlign: 'center', marginBottom: 24 },
  input: { backgroundColor: '#0f172a', color: '#fff', borderRadius: 8, padding: 12, marginBottom: 12, borderWidth: 1, borderColor: '#334155' },
  loginBtn: { backgroundColor: '#10b981', padding: 14, borderRadius: 8, alignItems: 'center', marginTop: 8 },
  disabled: { opacity: 0.7 },
  loginBtnText: { color: '#fff', fontWeight: '600', fontSize: 16 },
  divider: { flexDirection: 'row', alignItems: 'center', marginVertical: 20 },
  line: { flex: 1, height: 1, backgroundColor: '#334155' },
  dividerText: { color: '#64748b', marginHorizontal: 10, fontSize: 12, fontWeight: '600' },
  demoRow: { flexDirection: 'row', justifyContent: 'space-between' },
  demoBtn: { flex: 0.48, backgroundColor: '#334155', padding: 10, borderRadius: 8, alignItems: 'center' },
  demoBtnText: { color: '#cbd5e1', fontSize: 12, fontWeight: '600' },
});
