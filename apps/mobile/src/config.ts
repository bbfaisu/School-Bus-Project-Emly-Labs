import Constants from 'expo-constants';

const extra = (Constants.expoConfig?.extra ?? {}) as {
  apiUrl?: string;
  socketUrl?: string;
  mapboxToken?: string;
};

// ponytail: dynamically extract the host's IP from the Expo Go URI so it works on any network out of the box!
const hostUri = Constants.expoConfig?.hostUri || ''; // e.g. "192.168.1.15:8085"
const hostIp = hostUri.split(':')[0] || 'localhost';

export const API_URL = extra.apiUrl || `http://${hostIp}:3000/api`;
export const SOCKET_URL = extra.socketUrl || `http://${hostIp}:4000`;
export const MAPBOX_TOKEN = extra.mapboxToken || '';
