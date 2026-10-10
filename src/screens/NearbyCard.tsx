import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet } from 'react-native';
import { directionOf, getBusArrivals, getNearbyStops } from '../api/bus';
import { currentPosition } from '../location';
import { BusArrival, NearbyStop } from '../types';
import { C } from '../ui/colors';
import { Chip, TextButton, TonalIconButton } from '../ui/Controls';
import Icon from '../ui/Icon';
import { Row, Section } from '../ui/List';
import { IOS } from '../ui/platform';
import Minutes from './Minutes';

interface Props {
  /** Changes when the home screen is pulled to refresh. */
  refreshKey: number;
  onAlight: (stop: NearbyStop, arrival: BusArrival) => void;
  onFavorite: (stop: NearbyStop) => void;
  isFavorite: (stop: NearbyStop) => boolean;
}

/** How many nearby stops are offered as chips. */
const CHIPS = 3;

type State =
  | { kind: 'loading' }
  | { kind: 'noLocation' }
  | { kind: 'none' }
  | { kind: 'error'; message: string }
  | { kind: 'ok'; stops: NearbyStop[] };

/**
 * Arrivals at the stop nearest to the user, found when the app opens: one
 * position fix, one nearby-stops call and one arrivals call (one more per
 * chip tapped).
 */
export default function NearbyCard({
  refreshKey,
  onAlight,
  onFavorite,
  isFavorite,
}: Props) {
  const [state, setState] = useState<State>({ kind: 'loading' });
  const [selected, setSelected] = useState(0);
  const [arrivals, setArrivals] = useState<BusArrival[] | null>(null);

  const locate = useCallback(async () => {
    setState({ kind: 'loading' });
    setArrivals(null);
    const pos = await currentPosition();
    if (!pos) {
      setState({ kind: 'noLocation' });
      return;
    }
    try {
      const stops = (await getNearbyStops(pos.lat, pos.lng)).slice(0, CHIPS);
      setSelected(0);
      setState(stops.length ? { kind: 'ok', stops } : { kind: 'none' });
    } catch (e) {
      setState({
        kind: 'error',
        message: e instanceof Error ? e.message : String(e),
      });
    }
  }, []);

  useEffect(() => {
    locate();
  }, [locate, refreshKey]);

  const stop = state.kind === 'ok' ? state.stops[selected] : null;

  useEffect(() => {
    if (!stop) {
      return;
    }
    let live = true;
    setArrivals(null);
    getBusArrivals(stop.arsId)
      .then(a => live && setArrivals(a))
      .catch(() => live && setArrivals([]));
    return () => {
      live = false;
    };
  }, [stop]);

  const message = (text: string, style = styles.muted) => (
    <Row title={text} titleStyle={style} />
  );

  return (
    <Section
      title="지금 가까운 정류장"
      action={
        <TextButton
          label="다시 찾기"
          icon={IOS ? undefined : 'refresh'}
          onPress={locate}
        />
      }
      top={
        state.kind === 'ok' && (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.chips}
          >
            {state.stops.map((s, i) => (
              <Chip
                key={s.arsId}
                label={`${s.name} · ${s.dist}m`}
                selected={i === selected}
                onPress={() => setSelected(i)}
              />
            ))}
          </ScrollView>
        )
      }
    >
      {state.kind === 'loading' && <Row title={<ActivityIndicator />} />}
      {state.kind === 'noLocation' &&
        message('위치를 허용하면 가까운 정류장 도착정보를 보여줘요.')}
      {state.kind === 'none' && message('300m 안에 버스 정류장이 없어요.')}
      {state.kind === 'error' &&
        message(`불러오기 실패: ${state.message}`, styles.error)}
      {stop &&
        message(
          `${stop.arsId}${
            arrivals && directionOf(arrivals)
              ? ` · → ${directionOf(arrivals)} 방면`
              : ''
          }`,
        )}
      {stop && !arrivals && <Row title={<ActivityIndicator />} />}
      {stop && arrivals?.length === 0 && message('도착 정보가 없어요.')}
      {stop &&
        arrivals?.map(a => (
          <Row
            key={a.route}
            title={a.route}
            titleStyle={styles.route}
            trailing={
              <>
                <Minutes arrival={a} />
                <TonalIconButton
                  icon="notifications"
                  label={`${a.route} 하차 알림`}
                  onPress={() => onAlight(stop, a)}
                />
              </>
            }
          />
        ))}
      {stop && !isFavorite(stop) && (
        <Row
          onPress={() => onFavorite(stop)}
          leading={<Icon name="star" size={22} color={C.accent} />}
          title="즐겨찾기에 추가"
          titleStyle={styles.link}
        />
      )}
    </Section>
  );
}

const styles = StyleSheet.create({
  chips: { gap: 8, paddingHorizontal: 16, paddingBottom: 12 },
  muted: { fontSize: 13, color: C.textSecondary },
  error: { fontSize: 13, color: C.danger },
  route: { fontWeight: IOS ? '600' : '500' },
  link: { color: C.accent },
});
