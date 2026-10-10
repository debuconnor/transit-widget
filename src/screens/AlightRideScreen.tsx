import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { AlightStatus } from '../types';
import { C } from '../ui/colors';
import { Tag } from '../ui/Controls';
import { Row, Section } from '../ui/List';
import { IOS } from '../ui/platform';

interface Props {
  status: AlightStatus;
  onStop: () => void;
}

const ENDED: Record<NonNullable<AlightStatus['ended']>, string> = {
  arrived: '도착했어요. 알림을 마쳤어요.',
  stopped: '알림을 껐어요.',
  timeout: '90분이 지나 알림을 껐어요.',
};

/** Where the ride is at, reached from the home banner or the notification. */
export default function AlightRideScreen({ status, onStop }: Props) {
  const { plan, passed, ended } = status;
  const last = plan.stops.length - 1;
  const left = last - passed;
  const dest = plan.stops[last];
  const alertAt = last - plan.alertBefore;
  const next = plan.stops[Math.min(passed + 1, last)];

  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      contentContainerStyle={styles.content}
    >
      <Text style={styles.title}>
        {dest.name} {ended ? '' : '가는 중'}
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
        <View style={styles.bar}>
          <View style={[styles.fill, { width: `${(passed / last) * 100}%` }]} />
        </View>
      </View>
      <Section
        footer={
          plan.voice ? '이어폰 연결되면 음성으로도 알려줘요' : '음성 알림 꺼짐'
        }
      >
        {plan.stops.map((s, i) => {
          if (i < passed - 1) {
            return null;
          }
          const done = i <= passed;
          return (
            <Row
              key={s.seq}
              leading={
                <View
                  style={[
                    styles.dot,
                    done && styles.dotDone,
                    i === passed + 1 && styles.dotNext,
                    i === alertAt && i > passed && styles.dotAlert,
                    i === last && styles.dotDest,
                  ]}
                />
              }
              title={s.name}
              titleStyle={done && styles.doneText}
              trailing={
                <>
                  {i === passed + 1 && i !== last && (
                    <Tag text="다음" color={C.accent} />
                  )}
                  {i === alertAt && i > passed && (
                    <Tag text="여기서 알림" color={C.warning} />
                  )}
                  {i === last && <Tag text="하차" color={C.danger} />}
                </>
              }
            />
          );
        })}
      </Section>
      {!ended && (
        <Pressable
          onPress={onStop}
          android_ripple={{ color: C.onDangerContainer, foreground: true }}
          style={({ pressed }) => [
            styles.stopButton,
            IOS && pressed && styles.pressed,
          ]}
        >
          <Text style={styles.stopText}>알림 끄기</Text>
        </Pressable>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { paddingBottom: 40 },
  title: {
    fontSize: IOS ? 15 : 14,
    color: C.textSecondary,
    paddingHorizontal: IOS ? 20 : 16,
    paddingTop: IOS ? 0 : 8,
  },
  card: {
    marginHorizontal: 16,
    marginTop: 12,
    padding: 20,
    borderRadius: IOS ? 26 : 24,
    backgroundColor: C.card,
    alignItems: 'center',
  },
  muted: { fontSize: 13, color: C.textSecondary, marginVertical: 4 },
  big: {
    fontSize: 52,
    fontWeight: IOS ? '700' : '400',
    color: C.accent,
  },
  unit: { fontSize: 20 },
  ended: {
    fontSize: 17,
    fontWeight: '600',
    color: C.text,
    paddingVertical: 12,
  },
  bar: {
    alignSelf: 'stretch',
    height: IOS ? 6 : 4,
    borderRadius: 3,
    backgroundColor: C.fill,
    overflow: 'hidden',
    marginTop: 16,
  },
  fill: { height: '100%', backgroundColor: C.accent },
  doneText: { color: C.textSecondary },
  dot: {
    width: 12,
    height: 12,
    borderRadius: 6,
    borderWidth: 2,
    borderColor: C.separator,
  },
  dotDone: { borderColor: C.fill, backgroundColor: C.fill },
  dotNext: { borderColor: C.accent, backgroundColor: C.accent },
  dotAlert: { borderColor: C.warning },
  dotDest: { borderColor: C.danger, backgroundColor: C.danger },
  stopButton: {
    marginHorizontal: 16,
    marginTop: 24,
    height: IOS ? 52 : 56,
    borderRadius: IOS ? 26 : 28,
    backgroundColor: C.dangerContainer,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  pressed: { opacity: 0.7 },
  stopText: {
    color: C.onDangerContainer,
    fontSize: IOS ? 17 : 16,
    fontWeight: IOS ? '600' : '500',
  },
});
