import { API_URL } from './config';

export interface AuthUser {
  sub: string;
  tenant_id: string;
  role: 'admin' | 'driver' | 'parent';
  name?: string;
}

export interface Vehicle {
  id: string;
  bus_number: string;
  school_id?: string;
}

export interface Trip {
  id: string;
  vehicle_id: string;
  status: string;
  shift: string;
  route_id?: string;
}

export interface Stop {
  id: string;
  name: string;
  order: number;
  lng: number;
  lat: number;
  radius_m: number;
  skipped: boolean;
}

export interface Eta {
  trip_id: string;
  stop_id: string;
  stop_name: string;
  eta_min: number;
  confidence_min: number;
  distance_m: number;
}

async function req(path: string, opts: RequestInit = {}) {
  const res = await fetch(`${API_URL}${path}`, {
    ...opts,
    headers: { 'content-type': 'application/json', ...(opts.headers || {}) },
  });
  if (!res.ok) throw new Error(`HTTP ${res.status} on ${path}`);
  return res.json();
}

export const api = {
  // Shared API
  login: (email: string, password: string, tenant_slug?: string) =>
    req('/auth/login', { method: 'POST', body: JSON.stringify({ email, password, tenant_slug }) }),

  // Driver API
  myVehicle: (token: string) =>
    req('/driver/vehicle', { headers: { authorization: `Bearer ${token}` } }),

  createTrip: (token: string, vehicle_id: string, shift: 'morning' | 'afternoon') =>
    req('/trips', {
      method: 'POST',
      headers: { authorization: `Bearer ${token}` },
      body: JSON.stringify({ vehicle_id, shift }),
    }),

  checklist: (token: string, tripId: string, items: Record<string, boolean>) =>
    req(`/trips/${tripId}/checklist`, {
      method: 'PATCH',
      headers: { authorization: `Bearer ${token}` },
      body: JSON.stringify({ items }),
    }),

  start: (token: string, tripId: string) =>
    req(`/trips/${tripId}/start`, { method: 'PATCH', headers: { authorization: `Bearer ${token}` } }),

  complete: (token: string, tripId: string) =>
    req(`/trips/${tripId}/complete`, { method: 'PATCH', headers: { authorization: `Bearer ${token}` } }),

  getTrip: (token: string, tripId: string) =>
    req(`/trips/${tripId}`, { headers: { authorization: `Bearer ${token}` } }),

  ping: (token: string, tripId: string, body: any) =>
    req(`/trips/${tripId}/ping`, {
      method: 'POST',
      headers: { authorization: `Bearer ${token}` },
      body: JSON.stringify(body),
    }),

  violations: (token: string, tripId: string) =>
    req(`/trips/${tripId}/violations`, { headers: { authorization: `Bearer ${token}` } }),

  // Parent API
  searchBus: (token: string, q: string) =>
    req(`/vehicles/search?q=${encodeURIComponent(q)}`, { headers: { authorization: `Bearer ${token}` } }),

  activeTrip: (token: string, vehicleId: string) =>
    req(`/vehicles/${vehicleId}/active-trip`, { headers: { authorization: `Bearer ${token}` } }),

  stops: (token: string, vehicleId: string) =>
    req(`/vehicles/${vehicleId}/stops`, { headers: { authorization: `Bearer ${token}` } }),

  eta: (token: string, tripId: string, stopId: string) =>
    req(`/trips/${tripId}/eta?stop_id=${stopId}`, { headers: { authorization: `Bearer ${token}` } }),

  markAbsent: (token: string, tripId: string, stopId: string) =>
    req(`/trips/${tripId}/stops/${stopId}/absent`, {
      method: 'POST',
      headers: { authorization: `Bearer ${token}` },
    }),

  addStop: (token: string, tripId: string, body: { name: string; lat: number; lng: number; radius_m?: number }) =>
    req(`/trips/${tripId}/stops`, {
      method: 'POST',
      headers: { authorization: `Bearer ${token}` },
      body: JSON.stringify(body),
    }),

  complain: (token: string, body: { vehicle_id?: string; category?: string; description: string; media_urls?: string[] }) =>
    req('/complaints', {
      method: 'POST',
      headers: { authorization: `Bearer ${token}` },
      body: JSON.stringify(body),
    }),
};
