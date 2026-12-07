import { useEffect, useState } from 'react';
import { View, Text, ScrollView, StyleSheet, RefreshControl } from 'react-native';
import { getMyReadings } from '../../utils/api';
import PatientPageHeader from '../../components/PatientPageHeader';
import { Ionicons } from '@expo/vector-icons';
import LevelBadge from '../../components/LevelBadge';
import EmptyState from '../../components/EmptyState';
import LoadingView from '../../components/LoadingView';

export default function MyResultsScreen() {
  const [readings, setReadings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const load = () => getMyReadings()
    .then((r) => setReadings(r.data))
    .catch(() => setReadings([]))
    .finally(() => { setLoading(false); setRefreshing(false); });

  useEffect(() => { load(); }, []);

  if (loading) return <LoadingView color="#0284c7" />;

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); }} tintColor="#0284c7" />}
    >
      <PatientPageHeader title="My Results" subtitle={`${readings.length} recorded scans`} icon="reader-outline" />

      {readings.length === 0 ? (
        <View style={styles.pad}>
          <EmptyState message="No results yet. Your provider will record scans during visits." />
        </View>
      ) : (
        readings.map((r) => (
          <View key={r.id} style={styles.card}>
            <View style={styles.scanHeading}><View style={styles.scanIcon}><Ionicons name="pulse-outline" size={19} color="#0284c7" /></View><Text style={styles.scanLabel}>BREATH SCAN</Text></View>
            <View style={styles.row}>
              <Text style={styles.ppm}>{r.acetone_ppm} ppm</Text>
              <LevelBadge level={r.diabetes_level} small />
            </View>
            {(r.estimated_glucose_mg_dl ?? r.predicted_bgl) != null && (
              <Text style={styles.glucose}>
                Est. glucose: {r.estimated_glucose_mg_dl ?? r.predicted_bgl} mg/dL
                {r.glucose_level && <Text style={styles.glucoseLevel}> ({r.glucose_level})</Text>}
              </Text>
            )}
            <View style={styles.metrics}>
              <View style={styles.metric}><Ionicons name="thermometer-outline" color="#d97706" size={17} /><Text style={styles.metricText}>{r.temperature}°C</Text></View>
              <View style={[styles.metric, styles.humidity]}><Ionicons name="water-outline" color="#0284c7" size={17} /><Text style={styles.metricText}>{r.humidity}%</Text></View>
            </View>
            <Text style={styles.meta}>{new Date(r.taken_at).toLocaleString()}</Text>
            {(r.suggestion || r.advice) ? (
              <Text style={styles.suggestion}>{r.suggestion || r.advice}</Text>
            ) : null}
          </View>
        ))
      )}
      <View style={{ height: 116 }} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#eef3f8' },
  content: { width: '100%', maxWidth: 560, alignSelf: 'center', paddingHorizontal: 20, paddingBottom: 24 },
  pad: { paddingHorizontal: 0 },
  card: {
        backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: '#e2eaf2',
    borderRadius: 26,
    padding: 20,
    marginBottom: 12,
    shadowColor: '#94a3b8',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.07,
    shadowRadius: 10,
    elevation: 2,
  },
  scanHeading: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 14 },
  scanIcon: { width: 30, height: 30, borderRadius: 10, backgroundColor: '#eaf5fc', alignItems: 'center', justifyContent: 'center' },
  scanLabel: { color: '#64748b', fontSize: 10, fontWeight: '600', letterSpacing: 1.1 },
  metrics: { flexDirection: 'row', gap: 10, marginTop: 16 },
  metric: { flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: 12, backgroundColor: '#fff8eb', paddingHorizontal: 10, paddingVertical: 8 },
  humidity: { backgroundColor: '#eaf5fc' },
  metricText: { color: '#475569', fontSize: 12, fontWeight: '600' },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  ppm: { fontSize: 28, fontWeight: 'bold', color: '#1c2637' },
  glucose: { fontSize: 13, color: '#0284c7', marginTop: 6 },
  glucoseLevel: { fontSize: 11, color: '#64748b' },
  meta: { fontSize: 11, color: '#64748b', marginTop: 8 },
  suggestion: { fontSize: 12, color: '#526477', marginTop: 10, lineHeight: 18 },
});
