-- SafeBus Global — PostGIS schema bootstrap
-- Run automatically by docker-compose on first start.

CREATE EXTENSION IF NOT EXISTS postgis;
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- Tenant (school operator org). Every table is scoped by tenant_id.
CREATE TABLE IF NOT EXISTS tenants (
  id            UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  name          TEXT NOT NULL,
  slug          TEXT UNIQUE NOT NULL,
  branding      JSONB NOT NULL DEFAULT '{}'::jsonb,  -- { primary_color, logo_url }
  settings      JSONB NOT NULL DEFAULT '{}'::jsonb,  -- { max_speed_kmh, stop_radius_m, deviation_m, trip_window }
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Schools belong to a tenant (a tenant may operate several schools).
CREATE TABLE IF NOT EXISTS schools (
  id            UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  tenant_id     UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  name          TEXT NOT NULL,
  address       TEXT,
  branding      JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_schools_tenant ON schools(tenant_id);

-- Users: admin | driver | parent. Password is a placeholder for the demo (hash in prod).
CREATE TABLE IF NOT EXISTS users (
  id            UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  tenant_id     UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  role          TEXT NOT NULL CHECK (role IN ('admin','driver','parent')),
  email         TEXT,
  phone         TEXT,
  name          TEXT,
  password_hash TEXT,
  fcm_token     TEXT,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, email)
);
CREATE INDEX IF NOT EXISTS idx_users_tenant_role ON users(tenant_id, role);

-- Vehicles (buses). No student PII anywhere.
CREATE TABLE IF NOT EXISTS vehicles (
  id            UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  tenant_id     UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  school_id     UUID REFERENCES schools(id) ON DELETE SET NULL,
  bus_number    TEXT NOT NULL,
  rc_expiry     DATE,
  insurance_expiry DATE,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, bus_number)
);

-- Driver -> vehicle assignment (an admin creates the driver and assigns a bus).
CREATE TABLE IF NOT EXISTS assignments (
  id            UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  tenant_id     UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  driver_id     UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  vehicle_id    UUID NOT NULL REFERENCES vehicles(id) ON DELETE CASCADE,
  active        BOOLEAN NOT NULL DEFAULT true,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);
-- ponytail: one active assignment per vehicle (partial unique index).
CREATE UNIQUE INDEX IF NOT EXISTS uniq_active_vehicle ON assignments (vehicle_id) WHERE active = true;

-- Routes: GeoJSON LineString. is_default=true is the predetermined path
-- (auto-promoted from the first ride, or set manually by admin).
CREATE TABLE IF NOT EXISTS routes (
  id            UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  tenant_id     UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  vehicle_id    UUID REFERENCES vehicles(id) ON DELETE CASCADE,
  school_id     UUID REFERENCES schools(id) ON DELETE CASCADE,
  name          TEXT NOT NULL,
  is_default    BOOLEAN NOT NULL DEFAULT false,
  geom          GEOMETRY(LineString, 4326) NOT NULL,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_routes_geom ON routes USING GIST (geom);

-- Stops: ordered points on a route. `skipped` is toggled by parent absence.
CREATE TABLE IF NOT EXISTS stops (
  id            UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  tenant_id     UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  route_id      UUID NOT NULL REFERENCES routes(id) ON DELETE CASCADE,
  name          TEXT NOT NULL,
  "order"       INTEGER NOT NULL,
  location      GEOGRAPHY(Point, 4326) NOT NULL,
  radius_m      INTEGER NOT NULL DEFAULT 50,
  skipped       BOOLEAN NOT NULL DEFAULT false,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_stops_location ON stops USING GIST (location);
CREATE INDEX IF NOT EXISTS idx_stops_route ON stops(route_id, "order");

-- Trips: state machine idle -> checklist -> in_progress -> completed.
CREATE TABLE IF NOT EXISTS trips (
  id            UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  tenant_id     UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  vehicle_id    UUID NOT NULL REFERENCES vehicles(id) ON DELETE CASCADE,
  driver_id     UUID REFERENCES users(id) ON DELETE SET NULL,
  route_id      UUID REFERENCES routes(id) ON DELETE SET NULL,
  shift         TEXT NOT NULL CHECK (shift IN ('morning','afternoon')),
  status        TEXT NOT NULL DEFAULT 'idle'
                CHECK (status IN ('idle','checklist','in_progress','completed')),
  checklist     JSONB,
  started_at    TIMESTAMPTZ,
  completed_at  TIMESTAMPTZ,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_trips_tenant_status ON trips(tenant_id, status);
CREATE INDEX IF NOT EXISTS idx_trips_vehicle ON trips(vehicle_id, created_at DESC);

-- GPS pings (the breadcrumb). Purged after 90 days per DPDP; violations persist.
CREATE TABLE IF NOT EXISTS gps_pings (
  id            BIGSERIAL PRIMARY KEY,
  tenant_id     UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  trip_id       UUID NOT NULL REFERENCES trips(id) ON DELETE CASCADE,
  vehicle_id    UUID NOT NULL REFERENCES vehicles(id) ON DELETE CASCADE,
  location      GEOGRAPHY(Point, 4326) NOT NULL,
  speed_kmh     NUMERIC(6,2),
  heading       NUMERIC(5,2),
  battery_pct   INTEGER,
  -- sensor fusion samples for overtake / hard-maneuver detection
  accel_x       NUMERIC(6,3),
  accel_y       NUMERIC(6,3),
  accel_z       NUMERIC(6,3),
  gyro_x        NUMERIC(6,3),
  gyro_y        NUMERIC(6,3),
  gyro_z        NUMERIC(6,3),
  ts            TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_pings_trip ON gps_pings(trip_id, ts);
CREATE INDEX IF NOT EXISTS idx_pings_location ON gps_pings USING GIST (location);
CREATE INDEX IF NOT EXISTS idx_pings_ts ON gps_pings(ts);

-- Violations / safety events surfaced in ride reports.
CREATE TABLE IF NOT EXISTS violations (
  id            UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  tenant_id     UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  trip_id       UUID NOT NULL REFERENCES trips(id) ON DELETE CASCADE,
  vehicle_id    UUID NOT NULL REFERENCES vehicles(id) ON DELETE CASCADE,
  type          TEXT NOT NULL
                CHECK (type IN ('overspeed','sudden_stop','rough_ride','overtake','deviation','low_battery','traffic_jam')),
  severity      TEXT NOT NULL DEFAULT 'info' CHECK (severity IN ('info','warning','critical')),
  location      GEOGRAPHY(Point, 4326),
  detail        JSONB NOT NULL DEFAULT '{}'::jsonb,
  ts            TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_violations_trip ON violations(trip_id, ts);
CREATE INDEX IF NOT EXISTS idx_violations_type ON violations(type, ts);

-- Stop-level absences (NO student reference — privacy by design).
CREATE TABLE IF NOT EXISTS absences (
  id            UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  tenant_id     UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  trip_id       UUID NOT NULL REFERENCES trips(id) ON DELETE CASCADE,
  stop_id       UUID NOT NULL REFERENCES stops(id) ON DELETE CASCADE,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (trip_id, stop_id)
);

-- Complaints (photo/video evidence).
CREATE TABLE IF NOT EXISTS complaints (
  id            UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  tenant_id     UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  reporter_id   UUID REFERENCES users(id) ON DELETE SET NULL,
  vehicle_id    UUID REFERENCES vehicles(id) ON DELETE SET NULL,
  category      TEXT,
  description   TEXT,
  media_urls    TEXT[],
  status        TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open','reviewing','resolved')),
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Handy helper: distance in meters between two lat/lng points.
CREATE OR REPLACE FUNCTION geo_dist_m(a_lng DOUBLE PRECISION, a_lat DOUBLE PRECISION,
                                      b_lng DOUBLE PRECISION, b_lat DOUBLE PRECISION)
RETURNS DOUBLE PRECISION AS $$
BEGIN
  RETURN ST_Distance(ST_MakePoint(a_lng, a_lat)::geography, ST_MakePoint(b_lng, b_lat)::geography);
END;
$$ LANGUAGE plpgsql IMMUTABLE;
