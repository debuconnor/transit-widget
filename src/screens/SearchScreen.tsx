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
import { searchBusStops } from '../api/bus';
import { Favorite, FavoriteKind } from '../types';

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
        renderItem={({ item }) => (
          <Pressable style={styles.item} onPress={() => onPick(item)}>
            <Text>{item.name}</Text>
          </Pressable>
        )}
      />
    </View>
  );
}

const styles = StyleSheet.create({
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
