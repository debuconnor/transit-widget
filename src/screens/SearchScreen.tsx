import React, { useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { searchBikeStations } from '../api/bike';
import { directionOf, getBusArrivals, searchBusStops } from '../api/bus';
import { BusArrival, Favorite, FavoriteKind } from '../types';

interface Props {
  kind: FavoriteKind;
  onPick: (fav: Favorite) => void;
  onCancel: () => void;
}

export default function SearchScreen({ kind, onPick, onCancel }: Props) {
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

  const search = async () => {
    if (!query.trim()) {
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const found: Favorite[] =
        kind === 'bus'
          ? (await searchBusStops(query.trim())).map(s => ({
              kind,
              id: s.arsId,
              name: `${s.name} (${s.arsId})`,
            }))
          : (await searchBikeStations(query.trim())).map(s => ({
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

  return (
    <View style={styles.container}>
      <View style={styles.row}>
        <TextInput
          style={styles.input}
          value={query}
          onChangeText={setQuery}
          onSubmitEditing={search}
          placeholder={
            kind === 'bus'
              ? '정류장 이름 (예: 강남역)'
              : '대여소 이름 (예: 망원역)'
          }
          returnKeyType="search"
          autoFocus
        />
        <Pressable onPress={onCancel} style={styles.cancel}>
          <Text>취소</Text>
        </Pressable>
      </View>
      {loading && <ActivityIndicator style={styles.spinner} />}
      {error && <Text style={styles.error}>검색 실패: {error}</Text>}
      <FlatList
        data={results}
        keyExtractor={f => f.id}
        renderItem={({ item }) =>
          kind === 'bike' ? (
            <Pressable style={styles.item} onPress={() => onPick(item)}>
              <Text>{item.name}</Text>
            </Pressable>
          ) : (
            <View style={styles.item}>
              <Pressable onPress={() => toggle(item)}>
                <Text>
                  {open === item.id ? '▾ ' : '▸ '}
                  {item.name}
                </Text>
              </Pressable>
              {open === item.id && (
                <StopPreview
                  arrivals={preview[item.id]}
                  onAdd={() => onPick(item)}
                />
              )}
            </View>
          )
        }
      />
    </View>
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
      <Pressable style={styles.add} onPress={onAdd}>
        <Text style={styles.addText}>이 정류장 추가</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  preview: { paddingTop: 8, paddingLeft: 16, gap: 2 },
  previewSpinner: { marginTop: 8, alignSelf: 'flex-start' },
  direction: { fontWeight: '600', color: '#1e6be6' },
  muted: { color: '#666', fontSize: 13 },
  add: {
    marginTop: 6,
    alignSelf: 'flex-start',
    backgroundColor: '#1e6be6',
    borderRadius: 6,
    paddingVertical: 6,
    paddingHorizontal: 12,
  },
  addText: { color: 'white', fontWeight: '600' },
  container: { flex: 1, padding: 16 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  input: {
    flex: 1,
    borderWidth: 1,
    borderColor: '#ccc',
    borderRadius: 8,
    padding: 10,
  },
  cancel: { padding: 8 },
  spinner: { marginTop: 16 },
  error: { color: '#c62828', marginTop: 8 },
  item: {
    paddingVertical: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderColor: '#ccc',
  },
});
