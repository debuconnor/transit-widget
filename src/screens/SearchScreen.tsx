import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import React, { useLayoutEffect, useState } from 'react';
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { searchBikeStations } from '../api/bike';
import { directionOf, getBusArrivals, searchBusStops } from '../api/bus';
import { BusArrival, Favorite, FavoriteKind } from '../types';
import { C } from '../ui/colors';
import { PrimaryButton, SearchBar } from '../ui/Controls';
import Icon from '../ui/Icon';
import { Row, Section } from '../ui/List';
import { IOS } from '../ui/platform';

interface Props {
  kind: FavoriteKind;
  onPick: (fav: Favorite) => void;
}

export default function SearchScreen({ kind, onPick }: Props) {
  const navigation = useNavigation<NativeStackNavigationProp<{}>>();
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<Favorite[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Bus stops with the same name face different ways; tapping one shows
  // where its buses go next before adding it (one API call per tap).
  const [open, setOpen] = useState<string | null>(null);
  const [preview, setPreview] = useState<
    Record<string, BusArrival[] | 'error'>
  >({});

  const toggle = async (item: Favorite) => {
    if (open === item.id) {
      setOpen(null);
      return;
    }
    setOpen(item.id);
    if (!preview[item.id]) {
      try {
        const arrivals = await getBusArrivals(item.id);
        setPreview(p => ({ ...p, [item.id]: arrivals }));
      } catch {
        setPreview(p => ({ ...p, [item.id]: 'error' }));
      }
    }
  };

  const search = async (text = query) => {
    const q = text.trim();
    if (!q) {
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const found: Favorite[] =
        kind === 'bus'
          ? (await searchBusStops(q)).map(s => ({
              kind,
              id: s.arsId,
              name: `${s.name} (${s.arsId})`,
            }))
          : (await searchBikeStations(q)).map(s => ({
              kind,
              id: s.stationId,
              name: s.name,
            }));
      setResults(found);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  };

  const placeholder =
    kind === 'bus' ? '정류장 이름 (예: 강남역)' : '대여소 이름 (예: 망원역)';

  // iOS: the navigation bar's search field.
  useLayoutEffect(() => {
    if (IOS) {
      navigation.setOptions({
        headerSearchBarOptions: {
          placeholder,
          autoFocus: true,
          hideWhenScrolling: false,
          onChangeText: e => setQuery(e.nativeEvent.text),
          onSearchButtonPress: e => search(e.nativeEvent.text),
        },
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [navigation, kind]);

  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={styles.content}
    >
      {!IOS && (
        <SearchBar
          value={query}
          onChangeText={setQuery}
          onSubmitEditing={() => search()}
          placeholder={placeholder}
          autoFocus
        />
      )}
      {loading && <ActivityIndicator style={styles.spinner} />}
      {error && <Text style={styles.error}>검색 실패: {error}</Text>}
      {results.length > 0 && (
        <Section>
          {results.flatMap(item =>
            kind === 'bike'
              ? [
                  <Row
                    key={item.id}
                    onPress={() => onPick(item)}
                    title={item.name}
                  />,
                ]
              : [
                  <Row
                    key={item.id}
                    onPress={() => toggle(item)}
                    title={item.name}
                    trailing={
                      <View style={open === item.id && styles.chevronOpen}>
                        <Icon
                          name="chevronRight"
                          size={22}
                          color={C.textSecondary}
                        />
                      </View>
                    }
                  />,
                  open === item.id && (
                    <StopPreview
                      key="preview"
                      arrivals={preview[item.id]}
                      onAdd={() => onPick(item)}
                    />
                  ),
                ],
          )}
        </Section>
      )}
    </ScrollView>
  );
}

function StopPreview({
  arrivals,
  onAdd,
}: {
  arrivals: BusArrival[] | 'error' | undefined;
  onAdd: () => void;
}) {
  if (!arrivals) {
    return <ActivityIndicator style={styles.previewSpinner} />;
  }
  if (arrivals === 'error') {
    return <Text style={styles.error}>방향 정보를 못 불러왔어요.</Text>;
  }
  // Group routes by where they go next; usually one group per stop.
  const groups = new Map<string, string[]>();
  arrivals.forEach(a => {
    const key = a.nextStop || '?';
    groups.set(key, [...(groups.get(key) ?? []), a.route]);
  });
  const main = directionOf(arrivals);
  return (
    <View style={styles.preview}>
      {main ? (
        <Text style={styles.direction}>→ {main} 방면</Text>
      ) : (
        <Text style={styles.muted}>지나가는 버스 정보가 없어요.</Text>
      )}
      {[...groups].map(([next, routes]) => (
        <Text key={next} style={styles.muted}>
          {next === main ? '' : `${next} 방면: `}
          {routes.join(', ')}
        </Text>
      ))}
      <PrimaryButton
        label="이 정류장 추가"
        onPress={onAdd}
        style={styles.add}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  content: { paddingBottom: 40 },
  preview: { paddingHorizontal: 16, paddingBottom: 14, gap: 2 },
  previewSpinner: { marginBottom: 12 },
  direction: { fontWeight: '600', color: C.accent },
  muted: { color: C.textSecondary, fontSize: 13 },
  add: { marginTop: 10 },
  spinner: { marginTop: 16 },
  error: { color: C.danger, margin: 16 },
  chevronOpen: { transform: [{ rotate: '90deg' }] },
});
