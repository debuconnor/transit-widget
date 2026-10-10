import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import React, { useLayoutEffect, useState } from 'react';
import {
  ActivityIndicator,
  Linking,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { getRoute, nearestStop, Route, searchRoutes } from '../api/route';
import { currentPosition, Position } from '../location';
import { BusRoute, RecentRide } from '../types';
import { C } from '../ui/colors';
import { Chip, PrimaryButton, SearchBar, Tag } from '../ui/Controls';
import Icon from '../ui/Icon';
import { Leading, Row, Section } from '../ui/List';
import { IOS } from '../ui/platform';

interface Props {
  recent: RecentRide[];
  onPick: (route: BusRoute, direction: string, near: Position | null) => void;
  onPickRecent: (ride: RecentRide) => void;
}

// Web pages open the map app instead when it is installed (universal / app
// links), and still work when it is not.
const MAPS = [
  { name: '카카오맵', url: 'https://map.kakao.com/' },
  { name: '네이버 지도', url: 'https://map.naver.com/' },
];

/** Picked route with its directions; the nearest one is preselected. */
interface Picked {
  route: BusRoute;
  detail: Route | null;
  direction: string;
  near: Position | null;
  /** Nearest stop in the preselected direction, when the position is known. */
  closest?: { name: string; dist: number };
  error?: string;
}

/** Bus number first: pick a route and its direction, then where to get off. */
export default function RouteSearchScreen({
  recent,
  onPick,
  onPickRecent,
}: Props) {
  const navigation = useNavigation<NativeStackNavigationProp<{}>>();
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<BusRoute[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [picked, setPicked] = useState<Picked | null>(null);

  const search = async (text = query) => {
    const q = text.trim();
    if (!q) {
      return;
    }
    setLoading(true);
    setError(null);
    setPicked(null);
    try {
      setResults(await searchRoutes(q));
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  };

  // One route API call (cached) and one position fix per pick.
  const pick = async (route: BusRoute) => {
    setPicked({ route, detail: null, direction: '', near: null });
    try {
      const [detail, near] = await Promise.all([
        getRoute(route.busRouteId),
        currentPosition(),
      ]);
      let direction = detail.directions[0]?.name ?? '';
      let closest: Picked['closest'];
      if (near) {
        for (const d of detail.directions) {
          const n = nearestStop(detail.stops, d.from, d.to, near.lat, near.lng);
          if (!closest || n.dist < closest.dist) {
            direction = d.name;
            closest = { name: detail.stops[n.index].name, dist: n.dist };
          }
        }
      }
      setPicked({ route, detail, direction, near, closest });
    } catch (e) {
      setPicked({
        route,
        detail: null,
        direction: '',
        near: null,
        error: e instanceof Error ? e.message : String(e),
      });
    }
  };

  // iOS: the navigation bar's search field (in the bottom toolbar on iOS 26).
  useLayoutEffect(() => {
    if (IOS) {
      navigation.setOptions({
        headerSearchBarOptions: {
          placeholder: '버스 번호',
          placement: 'integrated',
          autoCapitalize: 'characters',
          hideWhenScrolling: false,
          onChangeText: e => setQuery(e.nativeEvent.text),
          onSearchButtonPress: e => search(e.nativeEvent.text),
          onCancelButtonPress: () => {
            setQuery('');
            setResults(null);
            setPicked(null);
          },
        },
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [navigation]);

  const renderRoute = (item: BusRoute) => {
    const open = picked?.route.busRouteId === item.busRouteId;
    const names = picked?.detail
      ? [...new Set(picked.detail.directions.map(d => d.name))]
      : [];
    return [
      <Row
        key={item.busRouteId}
        onPress={() => !open && pick(item)}
        title={
          <Text style={styles.routeName}>
            {item.name} <Text style={styles.type}>{item.type}</Text>
          </Text>
        }
        subtitle={`${item.start} ↔ ${item.end}`}
        trailing={
          open ? undefined : (
            <Icon name="chevronRight" size={22} color={C.textSecondary} />
          )
        }
      />,
      open && (
        <View key="open" style={styles.picked}>
          {!picked.detail && !picked.error && <ActivityIndicator />}
          {picked.error && (
            <Text style={styles.error}>
              노선을 못 불러왔어요: {picked.error}
            </Text>
          )}
          {picked.detail && (
            <>
              <View style={styles.dirs}>
                {names.map(name => (
                  <Chip
                    key={name}
                    label={`${name} 방면`}
                    selected={picked.direction === name}
                    onPress={() => setPicked({ ...picked, direction: name })}
                  />
                ))}
              </View>
              <Text style={styles.muted}>
                {picked.closest
                  ? `가까운 정류장 ${picked.closest.name} · ${Math.round(
                      picked.closest.dist,
                    )}m 기준 추천`
                  : '위치를 몰라서 첫 정류장부터 보여줘요'}
              </Text>
              {/* In the list, not floating: on iOS 26 the search field sits
                  at the bottom and would cover a floating button. */}
              <PrimaryButton
                label="다음 · 내릴 곳 고르기"
                onPress={() =>
                  onPick(picked.route, picked.direction, picked.near)
                }
                style={styles.next}
              />
            </>
          )}
        </View>
      ),
    ];
  };

  return (
    <View style={styles.container}>
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.content}
      >
        {IOS ? (
          <Text style={styles.subtitle}>서울 시내버스 번호</Text>
        ) : (
          <SearchBar
            value={query}
            onChangeText={setQuery}
            onSubmitEditing={() => search()}
            placeholder="버스 번호 (서울 시내버스)"
            autoCorrect={false}
            autoCapitalize="characters"
          />
        )}
        {loading && <ActivityIndicator style={styles.small} />}
        {error && <Text style={styles.error}>검색 실패: {error}</Text>}
        {results ? (
          <Section title="검색 결과">
            {results.length === 0 ? (
              <Row title="그 번호의 버스가 없어요." titleStyle={styles.muted} />
            ) : (
              results.flatMap(renderRoute)
            )}
          </Section>
        ) : (
          <>
            {recent.length > 0 && (
              <Section title="최근 탄 버스">
                {recent.map(item => (
                  <Row
                    key={`${item.busRouteId}:${item.toArsId}`}
                    onPress={() => onPickRecent(item)}
                    leading={
                      IOS ? undefined : (
                        <Leading color={C.container}>
                          <Icon name="history" color={C.onContainer} />
                        </Leading>
                      )
                    }
                    title={
                      <View style={styles.recentTitle}>
                        <Text style={styles.routeName}>{item.routeName}</Text>
                        <Tag text={`${item.direction} 방면`} color={C.accent} />
                      </View>
                    }
                    subtitle={`${item.from} → ${item.to} · ${shortDate(
                      item.at,
                    )}`}
                    trailing={
                      IOS ? (
                        <Icon
                          name="chevronRight"
                          size={22}
                          color={C.textSecondary}
                        />
                      ) : undefined
                    }
                  />
                ))}
              </Section>
            )}
            <Section
              title="몇 번 탈지 모르겠어요?"
              footer="이 앱은 길찾기가 없어요. 지도앱에서 번호를 확인하고 돌아오세요."
            >
              {MAPS.map(m => (
                <Row
                  key={m.name}
                  onPress={() => Linking.openURL(m.url)}
                  title={`${m.name}에서 찾기`}
                  titleStyle={styles.link}
                  trailing={
                    <Icon name="openInNew" size={20} color={C.accent} />
                  }
                />
              ))}
            </Section>
          </>
        )}
      </ScrollView>
    </View>
  );
}

function shortDate(iso: string) {
  const d = new Date(iso);
  const today = new Date();
  const days = Math.round(
    (new Date(today.toDateString()).getTime() -
      new Date(d.toDateString()).getTime()) /
      86400000,
  );
  return days === 0
    ? '오늘'
    : days === 1
    ? '어제'
    : `${d.getMonth() + 1}/${d.getDate()}`;
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { paddingBottom: 40 },
  subtitle: {
    fontSize: 15,
    color: C.textSecondary,
    paddingHorizontal: 20,
  },
  muted: { fontSize: 13, color: C.textSecondary },
  small: { marginVertical: 12 },
  error: { color: C.danger, marginHorizontal: 16, marginVertical: 8 },
  routeName: {
    fontSize: IOS ? 17 : 16,
    fontWeight: IOS ? '600' : '500',
    color: C.text,
  },
  type: { fontSize: 13, color: C.accent, fontWeight: '400' },
  recentTitle: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  picked: { paddingHorizontal: 16, paddingBottom: 14, gap: 8 },
  next: { marginTop: 6 },
  dirs: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  link: { color: C.accent },
});
