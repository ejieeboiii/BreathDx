import { View, Text, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import NotificationBell from './NotificationBell';

export default function PatientPageHeader({ title, subtitle, icon }) {
  const insets = useSafeAreaInsets();
  return <View style={[styles.header, { paddingTop: Math.max(insets.top, 24) + 12 }]}>
    <View style={styles.copy}><Text style={styles.title}>{title}</Text><Text style={styles.subtitle}>{subtitle}</Text></View>
    <View style={styles.icon}><Ionicons name={icon} size={24} color="#0369a1" /></View>
    <NotificationBell />
  </View>;
}
const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: 14, marginBottom: 26 },
  copy: { flex: 1 },
  title: { color: '#1c2637', fontSize: 25, fontWeight: '700', letterSpacing: -0.7 },
  subtitle: { color: '#64748b', fontSize: 13, lineHeight: 20, marginTop: 6 },
  icon: { width: 46, height: 46, borderRadius: 16, backgroundColor: '#e0f2fe', alignItems: 'center', justifyContent: 'center' },
});
