import { KEYS } from '../config';
import WidgetBridge from '../native/NativeWidgetBridge';
import { Favorite, WidgetConfig } from '../types';

export async function loadFavorites(): Promise<Favorite[]> {
  const json = await WidgetBridge.loadConfig();
  if (!json) {
    return [];
  }
  return (JSON.parse(json) as WidgetConfig).favorites;
}

// Keys are written alongside favorites because the widgets call the APIs
// themselves; they cannot run JS.
export async function saveFavorites(favorites: Favorite[]): Promise<void> {
  const config: WidgetConfig = {
    favorites,
    keys: { seoulBus: KEYS.seoulBus, seoulBike: KEYS.seoulBike },
  };
  await WidgetBridge.saveConfig(JSON.stringify(config));
}
