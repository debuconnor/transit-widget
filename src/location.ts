import AlightAlert from './native/NativeAlightAlert';

export interface Position {
  lat: number;
  lng: number;
  /** Metres. */
  accuracy: number;
}

/** Where the phone is now, or null without permission or a fix. */
export async function currentPosition(): Promise<Position | null> {
  try {
    const json = await AlightAlert.getLocation();
    return json ? (JSON.parse(json) as Position) : null;
  } catch {
    return null;
  }
}
