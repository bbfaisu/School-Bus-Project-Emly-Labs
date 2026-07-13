import { create } from 'zustand';
import { AuthUser, Trip, Vehicle } from './api';

interface AppState {
  token?: string;
  user?: AuthUser;
  // Driver properties
  vehicle?: Vehicle;
  trip?: Trip;
  queueCount: number;
  alerts: { id: string; message: string; severity: string; ts: string }[];
  stops: any[];
  // Parent properties
  vehicleId?: string;
  busNumber?: string;
  tripId?: string;
  stopId?: string;
  stopName?: string;

  setAuth: (token: string, user: AuthUser) => void;
  // Driver setters
  setVehicle: (v: Vehicle) => void;
  setTrip: (t: Trip) => void;
  setStops: (s: any[]) => void;
  setQueueCount: (n: number) => void;
  pushAlert: (a: { message: string; severity: string; ts: string }) => void;
  // Parent setters
  setBus: (vehicleId: string, busNumber: string) => void;
  setParentTrip: (tripId?: string) => void;
  setStop: (stopId: string, stopName: string) => void;

  logout: () => void;
}

export const useStore = create<AppState>((set) => ({
  queueCount: 0,
  alerts: [],
  stops: [],
  setAuth: (token, user) => set({ token, user }),
  // Driver setters
  setVehicle: (vehicle) => set({ vehicle }),
  setTrip: (trip) => set({ trip }),
  setStops: (stops) => set({ stops }),
  setQueueCount: (queueCount) => set({ queueCount }),
  pushAlert: (a) =>
    set((s) => ({ alerts: [{ id: `${Date.now()}`, ...a }, ...s.alerts].slice(0, 50) })),
  // Parent setters
  setBus: (vehicleId, busNumber) => set({ vehicleId, busNumber }),
  setParentTrip: (tripId) => set({ tripId }),
  setStop: (stopId, stopName) => set({ stopId, stopName }),
  logout: () =>
    set({
      token: undefined,
      user: undefined,
      vehicle: undefined,
      trip: undefined,
      vehicleId: undefined,
      tripId: undefined,
      stopId: undefined,
      stopName: undefined,
      busNumber: undefined,
      stops: [],
      alerts: [],
      queueCount: 0,
    }),
}));
