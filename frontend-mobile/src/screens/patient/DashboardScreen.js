import { useEffect, useState } from 'react';
import { View, Text, ScrollView, TouchableOpacity, StyleSheet, RefreshControl } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { getMyReadings, getMyLatestReading } from '../../utils/api';
import { useAuth } from '../../context/AuthContext';
import { useLogout } from '../../hooks/useLogout';
import { usePatientScan } from '../../context/ScanContext';
import NotificationBell from '../../components/NotificationBell';
import { computeSevenDayAvg, computeTrend, getWellnessTips } from '../../utils/monitoring';

const bands = { Normal: ['Normal band', '#047857', '#ecfdf5'], 'Pre-Diabetic': ['Elevated band', '#b45309', '#fffbeb'], Diabetic: ['High band', '#be123c', '#fff1f2'] };
function Band({ level }) {
  const [label, color, backgroundColor] = bands[level] || ['Unavailable', '#64748b', '#f1f5f9'];
  return <View style={[styles.badge, { backgroundColor }]}><Text style={[styles.badgeText, { color }]}>{label}</Text></View>;
}
export default function PatientDashboardScreen() {
  const navigation = useNavigation();
  const insets = useSafeAreaInsets();
  const { user } = useAuth();
  const { handleLogout, loggingOut } = useLogout();
  const { revision, open, armed } = usePatientScan();
  const [readings, setReadings] = useState([]);
  const [latest, setLatest] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [showAllRecent, setShowAllRecent] = useState(false);
  const load = async () => {
    try {
      const [all, last] = await Promise.all([
        getMyReadings().then(r => r.data).catch(() => []),
        getMyLatestReading().then(r => r.data).catch(() => null),
      ]);
      setReadings(all); setLatest(last);
    } finally { setLoading(false); setRefreshing(false); }
  };
  useEffect(() => { load(); }, [revision]);
  const trend = computeTrend(readings);
  const average = computeSevenDayAvg(readings);
  const tips = latest ? getWellnessTips(latest.diabetes_level, trend.direction) : [];
  const glucose = latest?.estimated_glucose_mg_dl ?? latest?.predicted_bgl;
  const recent = showAllRecent ? readings : readings.slice(0, 5);
  const trendLabel = trend.direction === 'up' ? 'Rising' : trend.direction === 'down' ? 'Falling' : readings.length < 2 ? 'No trend yet' : 'Stable';
  return <View style={styles.screen}>
    <ScrollView contentContainerStyle={[styles.content, { paddingTop: Math.max(insets.top, 24) + 12 }]}
      refreshControl={<RefreshControl refreshing={refreshing} tintColor="#0284c7" onRefresh={() => { setRefreshing(true); load(); }} />}>
      <View style={styles.headingRow}>
        <View style={{ flex: 1 }}><Text style={styles.greeting}>Good day, {user?.full_name?.split(' ')[0] || 'there'} 👋</Text>
          <Text style={styles.subtitle}>Your personal health monitoring overview</Text></View>
        <NotificationBell dark />
        <TouchableOpacity accessibilityRole="button" accessibilityLabel="Logout" disabled={loggingOut} onPress={handleLogout} style={styles.logout}><Ionicons name="log-out-outline" size={21} color="#bae6fd" /></TouchableOpacity>
      </View>
      {armed && <TouchableOpacity accessibilityRole="button" onPress={open} style={styles.activeScan}><Ionicons name="radio-outline" color="#0284c7" size={18} /><Text style={styles.activeText}>Scan in progress · tap to view</Text></TouchableOpacity>}
      <View style={styles.hero}>
        <View style={styles.sectionRow}><Text style={styles.eyebrow}>LATEST READING</Text><Band level={latest?.diabetes_level} /></View>
        <View style={styles.valueRow}><Text adjustsFontSizeToFit numberOfLines={1} style={styles.glucose}>{glucose ?? '—'}</Text><Text style={styles.unit}>mg/dL</Text></View>
        <Text style={styles.estimate}>Experimental glucose estimate{latest?.glucose_level && glucose != null ? ` · ${latest.glucose_level}` : ''}</Text>
        <View style={styles.rule} />
        <Text style={styles.disclaimer}>For monitoring only; not a diagnosis.{latest ? ` Last checked ${new Date(latest.taken_at).toLocaleString()}` : loading ? ' Loading your results…' : ' No readings yet. Tap the center button to start a scan.'}</Text>
      </View>
      <View style={styles.grid}>
        {[['ellipse-outline', latest?.acetone_ppm, 'Acetone ppm', '#0284c7'], ['thermometer-outline', latest?.temperature == null ? null : `${latest.temperature}°C`, 'Temperature', '#d97706'], ['water-outline', latest?.humidity == null ? null : `${latest.humidity}%`, 'Humidity', '#0284c7']].map(([icon, value, label, color]) => <View key={label} style={[styles.metric, { backgroundColor: { 'Acetone ppm': '#eaf5fc', Temperature: '#fff8eb', Humidity: '#edf8f5' }[label] }]}>
          <Ionicons name={icon} size={23} color={color} /><Text numberOfLines={1} adjustsFontSizeToFit style={styles.metricValue}>{value ?? '—'}</Text><Text style={styles.metricLabel}>{label}</Text>
        </View>)}
      </View>
      <View style={styles.grid}>
        {[['7-day avg', average ?? '—', '#047857'], ['Total scans', readings.length, '#0284c7'], ['Trend', `${trend.direction === 'up' ? '↗ ' : trend.direction === 'down' ? '↘ ' : ''}${trendLabel}`, '#0284c7']].map(([label, value, color]) => <View key={label} style={[styles.stat, { backgroundColor: { '7-day avg': '#eef8f3', 'Total scans': '#edf4fc', Trend: '#eef2f7' }[label] }]}>
          <Text style={styles.statLabel}>{label}</Text><Text numberOfLines={1} adjustsFontSizeToFit style={[styles.statValue, { color }]}>{value}</Text>
        </View>)}
      </View>
      <Text style={styles.sectionTitle}>Wellness suggestions</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.tips}>
        {(tips.length ? tips : [{ title: 'Your monitoring companion', text: 'Complete a breath scan to see suggestions based on your recorded results.' }]).map(tip => <View key={tip.title} style={styles.tip}><Text style={styles.tipTitle}>{tip.title}</Text><Text style={styles.tipText}>{tip.text}</Text></View>)}
      </ScrollView>
      <View style={[styles.sectionRow, { marginTop: 28, marginBottom: 14 }]}><Text style={styles.sectionTitleInline}>Recent scans</Text><TouchableOpacity accessibilityRole="button" onPress={() => navigation.navigate('Results')}><Text style={styles.link}>View all</Text></TouchableOpacity></View>
      <View style={styles.recent}>
        {recent.length ? recent.map((reading, index) => <View key={reading.id} style={[styles.reading, index < recent.length - 1 && styles.readingBorder]}>
          <View style={{ flex: 1 }}><Text style={styles.ppm}>{reading.acetone_ppm} ppm</Text><Text style={styles.date}>{new Date(reading.taken_at).toLocaleDateString()}</Text></View><Band level={reading.diabetes_level} />
        </View>) : <Text style={styles.empty}>{loading ? 'Loading scans…' : 'Your completed scans will appear here.'}</Text>}
      </View>
      {readings.length > 5 && <TouchableOpacity accessibilityRole="button" style={styles.more} onPress={() => setShowAllRecent(value => !value)}><Text style={styles.link}>{showAllRecent ? 'Show less' : `See more (${readings.length - 5} more)`}</Text></TouchableOpacity>}
    </ScrollView>
  </View>;
}
const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#eef3f8' },
  content: { width: '100%', maxWidth: 560, alignSelf: 'center', paddingHorizontal: 20, paddingBottom: 140 },
  headingRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 26 },
  greeting: { color: '#1c2637', fontSize: 25, fontWeight: '700', letterSpacing: -0.7 },
  subtitle: { color: '#64748b', fontSize: 13, lineHeight: 20, marginTop: 6 },
  logout: { width: 38, height: 38, alignItems: 'center', justifyContent: 'center', borderRadius: 14, backgroundColor: '#1c2637' },
  hero: { backgroundColor: '#e7f3fc', borderRadius: 28, padding: 24, marginBottom: 16 },
  sectionRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  eyebrow: { color: '#0369a1', fontSize: 12, fontWeight: '600', letterSpacing: 1.1 },
  badge: { borderRadius: 20, paddingHorizontal: 10, paddingVertical: 5 },
  badgeText: { fontSize: 11, fontWeight: '600' },
  valueRow: { flexDirection: 'row', alignItems: 'baseline', gap: 7, marginTop: 23 },
  glucose: { color: '#0c4a6e', fontSize: 58, fontWeight: '800', letterSpacing: -2, flexShrink: 1 },
  unit: { color: '#075985', fontSize: 20, fontWeight: '600' },
  estimate: { color: '#0284c7', fontSize: 14, fontWeight: '600', marginTop: 8, lineHeight: 21 },
  rule: { height: 1, backgroundColor: '#b8daf1', marginVertical: 18 },
  disclaimer: { color: '#47647d', fontSize: 12, lineHeight: 20 },
  grid: { flexDirection: 'row', gap: 10, marginBottom: 14 },
  metric: { flex: 1, minWidth: 0, borderRadius: 22, paddingHorizontal: 14, paddingTop: 19, paddingBottom: 17, backgroundColor: '#ffffff' },
  metricValue: { color: '#0f172a', fontSize: 21, fontWeight: '700', marginTop: 20, letterSpacing: -0.6 },
  metricLabel: { color: '#64748b', fontSize: 11, marginTop: 6 },
  stat: { flex: 1, minWidth: 0, backgroundColor: '#ffffff', borderRadius: 22, padding: 15, minHeight: 94 },
  statLabel: { color: '#64748b', fontSize: 11, marginBottom: 11 },
  statValue: { fontWeight: '700', fontSize: 22 },
  sectionTitle: { color: '#1c2637', fontSize: 18, fontWeight: '700', marginTop: 20, marginBottom: 15 },
  sectionTitleInline: { color: '#1c2637', fontSize: 18, fontWeight: '700' },
  tips: { gap: 12, paddingRight: 20 },
  tip: { width: 290, borderRadius: 22, backgroundColor: '#f5f9fc', padding: 20 },
  tipTitle: { color: '#0284c7', fontSize: 15, fontWeight: '700', marginBottom: 8 },
  tipText: { color: '#64748b', fontSize: 13, lineHeight: 21 },
  link: { color: '#0284c7', fontSize: 13, fontWeight: '700' },
  recent: { borderRadius: 26, backgroundColor: '#ffffff', paddingHorizontal: 20 },
  reading: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 19 },
  readingBorder: { borderBottomWidth: 1, borderBottomColor: '#dbe4ef' },
  ppm: { color: '#0f172a', fontSize: 17, fontWeight: '700' },
  date: { color: '#64748b', fontSize: 12, marginTop: 5 },
  empty: { color: '#64748b', fontSize: 13, lineHeight: 21, paddingVertical: 24 },
  more: { backgroundColor: '#e0f2fe', marginTop: 12, borderRadius: 18, padding: 18, alignItems: 'center' },
  activeScan: { flexDirection: 'row', alignItems: 'center', gap: 9, backgroundColor: '#e0f2fe', padding: 13, borderRadius: 15, marginBottom: 16 },
  activeText: { color: '#0369a1', fontSize: 13 },
});
