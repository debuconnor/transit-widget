import { KEYS } from '../config';
import WidgetBridge from '../native/NativeWidgetBridge';
import { AlertPrefs, Favorite, RecentRide, WidgetConfig } from '../types';

/** How many past rides the bus number screen offers. */
const MAX_RECENT = 5;

// The app's own fields live in the same JSON as the widgets' config, so every
// save writes them back too.
let current: Omit<WidgetConfig, 'keys'> = { favorites: [] };

export async function loadConfig(): Promise<Omit<WidgetConfig, 'keys'>> {
  const json = await WidgetBridge.loadConfig();
  if (json) {
    const { favorites, recent, prefs } = JSON.parse(json) as WidgetConfig;
    current = { favorites, recent, prefs };
  }
  return current;
}

// Keys are written alongside favorites because the widgets call the APIs
// themselves; they cannot run JS.
async function save(next: Omit<WidgetConfig, 'keys'>): Promise<void> {
  current = next;
  const config: WidgetConfig = {
    ...next,
    keys: { seoulBus: KEYS.seoulBus, seoulBike: KEYS.seoulBike },
  };
  await WidgetBridge.saveConfig(JSON.stringify(config));
}

export function saveFavorites(favorites: Favorite[]): Promise<void> {
  return save({ ...current, favorites });
}

/**
 * Remembers a started ride and the alert settings it used. Returns the new
 * recent rides, newest first.
 */
export async function saveRide(
  ride: RecentRide,
  prefs: AlertPrefs,
): Promise<RecentRide[]> {
  const others = (current.recent ?? []).filter(
    r => !(r.busRouteId === ride.busRouteId && r.toArsId === ride.toArsId),
  );
  const recent = [ride, ...others].slice(0, MAX_RECENT);
  await save({ ...current, prefs, recent });
  return recent;
}
