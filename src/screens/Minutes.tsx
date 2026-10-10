import React from 'react';
import { StyleSheet, Text } from 'react-native';
import { BusArrival } from '../types';
import { C } from '../ui/colors';
import { IOS } from '../ui/platform';

export const formatMinutes = (a: BusArrival) =>
  a.minutes === null
    ? a.message
    : a.minutes === 0
    ? '곧 도착'
    : `${a.minutes}분`;

// Same rule as the widgets: "곧 도착" and under 5 minutes are shown in red.
export const isUrgent = (a: BusArrival) => a.minutes !== null && a.minutes < 5;

/** Minutes until a bus, red when it is close. */
export default function Minutes({ arrival }: { arrival: BusArrival }) {
  return (
    <Text
      style={[
        styles.minutes,
        arrival.minutes === null && styles.noEta,
        isUrgent(arrival) && styles.urgent,
      ]}
    >
      {formatMinutes(arrival)}
    </Text>
  );
}

const styles = StyleSheet.create({
  minutes: { fontSize: IOS ? 17 : 16, color: C.text },
  noEta: { color: C.textSecondary },
  urgent: { color: C.danger, fontWeight: '600' },
});
