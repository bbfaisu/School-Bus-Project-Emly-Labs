export type Role = 'admin' | 'driver' | 'parent';
export type TripStatus = 'idle' | 'checklist' | 'in_progress' | 'completed';
export type Shift = 'morning' | 'afternoon';
export type ViolationType = 'overspeed' | 'sudden_stop' | 'rough_ride' | 'overtake' | 'deviation' | 'low_battery' | 'traffic_jam';
export type Severity = 'info' | 'warning' | 'critical';
export interface Tenant {
    id: string;
    name: string;
    slug: string;
    branding: {
        primary_color?: string;
        logo_url?: string;
    };
    settings: TenantSettings;
}
export interface TenantSettings {
    max_speed_kmh: number;
    stop_radius_m: number;
    deviation_m: number;
    trip_window_min?: number;
}
export interface User {
    id: string;
    tenant_id: string;
    role: Role;
    email?: string;
    phone?: string;
    name?: string;
    fcm_token?: string;
}
export interface Vehicle {
    id: string;
    tenant_id: string;
    school_id?: string;
    bus_number: string;
    rc_expiry?: string;
    insurance_expiry?: string;
}
export interface RouteSummary {
    id: string;
    name: string;
    is_default: boolean;
    coordinates: [number, number][];
}
export interface Stop {
    id: string;
    route_id: string;
    name: string;
    order: number;
    lng: number;
    lat: number;
    radius_m: number;
    skipped: boolean;
}
export interface Trip {
    id: string;
    tenant_id: string;
    vehicle_id: string;
    driver_id?: string;
    route_id?: string;
    shift: Shift;
    status: TripStatus;
    checklist?: Record<string, boolean>;
    started_at?: string;
    completed_at?: string;
}
export interface GpsPing {
    trip_id: string;
    vehicle_id: string;
    lng: number;
    lat: number;
    speed_kmh?: number;
    heading?: number;
    battery_pct?: number;
    accel_x?: number;
    accel_y?: number;
    accel_z?: number;
    gyro_x?: number;
    gyro_y?: number;
    gyro_z?: number;
    ts?: string;
}
export interface Violation {
    id?: string;
    trip_id: string;
    vehicle_id: string;
    type: ViolationType;
    severity: Severity;
    lng?: number;
    lat?: number;
    detail?: Record<string, unknown>;
    ts?: string;
}
export interface Absence {
    id: string;
    trip_id: string;
    stop_id: string;
}
export interface RideReport {
    trip: Trip;
    vehicle: Vehicle;
    scores: {
        smoothness: number;
        driver_weekly?: number;
    };
    violations: Violation[];
    summary: {
        overspeed_count: number;
        sudden_stop_count: number;
        rough_ride_count: number;
        overtake_count: number;
        deviation_pct: number;
        traffic_jam_count: number;
    };
    duration_min: number | null;
}
export interface BusMovePayload {
    trip_id: string;
    vehicle_id: string;
    bus_number: string;
    lng: number;
    lat: number;
    speed_kmh: number;
    heading: number;
    battery_pct: number;
    ts: string;
}
export interface AlertPayload {
    trip_id: string;
    vehicle_id: string;
    type: ViolationType | 'trip_started' | 'arriving' | 'absent' | 'route_change';
    message: string;
    severity: Severity;
    ts: string;
}
export interface EtaPayload {
    trip_id: string;
    stop_id: string;
    stop_name: string;
    eta_min: number;
    confidence_min: number;
    distance_m: number;
}
