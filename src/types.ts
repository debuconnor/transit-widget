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

export interface BusArrival {
  route: string;
  /** Minutes until the next bus, or null when the API gives no ETA (e.g. "운행종료"). */
  minutes: number | null;
  /** Raw message from the API, shown when minutes is null. */
  message: string;
  nextMinutes: number | null;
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
}
