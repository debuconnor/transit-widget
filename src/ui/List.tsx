import React from 'react';
import {
  ColorValue,
  Pressable,
  StyleProp,
  StyleSheet,
  Text,
  TextStyle,
  View,
  ViewStyle,
} from 'react-native';
import { C } from './colors';
import { IOS } from './platform';

/**
 * A titled group of rows: an inset grouped section on iOS, a Material 3
 * card with a primary-colored label on Android.
 */
export function Section({
  title,
  action,
  top,
  footer,
  children,
  style,
}: {
  title?: string;
  /** Shown between the title and the rows, e.g. chips. */
  top?: React.ReactNode;
  /** Shown at the end of the title line, e.g. a text button. */
  action?: React.ReactNode;
  footer?: string;
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  const rows = React.Children.toArray(children).filter(Boolean);
  return (
    <View style={[styles.section, style]}>
      {(title || action) && (
        <View style={styles.header}>
          <Text style={styles.title}>{title}</Text>
          {action}
        </View>
      )}
      {top}
      {rows.length > 0 && (
        <View style={styles.card}>
          {rows.map((row, i) => (
            <React.Fragment key={i}>
              {IOS && i > 0 && <View style={styles.separator} />}
              {row}
            </React.Fragment>
          ))}
        </View>
      )}
      {footer && <Text style={styles.footer}>{footer}</Text>}
    </View>
  );
}

/** One list row: optional leading icon, title over subtitle, trailing bits. */
export function Row({
  title,
  subtitle,
  leading,
  trailing,
  onPress,
  onLongPress,
  style,
  titleStyle,
}: {
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  leading?: React.ReactNode;
  trailing?: React.ReactNode;
  onPress?: () => void;
  onLongPress?: () => void;
  style?: StyleProp<ViewStyle>;
  titleStyle?: StyleProp<TextStyle>;
}) {
  const content = (
    <>
      {leading && <View style={styles.leading}>{leading}</View>}
      <View style={styles.texts}>
        {typeof title === 'string' ? (
          <Text style={[styles.rowTitle, titleStyle]}>{title}</Text>
        ) : (
          title
        )}
        {subtitle !== undefined && subtitle !== '' && (
          <Text style={styles.subtitle}>{subtitle}</Text>
        )}
      </View>
      {trailing}
    </>
  );
  if (!onPress && !onLongPress) {
    return <View style={[styles.row, style]}>{content}</View>;
  }
  return (
    <Pressable
      onPress={onPress}
      onLongPress={onLongPress}
      android_ripple={{ color: C.separator }}
      style={({ pressed }) => [
        styles.row,
        IOS && pressed && styles.pressed,
        style,
      ]}
    >
      {content}
    </Pressable>
  );
}

/** Round colored icon box in front of a row (Settings style on iOS). */
export function Leading({
  children,
  color,
}: {
  children: React.ReactNode;
  color: ColorValue;
}) {
  return (
    <View style={[styles.leadingBox, { backgroundColor: color }]}>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  section: { marginTop: IOS ? 20 : 12 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: IOS ? 20 : 16,
    paddingBottom: IOS ? 8 : 8,
    minHeight: 28,
  },
  title: IOS
    ? { fontSize: 20, fontWeight: '700', color: C.text }
    : { fontSize: 14, fontWeight: '500', color: C.accent },
  card: IOS
    ? {
        backgroundColor: C.card,
        borderRadius: 26,
        marginHorizontal: 16,
        overflow: 'hidden',
      }
    : {
        backgroundColor: C.card,
        borderRadius: 24,
        marginHorizontal: 16,
        paddingVertical: 4,
        overflow: 'hidden',
      },
  separator: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: C.separator,
    marginLeft: 16,
  },
  footer: {
    fontSize: 13,
    color: C.textSecondary,
    paddingHorizontal: IOS ? 36 : 16,
    paddingTop: 8,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: IOS ? 48 : 56,
    paddingHorizontal: 16,
    paddingVertical: IOS ? 10 : 8,
    gap: IOS ? 12 : 16,
  },
  pressed: { backgroundColor: C.fill },
  leading: {},
  leadingBox: {
    width: IOS ? 30 : 40,
    height: IOS ? 30 : 40,
    borderRadius: IOS ? 8 : 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  texts: { flex: 1 },
  rowTitle: { fontSize: IOS ? 17 : 16, color: C.text },
  subtitle: { fontSize: IOS ? 13 : 14, color: C.textSecondary, marginTop: 2 },
});
