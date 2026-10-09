import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { AlightStatus } from '../types';

interface Props {
  status: AlightStatus;
  onBack: () => void;
  onStop: () => void;
}

const BLUE = '#1e6be6';

const ENDED: Record<NonNullable<AlightStatus['ended']>, string> = {
  arrived: '도착했어요. 알림을 마쳤어요.',
  stopped: '알림을 껐어요.',
  timeout: '90분이 지나 알림을 껐어요.',
};

/** Where the ride is at, reached from the home banner or the notification. */
export default function AlightRideScreen({ status, onBack, onStop }: Props) {
  const { plan, passed, ended } = status;
  const last = plan.stops.length - 1;
  const left = last - passed;
  const dest = plan.stops[last];
  const alertAt = last - plan.alertBefore;
  const next = plan.stops[Math.min(passed + 1, last)];

  return (
    <View style={styles.container}>
      <Pressable onPress={onBack} hitSlop={8}>
        <Text style={styles.back}>‹ 홈</Text>
      </Pressable>
      <Text style={styles.title}>
        {plan.routeName}번 · {dest.name} {ended ? '' : '가는 중'}
      </Text>
      <View style={styles.card}>
        {ended ? (
          <Text style={styles.ended}>{ENDED[ended]}</Text>
        ) : (
          <>
            <Text style={styles.muted}>하차까지</Text>
            <Text style={styles.big}>
              {left}
              <Text style={styles.unit}>정거장</Text>
            </Text>
            <Text style={styles.muted}>다음 정류장: {next.name}</Text>
          </>
        )}
      </View>
      <View style={styles.bar}>
        <View style={[styles.fill, { width: `${(passed / last) * 100}%` }]} />
      </View>
      <ScrollView>
        {plan.stops.map((s, i) => {
          if (i < passed - 1) {
            return null;
          }
          const done = i <= passed;
          return (
            <View key={s.seq} style={styles.stop}>
              <View
                style={[
                  styles.dot,
                  done && styles.dotDone,
                  i === passed + 1 && styles.dotNext,
                  i === alertAt && i > passed && styles.dotAlert,
                  i === last && styles.dotDest,
                ]}
              />
              <Text style={[styles.stopName, done && styles.doneText]}>
                {s.name}
              </Text>
              {i === passed + 1 && i !== last && (
                <Text style={styles.tagBlue}>다음</Text>
              )}
              {i === alertAt && i > passed && (
                <Text style={styles.tagAlert}>🔔 여기서 알림</Text>
              )}
              {i === last && <Text style={styles.tagDest}>하차</Text>}
            </View>
          );
        })}
      </ScrollView>
      <Text style={styles.muted}>
        {plan.voice
          ? '🎧 이어폰 연결되면 음성으로도 알려줘요'
          : '음성 알림 꺼짐'}
      </Text>
      {!ended && (
        <Pressable style={styles.stopButton} onPress={onStop}>
          <Text style={styles.stopText}>알림 끄기</Text>
        </Pressable>
      )}
    </View>
  );
}

const tag = {
  fontSize: 11,
  borderRadius: 8,
  paddingHorizontal: 6,
  overflow: 'hidden' as const,
};

const styles = StyleSheet.create({
  container: { flex: 1, padding: 16 },
  back: { color: BLUE, fontSize: 15, marginBottom: 8 },
  title: { fontSize: 18, fontWeight: '700', marginBottom: 8 },
  card: {
    padding: 16,
    borderRadius: 8,
    backgroundColor: '#f2f4f7',
    alignItems: 'center',
    marginBottom: 10,
  },
  muted: { fontSize: 12, color: '#777', marginVertical: 4 },
  big: { fontSize: 44, fontWeight: '700', color: BLUE },
  unit: { fontSize: 20 },
  ended: { fontSize: 16, fontWeight: '600', paddingVertical: 12 },
  bar: {
    height: 8,
    borderRadius: 4,
    backgroundColor: '#e5e7ec',
    overflow: 'hidden',
    marginBottom: 8,
  },
  fill: { height: 8, backgroundColor: BLUE },
  stop: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 9,
    borderBottomWidth: 1,
    borderBottomColor: '#eee',
  },
  stopName: { flex: 1, fontSize: 15 },
  doneText: { color: '#aaa' },
  dot: {
    width: 12,
    height: 12,
    borderRadius: 6,
    borderWidth: 2,
    borderColor: '#bbb',
    marginRight: 10,
  },
  dotDone: { borderColor: '#ccc', backgroundColor: '#ccc' },
  dotNext: { borderColor: BLUE, backgroundColor: BLUE },
  dotAlert: { borderColor: '#f29900' },
  dotDest: { borderColor: '#d93025', backgroundColor: '#d93025' },
  tagBlue: { ...tag, backgroundColor: BLUE, color: 'white' },
  tagAlert: { ...tag, backgroundColor: '#fef3e0', color: '#b06000' },
  tagDest: { ...tag, backgroundColor: '#d93025', color: 'white' },
  stopButton: {
    padding: 14,
    borderRadius: 8,
    backgroundColor: '#fdecea',
    alignItems: 'center',
    marginTop: 8,
  },
  stopText: { color: '#c5221f', fontWeight: '700' },
});
