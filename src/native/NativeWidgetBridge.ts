import type { TurboModule } from 'react-native';
import { TurboModuleRegistry } from 'react-native';

/**
 * Stores the widget config (JSON) where the home-screen widgets can read it:
 * an App Group UserDefaults suite on iOS, SharedPreferences on Android.
 * Saving also asks the OS to refresh the widgets.
 */
export interface Spec extends TurboModule {
  saveConfig(json: string): Promise<void>;
  loadConfig(): Promise<string | null>;
}

export default TurboModuleRegistry.getEnforcing<Spec>('WidgetBridge');
