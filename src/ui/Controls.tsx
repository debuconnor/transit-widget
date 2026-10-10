import { LiquidGlassView } from '@callstack/liquid-glass';
import React, { useState } from 'react';
import {
  ColorValue,
  Modal,
  Pressable,
  StyleProp,
  StyleSheet,
  Text,
  TextInput,
  TextInputProps,
  View,
  ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { C } from './colors';
import Icon, { IconName } from './Icon';
import { IOS, IOS_GLASS } from './platform';

/**
 * The screen's main action: a tinted Liquid Glass capsule on iOS 26 (a plain
 * blue capsule before that), a Material 3 filled button on Android.
 */
export function PrimaryButton({
  label,
  icon,
  onPress,
  disabled,
  style,
}: {
  label: string;
  icon?: IconName;
  onPress: () => void;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const content = (
    <View style={styles.primaryContent}>
      {icon && <Icon name={icon} size={22} color={C.onAccent} />}
      <Text style={styles.primaryLabel}>{label}</Text>
    </View>
  );
  if (IOS_GLASS) {
    return (
      // The touchable sits inside the glass so the native glass view never
      // takes the touch.
      <LiquidGlassView
        interactive
        tintColor={C.accent}
        style={[
          styles.primary,
          styles.glassPrimary,
          disabled && styles.disabled,
          style,
        ]}
      >
        <Pressable
          onPress={onPress}
          disabled={disabled}
          style={styles.glassTouch}
        >
          {content}
        </Pressable>
      </LiquidGlassView>
    );
  }
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      android_ripple={{ color: C.onAccent, foreground: true }}
      style={({ pressed }) => [
        styles.primary,
        IOS && pressed && styles.pressed,
        disabled && styles.disabled,
        style,
      ]}
    >
      {content}
    </Pressable>
  );
}

/**
 * Floating action at the bottom of a screen: a centered glass capsule on iOS,
 * an extended FAB at the bottom right on Android.
 */
export function FloatingAction({
  label,
  shortLabel,
  icon,
  onPress,
}: {
  label: string;
  /** Android FAB text, shorter since it sits in a corner. */
  shortLabel?: string;
  icon: IconName;
  onPress: () => void;
}) {
  const insets = useSafeAreaInsets();
  if (IOS) {
    return (
      <View
        pointerEvents="box-none"
        style={[styles.floatIos, { bottom: insets.bottom + 8 }]}
      >
        <PrimaryButton label={label} icon={icon} onPress={onPress} />
      </View>
    );
  }
  return (
    <Pressable
      onPress={onPress}
      android_ripple={{ color: C.onContainer, foreground: true }}
      style={[styles.fab, { bottom: insets.bottom + 16 }]}
    >
      <Icon name={icon} color={C.onContainer} />
      <Text style={styles.fabLabel}>{shortLabel ?? label}</Text>
    </Pressable>
  );
}

/** Round icon button with a tonal fill, e.g. the bell next to a route. */
export function TonalIconButton({
  icon,
  label,
  onPress,
}: {
  icon: IconName;
  /** Read out by screen readers. */
  label: string;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      hitSlop={6}
      accessibilityRole="button"
      accessibilityLabel={label}
      android_ripple={{ color: C.onTonal, borderless: true, radius: 20 }}
      style={({ pressed }) => [styles.tonal, IOS && pressed && styles.pressed]}
    >
      <Icon name={icon} size={IOS ? 19 : 22} color={C.onTonal} />
    </Pressable>
  );
}

/**
 * Close button of a sheet: a glass circle on iOS 26, a plain icon button
 * elsewhere.
 */
export function CloseButton({ onPress }: { onPress: () => void }) {
  const icon = <Icon name="close" size={22} color={C.text} />;
  if (IOS_GLASS) {
    return (
      <LiquidGlassView interactive style={styles.glassCircle}>
        <Pressable
          onPress={onPress}
          accessibilityLabel="닫기"
          hitSlop={6}
          style={styles.glassTouch}
        >
          {icon}
        </Pressable>
      </LiquidGlassView>
    );
  }
  return (
    <Pressable
      onPress={onPress}
      accessibilityLabel="닫기"
      hitSlop={6}
      android_ripple={{ color: C.separator, borderless: true, radius: 22 }}
      style={[styles.glassCircle, IOS && { backgroundColor: C.fill }]}
    >
      {icon}
    </Pressable>
  );
}

/** Text-only button in the accent color, with an optional leading icon. */
export function TextButton({
  label,
  icon,
  onPress,
}: {
  label: string;
  icon?: IconName;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      hitSlop={8}
      style={({ pressed }) => [styles.textButton, pressed && styles.dim]}
    >
      {icon && <Icon name={icon} size={18} color={C.accent} />}
      <Text style={styles.textButtonLabel}>{label}</Text>
    </Pressable>
  );
}

/**
 * Selectable chip: a capsule on iOS, a Material 3 filter chip with a check
 * when selected on Android.
 */
export function Chip({
  label,
  selected,
  onPress,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      style={[styles.chip, selected && styles.chipOn]}
    >
      {!IOS && selected && <Icon name="check" size={18} color={C.onTonal} />}
      <Text
        numberOfLines={1}
        style={[styles.chipLabel, selected && styles.chipLabelOn]}
      >
        {label}
      </Text>
    </Pressable>
  );
}

/**
 * One-of-n picker: the iOS 26 capsule segmented control, Material 3
 * segmented buttons on Android.
 */
export function Segmented({
  values,
  selected,
  onChange,
}: {
  values: string[];
  selected: number;
  onChange: (index: number) => void;
}) {
  return (
    <View style={styles.segment}>
      {values.map((v, i) => {
        const on = i === selected;
        return (
          <Pressable
            key={v}
            onPress={() => onChange(i)}
            accessibilityRole="button"
            accessibilityState={{ selected: on }}
            style={[
              styles.segItem,
              !IOS && i > 0 && styles.segDivider,
              on && styles.segOn,
            ]}
          >
            {!IOS && on && <Icon name="check" size={18} color={C.onTonal} />}
            <Text style={[styles.segLabel, on && styles.segLabelOn]}>{v}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/**
 * Check mark toggle: a filled circle like Reminders on iOS, a Material 3
 * checkbox on Android.
 */
export function Check({ checked }: { checked: boolean }) {
  return (
    <View style={[styles.check, checked && styles.checkOn]}>
      {checked && <Icon name="check" size={IOS ? 16 : 16} color={C.onAccent} />}
    </View>
  );
}

/** Small outlined label, e.g. "하차" next to a stop. */
export function Tag({ text, color }: { text: string; color: ColorValue }) {
  return (
    <Text style={[styles.tag, { color, borderColor: color }]}>{text}</Text>
  );
}

/**
 * Material 3 search bar, for Android. iOS uses the navigation bar's native
 * search field instead.
 */
export function SearchBar(props: TextInputProps) {
  return (
    <View style={styles.search}>
      <Icon name="search" color={C.textSecondary} />
      <TextInput
        placeholderTextColor={C.textSecondary}
        returnKeyType="search"
        style={styles.searchInput}
        {...props}
      />
    </View>
  );
}

/**
 * Icon button that opens a small Material 3 menu below it. On iOS the
 * navigation bar shows a native menu instead.
 */
export function MenuButton({
  icon,
  label,
  items,
}: {
  icon: IconName;
  label: string;
  items: { label: string; icon?: IconName; onPress: () => void }[];
}) {
  const [open, setOpen] = useState(false);
  const insets = useSafeAreaInsets();
  return (
    <>
      <Pressable
        onPress={() => setOpen(true)}
        accessibilityLabel={label}
        hitSlop={6}
        android_ripple={{ color: C.separator, borderless: true, radius: 22 }}
        style={styles.menuButton}
      >
        <Icon name={icon} color={C.text} />
      </Pressable>
      <Modal
        transparent
        visible={open}
        animationType="fade"
        onRequestClose={() => setOpen(false)}
      >
        <Pressable style={styles.menuShade} onPress={() => setOpen(false)}>
          <View style={[styles.menu, { top: insets.top + 52 }]}>
            {items.map(item => (
              <Pressable
                key={item.label}
                android_ripple={{ color: C.separator }}
                style={styles.menuItem}
                onPress={() => {
                  setOpen(false);
                  item.onPress();
                }}
              >
                {item.icon && <Icon name={item.icon} color={C.textSecondary} />}
                <Text style={styles.menuLabel}>{item.label}</Text>
              </Pressable>
            ))}
          </View>
        </Pressable>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  primary: {
    height: IOS ? 52 : 56,
    borderRadius: IOS ? 26 : 28,
    paddingHorizontal: 24,
    backgroundColor: C.accent,
    justifyContent: 'center',
  },
  glassPrimary: { backgroundColor: 'transparent', paddingHorizontal: 0 },
  glassTouch: {
    flex: 1,
    alignSelf: 'stretch',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 24,
  },
  primaryContent: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  primaryLabel: {
    color: C.onAccent,
    fontSize: IOS ? 17 : 16,
    fontWeight: IOS ? '600' : '500',
  },
  pressed: { opacity: 0.7 },
  disabled: { opacity: 0.45 },
  dim: { opacity: 0.5 },
  floatIos: { position: 'absolute', left: 0, right: 0, alignItems: 'center' },
  fab: {
    position: 'absolute',
    right: 16,
    height: 56,
    borderRadius: 16,
    paddingLeft: 16,
    paddingRight: 20,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: C.container,
    elevation: 3,
    overflow: 'hidden',
  },
  fabLabel: { color: C.onContainer, fontSize: 16, fontWeight: '500' },
  tonal: {
    width: IOS ? 34 : 40,
    height: IOS ? 34 : 40,
    borderRadius: 20,
    backgroundColor: C.tonal,
    alignItems: 'center',
    justifyContent: 'center',
  },
  glassCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  textButton: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  textButtonLabel: {
    color: C.accent,
    fontSize: IOS ? 15 : 14,
    fontWeight: IOS ? '400' : '500',
  },
  chip: IOS
    ? {
        height: 34,
        borderRadius: 17,
        paddingHorizontal: 14,
        justifyContent: 'center',
        backgroundColor: C.fill,
      }
    : {
        height: 32,
        borderRadius: 8,
        paddingHorizontal: 12,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        borderWidth: 1,
        borderColor: C.separator,
      },
  chipOn: IOS
    ? { backgroundColor: C.accent }
    : { backgroundColor: C.tonal, borderColor: C.tonal, paddingLeft: 8 },
  chipLabel: {
    fontSize: IOS ? 15 : 14,
    fontWeight: '500',
    color: IOS ? C.text : C.textSecondary,
  },
  chipLabelOn: { color: IOS ? C.onAccent : C.onTonal },
  segment: IOS
    ? {
        flexDirection: 'row',
        backgroundColor: C.fill,
        borderRadius: 20,
        padding: 3,
      }
    : {
        flexDirection: 'row',
        borderWidth: 1,
        borderColor: C.textSecondary,
        borderRadius: 20,
        overflow: 'hidden',
      },
  segItem: {
    flex: 1,
    height: IOS ? 34 : 40,
    borderRadius: IOS ? 17 : 0,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  segDivider: { borderLeftWidth: 1, borderLeftColor: C.textSecondary },
  segOn: IOS
    ? {
        backgroundColor: C.card,
        shadowColor: '#000',
        shadowOpacity: 0.12,
        shadowRadius: 6,
        shadowOffset: { width: 0, height: 2 },
      }
    : { backgroundColor: C.tonal },
  segLabel: { fontSize: IOS ? 15 : 14, fontWeight: '500', color: C.text },
  segLabelOn: IOS ? { fontWeight: '600' } : { color: C.onTonal },
  check: {
    width: IOS ? 22 : 18,
    height: IOS ? 22 : 18,
    borderRadius: IOS ? 11 : 2,
    borderWidth: IOS ? 1.5 : 2,
    borderColor: IOS ? C.separator : C.textSecondary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkOn: { backgroundColor: C.accent, borderColor: C.accent },
  tag: {
    fontSize: 11,
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 6,
    paddingVertical: 1,
    overflow: 'hidden',
  },
  search: {
    height: 56,
    borderRadius: 28,
    backgroundColor: C.fill,
    marginHorizontal: 16,
    marginTop: 8,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  searchInput: { flex: 1, fontSize: 16, color: C.text, padding: 0 },
  menuButton: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  menuShade: { flex: 1 },
  menu: {
    position: 'absolute',
    right: 12,
    minWidth: 200,
    borderRadius: 16,
    paddingVertical: 8,
    backgroundColor: C.sheet,
    elevation: 3,
    shadowColor: '#000',
    shadowOpacity: 0.15,
    shadowRadius: 8,
    overflow: 'hidden',
  },
  menuItem: {
    height: 48,
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  menuLabel: { fontSize: 16, color: C.text },
});
