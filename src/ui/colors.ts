import { ColorValue, PlatformColor } from 'react-native';
import { IOS } from './platform';

/**
 * Semantic colors. iOS uses the system colors (dark mode included); Android
 * uses Material 3 roles from res/values*\/colors.xml, which follow the
 * wallpaper (dynamic color) on Android 12+ and dark mode.
 */
export interface Colors {
  /** Screen background behind grouped lists. */
  background: ColorValue;
  /** Grouped list section / card. */
  card: ColorValue;
  /** Bottom sheet background. */
  sheet: ColorValue;
  text: ColorValue;
  textSecondary: ColorValue;
  separator: ColorValue;
  accent: ColorValue;
  onAccent: ColorValue;
  /** Tonal button, selected chip. */
  tonal: ColorValue;
  onTonal: ColorValue;
  /** Floating action, leading avatar. */
  container: ColorValue;
  onContainer: ColorValue;
  /** Second leading avatar color (bikes). */
  container2: ColorValue;
  onContainer2: ColorValue;
  /** Unselected chip, segment track. */
  fill: ColorValue;
  danger: ColorValue;
  dangerContainer: ColorValue;
  onDangerContainer: ColorValue;
  warning: ColorValue;
  success: ColorValue;
}

const ios = (name: string) => PlatformColor(name);
const m3 = (name: string) => PlatformColor(`@color/ui_${name}`);

export const C: Colors = IOS
  ? {
      background: ios('systemGroupedBackground'),
      card: ios('secondarySystemGroupedBackground'),
      sheet: ios('systemGroupedBackground'),
      text: ios('label'),
      textSecondary: ios('secondaryLabel'),
      separator: ios('separator'),
      accent: ios('systemBlue'),
      onAccent: '#FFFFFF',
      tonal: ios('tertiarySystemFill'),
      onTonal: ios('systemBlue'),
      container: ios('systemBlue'),
      onContainer: '#FFFFFF',
      container2: ios('systemGreen'),
      onContainer2: '#FFFFFF',
      fill: ios('tertiarySystemFill'),
      danger: ios('systemRed'),
      dangerContainer: ios('tertiarySystemFill'),
      onDangerContainer: ios('systemRed'),
      warning: ios('systemOrange'),
      success: ios('systemGreen'),
    }
  : {
      background: m3('surface'),
      card: m3('surface_container'),
      sheet: m3('surface_container_low'),
      text: m3('on_surface'),
      textSecondary: m3('on_surface_variant'),
      separator: m3('outline_variant'),
      accent: m3('primary'),
      onAccent: m3('on_primary'),
      tonal: m3('secondary_container'),
      onTonal: m3('on_secondary_container'),
      container: m3('primary_container'),
      onContainer: m3('on_primary_container'),
      container2: m3('tertiary_container'),
      onContainer2: m3('on_tertiary_container'),
      fill: m3('surface_container_highest'),
      danger: m3('error'),
      dangerContainer: m3('error_container'),
      onDangerContainer: m3('on_error_container'),
      warning: m3('warning'),
      success: m3('primary'),
    };
