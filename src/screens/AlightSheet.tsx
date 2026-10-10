import React, { useState } from 'react';
import { ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AlertPrefs, RecentRide, RouteStop, TripPlan } from '../types';
import { C } from '../ui/colors';
import { CloseButton, PrimaryButton, Segmented } from '../ui/Controls';
import Icon, { IconName } from '../ui/Icon';
import { Row, Section } from '../ui/List';
import { IOS } from '../ui/platform';

/** The ride picked on the stop list, handed to the sheet. */
export interface SheetTrip {
  routeName: string;
  busRouteId: string;
  vehId: string;
  /** From the boarding stop to the stop to get off at, inclusive. */
  stops: RouteStop[];
  /** Direction the bus heads from the boarding stop. */
  direction: string;
}

interface Props {
  trip: SheetTrip;
  prefs: AlertPrefs;
  onPrefs: (prefs: AlertPrefs) => void;
  onClose: () => void;
  onStart: (plan: TripPlan, ride: RecentRide) => Promise<void>;
}

const BEFORE = ['1정거장 전', '2정거장 전', '3정거장 전'];

/**
 * Alert settings and "탑승했어요", shown as a native sheet over the stop list
 * (Liquid Glass on iOS 26, a Material 3 bottom sheet on Android).
 */
export default function AlightSheet({
  trip,
  prefs,
  onPrefs,
  onClose,
  onStart,
}: Props) {
  const insets = useSafeAreaInsets();
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { stops, routeName } = trip;
  const left = stops.length - 1;
  const from = stops[0];
  const to = stops[left];

  const start = async () => {
    const plan: TripPlan = {
      routeName,
      busRouteId: trip.busRouteId,
      vehId: trip.vehId,
      stops,
      ...prefs,
      alsoOneBefore: prefs.alsoOneBefore && prefs.alertBefore > 1 && left > 1,
    };
    const ride: RecentRide = {
      routeName,
      busRouteId: trip.busRouteId,
      direction: trip.direction,
      from: from.name,
      to: to.name,
      toArsId: to.arsId,
      at: new Date().toISOString(),
    };
    setStarting(true);
    setError(null);
    try {
      await onStart(plan, ride);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setStarting(false);
    }
  };

  const toggle = (
    icon: IconName,
    label: string,
    key: 'vibrate' | 'voice' | 'alsoOneBefore',
  ) => (
    <Row
      leading={IOS ? undefined : <Icon name={icon} color={C.textSecondary} />}
      title={label}
      trailing={
        <Switch
          value={prefs[key]}
          onValueChange={v => onPrefs({ ...prefs, [key]: v })}
          // Material 3 colors; iOS keeps the system green.
          trackColor={IOS ? undefined : { true: C.accent, false: C.fill }}
          thumbColor={IOS ? undefined : C.onAccent}
        />
      }
    />
  );

  return (
    <ScrollView
      bounces={false}
      contentContainerStyle={{ paddingBottom: insets.bottom + 12 }}
    >
      {!IOS && <View style={styles.handle} />}
      <View style={styles.header}>
        {IOS && <CloseButton onPress={onClose} />}
        <Text style={styles.headerTitle}>{IOS ? '하차 알림' : ''}</Text>
        {IOS && <View style={styles.headerSpace} />}
      </View>
      <View style={styles.intro}>
        <Text style={styles.title}>
          {from.name} → {to.name}
        </Text>
        <Text style={styles.subtitle}>
          {routeName} · {left}정거장
          {left <= prefs.alertBefore
            ? ' · 출발하자마자 알려줘요'
            : ` · ${stops[left - prefs.alertBefore].name} 지나면 알려줘요`}
        </Text>
      </View>
      <View style={styles.segment}>
        <Segmented
          values={BEFORE}
          selected={prefs.alertBefore - 1}
          onChange={i => onPrefs({ ...prefs, alertBefore: i + 1 })}
        />
      </View>
      <Section style={styles.options}>
        {toggle('vibration', '진동', 'vibrate')}
        {toggle('headphones', '이어폰 끼면 음성으로', 'voice')}
        {prefs.alertBefore > 1 &&
          toggle(
            'notificationsActive',
            '1정거장 전에도 한 번 더',
            'alsoOneBefore',
          )}
      </Section>
      {error && <Text style={styles.error}>시작 실패: {error}</Text>}
      <PrimaryButton
        label="탑승했어요"
        icon="directionsBusFill"
        onPress={start}
        disabled={starting}
        style={styles.button}
      />
      <Text style={styles.note}>
        앱을 닫아도 알림은 계속돼요. 앱을 완전히 종료하면 꺼져요.
      </Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  handle: {
    alignSelf: 'center',
    width: 32,
    height: 4,
    borderRadius: 2,
    marginTop: 22,
    backgroundColor: C.textSecondary,
    opacity: 0.4,
  },
  header: IOS
    ? {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: 14,
        paddingTop: 14,
      }
    : { height: 12 },
  headerTitle: { fontSize: 17, fontWeight: '600', color: C.text },
  headerSpace: { width: 44 },
  intro: { paddingHorizontal: 24, paddingTop: IOS ? 10 : 4 },
  title: IOS
    ? { fontSize: 20, fontWeight: '700', color: C.text }
    : { fontSize: 22, color: C.text },
  subtitle: {
    fontSize: IOS ? 15 : 14,
    color: C.textSecondary,
    marginTop: 4,
  },
  segment: { paddingHorizontal: IOS ? 16 : 24, paddingTop: 16 },
  options: { marginTop: IOS ? 16 : 8 },
  error: { color: C.danger, marginHorizontal: 24, marginTop: 12 },
  button: { marginHorizontal: IOS ? 16 : 24, marginTop: 16 },
  note: {
    fontSize: 12,
    color: C.textSecondary,
    textAlign: 'center',
    marginTop: 10,
    marginHorizontal: 24,
  },
});
