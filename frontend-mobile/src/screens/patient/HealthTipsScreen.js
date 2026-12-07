import { useEffect, useState } from 'react';
import { View, Text, ScrollView, StyleSheet } from 'react-native';
import { getMyReadings, getMyLatestReading } from '../../utils/api';
import { computeTrend, getWellnessTips } from '../../utils/monitoring';
import PatientPageHeader from '../../components/PatientPageHeader';
import { Ionicons } from '@expo/vector-icons';
import LoadingView from '../../components/LoadingView';

const GENERAL_TIPS = [
  { category: 'Nutrition', title: 'Balanced meals', text: 'Include vegetables, lean protein, and whole grains.' },
  { category: 'Activity', title: 'Daily movement', text: 'Aim for at least 30 minutes of moderate activity most days.' },
  { category: 'Hydration', title: 'Water intake', text: 'Stay hydrated throughout the day.' },
];

export default function HealthTipsScreen() {
  const [personalTips, setPersonalTips] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([
      getMyReadings().then((r) => r.data).catch(() => []),
      getMyLatestReading().then((r) => r.data).catch(() => null),
    ]).then(([readings, latest]) => {
      const trend = computeTrend(readings);
      const tips = latest
        ? getWellnessTips(latest.diabetes_level, trend.direction)
        : getWellnessTips('Normal', 'stable');
      setPersonalTips(tips);
    }).finally(() => setLoading(false));
  }, []);

  if (loading) return <LoadingView color="#0284c7" />;

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <PatientPageHeader title="Health Tips" subtitle="Personalized wellness guidance" icon="bulb-outline" />

      <Text style={styles.section}>Recommended for you</Text>
      {personalTips.map((t) => (
        <View key={t.title} style={[styles.card, styles.recommended]}>
          <View style={styles.tipIcon}><Ionicons name="sparkles-outline" size={21} color="#0284c7" /></View>
          <Text style={styles.cardTitle}>{t.title}</Text>
          <Text style={styles.cardText}>{t.text}</Text>
        </View>
      ))}

      <Text style={[styles.section, { marginTop: 16 }]}>General wellness</Text>
      {GENERAL_TIPS.map((t) => (
        <View key={t.title} style={styles.card}>
          <View style={styles.categoryRow}><View style={styles.tipIcon}><Ionicons name={t.category === 'Nutrition' ? 'nutrition-outline' : t.category === 'Activity' ? 'walk-outline' : 'water-outline'} size={21} color="#0369a1" /></View><Text style={styles.category}>{t.category}</Text></View>
          <Text style={styles.cardTitle}>{t.title}</Text>
          <Text style={styles.cardText}>{t.text}</Text>
        </View>
      ))}
      <View style={{ height: 116 }} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#eef3f8' },
  content: { width: '100%', maxWidth: 560, alignSelf: 'center', paddingHorizontal: 20, paddingBottom: 24 },
  section: { fontSize: 18, fontWeight: '700', color: '#1c2637', marginBottom: 10, paddingHorizontal: 0 },
  card: {
        backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: '#e2eaf2',
    borderRadius: 26,
    padding: 20,
    marginBottom: 12,
  },
  recommended: { backgroundColor: '#f5f9fc' },
  tipIcon: { width: 38, height: 38, borderRadius: 13, backgroundColor: '#e0f2fe', justifyContent: 'center', alignItems: 'center', marginBottom: 10 },
  categoryRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  category: { fontSize: 10, color: '#5e7da6', textTransform: 'uppercase', fontWeight: '600' },
  cardTitle: { fontSize: 17, fontWeight: '600', color: '#1c2637', marginTop: 4 },
  cardText: { fontSize: 13, color: '#65778a', marginTop: 6, lineHeight: 21 },
});
