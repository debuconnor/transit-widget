import type { TurboModule } from 'react-native';
import { TurboModuleRegistry } from 'react-native';

/**
 * Follows a bus ride in the background (location foreground service on
 * Android, CLBackgroundActivitySession on iOS) and alerts with vibration,
 * plus speech when earphones or Bluetooth audio are connected. Must be
 * started while the app is on screen.
 */
export interface Spec extends TurboModule {
  /** TripPlan as JSON. Asks for location and notification permission first
   * and rejects if either is denied. */
  start(planJson: string): Promise<void>;
  stop(): Promise<void>;
  /** AlightStatus as JSON, or null when no ride has been started. */
  getStatus(): Promise<string | null>;
  /** One position fix as {"lat","lng","accuracy"} JSON, or null when location
   * permission is denied or no fix comes. Asks for permission first. */
  getLocation(): Promise<string | null>;
}

export default TurboModuleRegistry.getEnforcing<Spec>('AlightAlert');
