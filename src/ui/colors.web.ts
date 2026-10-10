// Browser preview: light-mode values of the colors the apps get from the
// system (iOS) or from Material 3 dynamic color (Android, blue wallpaper).
import type { Colors } from './colors';
import { IOS } from './platform';

export type { Colors };

export const C: Colors = IOS
  ? {
      background: '#F2F2F7',
      card: '#FFFFFF',
      sheet: '#F2F2F7',
      text: '#000000',
      textSecondary: 'rgba(60,60,67,0.6)',
      separator: 'rgba(60,60,67,0.29)',
      accent: '#0088FF',
      onAccent: '#FFFFFF',
      tonal: 'rgba(118,118,128,0.12)',
      onTonal: '#0088FF',
      container: '#0088FF',
      onContainer: '#FFFFFF',
      container2: '#34C759',
      onContainer2: '#FFFFFF',
      fill: 'rgba(118,118,128,0.12)',
      danger: '#FF383C',
      dangerContainer: 'rgba(118,118,128,0.12)',
      onDangerContainer: '#FF383C',
      warning: '#FF8D28',
      success: '#34C759',
    }
  : {
      background: '#F7F9FF',
      card: '#EBEEF3',
      sheet: '#F1F4F9',
      text: '#181C20',
      textSecondary: '#41474D',
      separator: '#C1C7CE',
      accent: '#2B638B',
      onAccent: '#FFFFFF',
      tonal: '#D3E4F5',
      onTonal: '#0C1D29',
      container: '#CCE5FF',
      onContainer: '#001E31',
      container2: '#E9DDFF',
      onContainer2: '#22184B',
      fill: '#DFE3E8',
      danger: '#BA1A1A',
      dangerContainer: '#FFDAD6',
      onDangerContainer: '#410002',
      warning: '#8B5000',
      success: '#2B638B',
    };
