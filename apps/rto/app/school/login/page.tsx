'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';

export default function SchoolLogin() {
  const router = useRouter();
  const [slug, setSlug] = useState('demo-kashmir');
  const [email, setEmail] = useState('admin@demo.com');
  const [password, setPassword] = useState('admin123');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3000/api';

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      const res = await fetch(`${API_URL}/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password, tenant_slug: slug }),
      });

      const data = await res.json();
      if (!res.ok || data.error) {
        throw new Error(data.message || 'Invalid credentials');
      }

      if (data.user?.role !== 'admin') {
        throw new Error('Only School Administrators can access this portal');
      }

      // Store credentials locally
      localStorage.setItem('safebus_admin_token', data.token);
      localStorage.setItem('safebus_admin_user', JSON.stringify(data.user));

      // Redirect to school dashboard
      router.push('/school/dashboard');
    } catch (err: any) {
      setError(err.message || 'Network request failed');
    } finally {
      setLoading(false);
    }
  }

  function prefillDemo() {
    setSlug('demo-kashmir');
    setEmail('admin@demo.com');
    setPassword('admin123');
  }

  return (
    <div style={styles.container}>
      <form onSubmit={handleLogin} style={styles.card}>
        <h1 style={styles.title}>SafeBus Console</h1>
        <p style={styles.subtitle}>School Administrator Portal</p>

        {!!error && <div style={styles.error}>{error}</div>}

        <div style={styles.group}>
          <label style={styles.label}>School Slug</label>
          <input
            type="text"
            value={slug}
            onChange={(e) => setSlug(e.target.value)}
            placeholder="e.g. demo-kashmir"
            style={styles.input}
            required
          />
        </div>

        <div style={styles.group}>
          <label style={styles.label}>Email Address</label>
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="admin@school.com"
            style={styles.input}
            required
          />
        </div>

        <div style={styles.group}>
          <label style={styles.label}>Password</label>
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="••••••••"
            style={styles.input}
            required
          />
        </div>

        <button type="submit" disabled={loading} style={styles.button}>
          {loading ? 'Authenticating...' : 'Sign In'}
        </button>

        <div style={styles.divider}>
          <span style={styles.line}></span>
          <span style={styles.dividerText}>OR</span>
          <span style={styles.line}></span>
        </div>

        <button type="button" onClick={prefillDemo} style={styles.demoButton}>
          Fill Demo School Credentials
        </button>
      </form>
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
    padding: '16px',
  },
  card: {
    background: '#1e293b',
    padding: '32px',
    borderRadius: '12px',
    width: '100%',
    maxWidth: '400px',
    boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1), 0 2px 4px -2px rgb(0 0 0 / 0.1)',
    border: '1px solid #334155',
  },
  title: {
    fontSize: '24px',
    fontWeight: 'bold',
    textAlign: 'center' as const,
    color: '#f8fafc',
    margin: '0 0 4px 0',
  },
  subtitle: {
    fontSize: '14px',
    color: '#94a3b8',
    textAlign: 'center' as const,
    margin: '0 0 24px 0',
  },
  error: {
    background: '#7f1d1d',
    color: '#fca5a5',
    padding: '12px',
    borderRadius: '6px',
    fontSize: '14px',
    marginBottom: '16px',
    border: '1px solid #991b1b',
  },
  group: {
    marginBottom: '16px',
  },
  label: {
    display: 'block',
    fontSize: '12px',
    fontWeight: 'bold' as const,
    color: '#cbd5e1',
    marginBottom: '6px',
    textTransform: 'uppercase' as const,
  },
  input: {
    width: '100%',
    padding: '10px 12px',
    background: '#0f172a',
    border: '1px solid #334155',
    borderRadius: '6px',
    color: '#f8fafc',
    fontSize: '14px',
    outline: 'none',
  },
  button: {
    width: '100%',
    padding: '12px',
    background: '#10b981',
    color: '#fff',
    border: 'none',
    borderRadius: '6px',
    fontWeight: 'bold' as const,
    cursor: 'pointer',
    marginTop: '8px',
    fontSize: '14px',
  },
  divider: {
    display: 'flex',
    alignItems: 'center',
    margin: '20px 0',
  },
  line: {
    flex: 1,
    height: '1px',
    background: '#334155',
  },
  dividerText: {
    color: '#64748b',
    fontSize: '12px',
    padding: '0 10px',
  },
  demoButton: {
    width: '100%',
    padding: '10px',
    background: '#334155',
    color: '#cbd5e1',
    border: 'none',
    borderRadius: '6px',
    fontWeight: '600' as const,
    cursor: 'pointer',
    fontSize: '13px',
  },
};
