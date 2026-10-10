export type FavoriteKind = 'bus' | 'bike';

/**
 * A place the user pinned. `id` is the bus stop ARS number (e.g. "02123")
 * or the Ddareungi station id (e.g. "ST-4").
 */
export interface Favorite {
  kind: FavoriteKind;
  id: string;
  name: string;
  /** Bus only: route numbers the user checked to show in widgets. */
  routes?: string[];
}

export interface BusStop {
  arsId: string;
  name: string;
}

/** A bus stop found around the user's position. */
export interface NearbyStop extends BusStop {
  /** Metres from the user. */
  dist: number;
}

/** A bus route found by its number. */
export interface BusRoute {
  busRouteId: string;
  name: string;
  /** "간선", "지선", ... or "" when unknown. */
  type: string;
  start: string;
  end: string;
}

export interface BusArrival {
  route: string;
  /** Minutes until the next bus, or null when the API gives no ETA (e.g. "운행종료"). */
  minutes: number | null;
  /** Raw message from the API, shown when minutes is null. */
  message: string;
  nextMinutes: number | null;
  /** Route id for the route APIs (e.g. "100100224"). */
  busRouteId: string;
  /** This stop's position in the route (1-based). */
  staOrd: number;
  /** Vehicle id of the first arriving bus, "0" when none. */
  vehId: string;
  /** Next stop on this route, which tells the direction (e.g. "신논현역6번출구"). */
  nextStop: string;
  /** Position of the stop itself. */
  stopLat: number;
  stopLng: number;
}

/** One stop of a bus route, in route order. */
export interface RouteStop {
  seq: number;
  arsId: string;
  name: string;
  lat: number;
  lng: number;
}

/** What the alight alert needs to follow one ride. */
export interface TripPlan {
  routeName: string;
  busRouteId: string;
  vehId: string;
  /** From the boarding stop to the stop to get off at, inclusive. */
  stops: RouteStop[];
  /** Alert when this many stops are left (1-3). */
  alertBefore: number;
  /** Also alert once more one stop before. */
  alsoOneBefore: boolean;
  vibrate: boolean;
  /** Speak the alert when earphones or Bluetooth audio are connected. */
  voice: boolean;
}

/** How the user last set up an alert; the next one starts from these. */
export type AlertPrefs = Pick<
  TripPlan,
  'alertBefore' | 'alsoOneBefore' | 'vibrate' | 'voice'
>;

/** A ride started before, offered again from the bus number screen. */
export interface RecentRide {
  routeName: string;
  busRouteId: string;
  /** RouteDirection name, e.g. "서울역". */
  direction: string;
  from: string;
  to: string;
  /** arsId of the stop got off at, to pick it again. */
  toArsId: string;
  /** ISO date. */
  at: string;
}

export interface BikeStation {
  stationId: string;
  name: string;
  bikes: number;
}

/** Shape persisted to native shared storage so widgets can read it. */
export interface WidgetConfig {
  favorites: Favorite[];
  keys: { seoulBus: string; seoulBike: string };
  /** App only; widgets ignore these. */
  recent?: RecentRide[];
  prefs?: AlertPrefs;
}

/** Where a ride being followed in the background is at. */
export interface AlightStatus {
  plan: TripPlan;
  /** Index into plan.stops of the last stop reached or passed. */
  passed: number;
  /** Set once the ride is over. */
  ended?: 'arrived' | 'stopped' | 'timeout';
}
