import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from 'react-native';
import { getStopsAhead } from '../api/route';
import { BusArrival, Favorite, RouteStop, TripPlan } from '../types';

interface Props {
  favorite: Favorite;
  arrival: BusArrival;
  onCancel: () => void;
  onStart: (plan: TripPlan) => Promise<void>;
}

const BLUE = '#1e6be6';

/** Picks where to get off, then how to be alerted, then starts the ride. */
export default function AlightSetupScreen({
  favorite,
  arrival,
  onCancel,
  onStart,
}: Props) {
  const [stops, setStops] = useState<RouteStop[] | null>(null);
  const [sample, setSample] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [dest, setDest] = useState<number | null>(null);
  const [step, setStep] = useState<'dest' | 'settings'>('dest');
  const [alertBefore, setAlertBefore] = useState(2);
  const [vibrate, setVibrate] = useState(true);
  const [voice, setVoice] = useState(true);
  const [alsoOneBefore, setAlsoOneBefore] = useState(false);
  const [starting, setStarting] = useState(false);

  useEffect(() => {
    getStopsAhead(arrival)
      .then(r => {
        // The boarding stop is the one on the home screen, whatever the API
        // calls it.
        const first = { ...r.stops[0], name: stopName(favorite) };
        setStops([first, ...r.stops.slice(1)]);
        setSample(r.sample);
      })
      .catch(e => setError(e instanceof Error ? e.message : String(e)));
  }, [arrival, favorite]);

  const destName = stops && dest !== null ? stops[dest].name : '';
  const alertAt = dest !== null ? dest - alertBefore : -1;

  if (error) {
    return (
      <View style={styles.container}>
        <Back onPress={onCancel} />
        <Text style={styles.error}>노선 정보를 못 불러왔어요: {error}</Text>
      </View>
    );
  }
  if (!stops) {
    return (
      <View style={styles.container}>
        <Back onPress={onCancel} />
        <ActivityIndicator style={styles.loading} />
      </View>
    );
  }

  if (step === 'dest') {
    return (
      <View style={styles.container}>
        <Back onPress={onCancel} />
        <Text style={styles.title}>{arrival.route}번 · 어디서 내려요?</Text>
        {sample && (
          <Text style={styles.banner}>
            노선 정보 API가 아직 승인 전이라 샘플 정류장을 보여줘요.
          </Text>
        )}
        <FlatList
          data={stops}
          keyExtractor={s => String(s.seq)}
          renderItem={({ item, index }) => {
            const isDest = index === dest;
            return (
              <Pressable
                disabled={index === 0}
                onPress={() => setDest(index)}
                style={[styles.stop, isDest && styles.stopSelected]}
              >
                <View
                  style={[
                    styles.dot,
                    index === 0 && styles.dotBoard,
                    index === alertAt && styles.dotAlert,
                    isDest && styles.dotDest,
                  ]}
                />
                <Text style={[styles.stopName, isDest && styles.bold]}>
                  {item.name}
                </Text>
                {index === 0 && <Tag text="탑승" color={BLUE} />}
                {index === alertAt && index > 0 && (
                  <Tag text={`🔔 ${alertBefore}정거장 전`} color="#b06000" />
                )}
                {isDest && <Tag text="하차" color="#d93025" />}
              </Pressable>
            );
          }}
        />
        <Pressable
          style={[styles.button, dest === null && styles.disabled]}
          disabled={dest === null}
          onPress={() => setStep('settings')}
        >
          <Text style={styles.buttonText}>
            {dest === null
              ? '내릴 정류장을 골라주세요'
              : `${destName}에서 내릴게요`}
          </Text>
        </Pressable>
      </View>
    );
  }

  const left = dest!;
  const plan: TripPlan = {
    routeName: arrival.route,
    busRouteId: arrival.busRouteId,
    vehId: arrival.vehId,
    stops: stops.slice(0, left + 1),
    alertBefore,
    alsoOneBefore,
    vibrate,
    voice,
  };
  const alertStop = stops[Math.max(0, left - alertBefore)].name;

  return (
    <View style={styles.container}>
      <Back onPress={() => setStep('dest')} />
      <Text style={styles.title}>
        {arrival.route}번 · {stops[0].name} → {destName}
      </Text>
      <ScrollView>
        <View style={styles.card}>
          <Text style={styles.line}>{left}정거장</Text>
          <Text style={styles.muted}>
            {left <= alertBefore
              ? '출발하자마자 알려드려요'
              : `${alertStop} 지나면 알려드려요`}
          </Text>
        </View>
        <Text style={styles.section}>언제 알려줄까요?</Text>
        <View style={styles.segment}>
          {[1, 2, 3].map(n => (
            <Pressable
              key={n}
              style={[styles.segItem, alertBefore === n && styles.segOn]}
              onPress={() => setAlertBefore(n)}
            >
              <Text style={alertBefore === n && styles.bold}>{n}정거장 전</Text>
            </Pressable>
          ))}
        </View>
        <Toggle label="📳 진동 알림" value={vibrate} onChange={setVibrate} />
        <Toggle
          label="🎧 이어폰 끼면 음성으로"
          hint="폰 스피커로는 소리 안 내요"
          value={voice}
          onChange={setVoice}
        />
        {alertBefore > 1 && (
          <Toggle
            label="1정거장 전에도 한 번 더"
            value={alsoOneBefore}
            onChange={setAlsoOneBefore}
          />
        )}
      </ScrollView>
      <Text style={styles.note}>
        앱을 닫아도 알림은 계속돼요 (위치 사용 중 표시가 떠요). 앱을 완전히
        종료하면 알림도 꺼져요.
      </Text>
      <Pressable
        style={[styles.button, starting && styles.disabled]}
        disabled={starting}
        onPress={async () => {
          setStarting(true);
          try {
            await onStart(plan);
          } catch (e) {
            setError(e instanceof Error ? e.message : String(e));
          } finally {
            setStarting(false);
          }
        }}
      >
        <Text style={styles.buttonText}>🚌 탑승했어요</Text>
      </Pressable>
    </View>
  );
}

// "강남역 (23285)" -> "강남역"
const stopName = (fav: Favorite) => fav.name.replace(/\s*\(\d+\)$/, '');

function Back({ onPress }: { onPress: () => void }) {
  return (
    <Pressable onPress={onPress} hitSlop={8}>
      <Text style={styles.back}>‹ 뒤로</Text>
    </Pressable>
  );
}

function Tag({ text, color }: { text: string; color: string }) {
  return (
    <Text style={[styles.tag, { color, borderColor: color }]}>{text}</Text>
  );
}

function Toggle({
  label,
  hint,
  value,
  onChange,
}: {
  label: string;
  hint?: string;
  value: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <View style={styles.toggle}>
      <View style={styles.flex}>
        <Text style={styles.line}>{label}</Text>
        {hint && <Text style={styles.muted}>{hint}</Text>}
      </View>
      <Switch value={value} onValueChange={onChange} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: 16 },
  flex: { flex: 1 },
  back: { color: BLUE, fontSize: 15, marginBottom: 8 },
  title: { fontSize: 18, fontWeight: '700', marginBottom: 8 },
  banner: { backgroundColor: '#fff4d6', padding: 8, marginBottom: 8 },
  error: { color: '#c62828', marginTop: 8 },
  loading: { marginTop: 32 },
  stop: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    paddingHorizontal: 6,
    borderBottomWidth: 1,
    borderBottomColor: '#eee',
  },
  stopSelected: { backgroundColor: '#e8f0fe', borderRadius: 6 },
  stopName: { flex: 1, fontSize: 15 },
  bold: { fontWeight: '700' },
  dot: {
    width: 12,
    height: 12,
    borderRadius: 6,
    borderWidth: 2,
    borderColor: '#bbb',
    marginRight: 10,
  },
  dotBoard: { borderColor: BLUE, backgroundColor: BLUE },
  dotAlert: { borderColor: '#f29900' },
  dotDest: { borderColor: '#d93025', backgroundColor: '#d93025' },
  tag: {
    fontSize: 11,
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 6,
    marginLeft: 6,
    overflow: 'hidden',
  },
  card: {
    padding: 12,
    borderRadius: 8,
    backgroundColor: '#f2f4f7',
    marginBottom: 12,
  },
  line: { fontSize: 15 },
  muted: { fontSize: 12, color: '#777', marginTop: 2 },
  section: { fontWeight: '700', marginBottom: 6 },
  segment: {
    flexDirection: 'row',
    backgroundColor: '#eef0f4',
    borderRadius: 8,
    padding: 3,
    marginBottom: 4,
  },
  segItem: { flex: 1, alignItems: 'center', padding: 7, borderRadius: 6 },
  segOn: { backgroundColor: 'white' },
  toggle: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#eee',
  },
  note: { fontSize: 12, color: '#777', textAlign: 'center', marginVertical: 8 },
  button: {
    padding: 14,
    borderRadius: 8,
    backgroundColor: BLUE,
    alignItems: 'center',
  },
  disabled: { opacity: 0.5 },
  buttonText: { color: 'white', fontWeight: '600' },
});
