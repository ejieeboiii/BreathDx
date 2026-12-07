import { View, Text, TouchableOpacity, StyleSheet, ActivityIndicator } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { usePatientScan } from '../context/ScanContext';

export default function PatientScan() {
  const { close, armed, busy, message, error, act } = usePatientScan();
  const insets = useSafeAreaInsets();
  return <View accessibilityViewIsModal style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, 20) }]}>
    <View style={styles.handle} />
    <View style={styles.icon}><MaterialCommunityIcons name="waves" size={36} color="#0284c7" /></View>
    <Text style={styles.title}>Take a breath scan</Text>
    <Text style={styles.copy}>Use your assigned prototype on the same network as the device server. Let it warm up and follow your provider’s breath collection instructions.</Text>
    {armed && <View style={styles.status}><ActivityIndicator size="small" color="#0284c7" /><Text style={styles.statusText}>Waiting for your device…</Text></View>}
    {!!message && <Text accessibilityLiveRegion="polite" style={styles.message}>{message}</Text>}
    {!!error && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
    <TouchableOpacity accessibilityRole="button" disabled={busy} onPress={act} style={[styles.primary, busy && { opacity: 0.6 }]}>
      {busy ? <ActivityIndicator color="#fff" /> : <Text style={styles.primaryText}>{armed ? 'Cancel my scan' : 'Start my scan'}</Text>}
    </TouchableOpacity>
    <TouchableOpacity accessibilityRole="button" disabled={busy} onPress={close} style={styles.dismiss}>
      <Text style={styles.dismissText}>{armed ? 'Keep scanning in background' : 'Not now'}</Text>
    </TouchableOpacity>
  </View>;
}
const styles = StyleSheet.create({
  sheet: { width: '100%', maxWidth: 560, alignSelf: 'center', backgroundColor: '#ffffff', borderTopLeftRadius: 32, borderTopRightRadius: 32, paddingHorizontal: 24, paddingTop: 14 },
  handle: { width: 48, height: 5, backgroundColor: '#cbd5e1', borderRadius: 4, alignSelf: 'center' },
  icon: { width: 94, height: 94, borderRadius: 47, backgroundColor: '#e0f2fe', alignItems: 'center', justifyContent: 'center', alignSelf: 'center', marginTop: 24, marginBottom: 20 },
  title: { color: '#0f172a', fontSize: 24, fontWeight: '700', textAlign: 'center' },
  copy: { color: '#64748b', fontSize: 15, lineHeight: 24, textAlign: 'center', marginTop: 12, marginBottom: 22 },
  primary: { backgroundColor: '#0284c7', minHeight: 58, borderRadius: 20, justifyContent: 'center', alignItems: 'center', marginTop: 6 },
  primaryText: { color: '#fff', fontSize: 17, fontWeight: '700' },
  dismiss: { minHeight: 56, justifyContent: 'center', alignItems: 'center', marginTop: 6 },
  dismissText: { color: '#64748b', fontSize: 15, fontWeight: '600' },
  status: { flexDirection: 'row', gap: 10, justifyContent: 'center', marginBottom: 12 },
  statusText: { color: '#0369a1', fontSize: 14 },
  message: { color: '#475569', textAlign: 'center', lineHeight: 21, marginBottom: 12 },
  error: { color: '#be123c', textAlign: 'center', lineHeight: 21, marginBottom: 12 },
});
