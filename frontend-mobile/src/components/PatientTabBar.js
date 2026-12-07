import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { usePatientScan } from '../context/ScanContext';

export default function PatientTabBar({ state, navigation }) {
  const { open, armed } = usePatientScan();
  const insets = useSafeAreaInsets();
  const item = (name, label, icon) => {
    const route = state.routes.find(value => value.name === name);
    const focused = state.routes[state.index].name === name;
    const color = focused ? '#bae6fd' : '#94a3b8';
    const press = () => {
      const event = navigation.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
      if (!focused && !event.defaultPrevented) navigation.navigate(route.name, route.params);
    };
    return <TouchableOpacity key={name} accessibilityRole="tab" accessibilityState={{ selected: focused }} accessibilityLabel={label} onPress={press} style={styles.tab}>
      <Ionicons name={icon} size={23} color={color} /><Text style={[styles.label, { color }]}>{label}</Text>
    </TouchableOpacity>;
  };
  return <View pointerEvents="box-none" style={[styles.position, { bottom: Math.max(insets.bottom, 12) }]}>
    <View style={styles.bar}>
      {item('Dashboard', 'Home', 'home-outline')}{item('Results', 'Results', 'reader-outline')}
      <TouchableOpacity accessibilityRole="button" accessibilityLabel={armed ? 'View active scan' : 'Start scan'} onPress={open} style={styles.scanSlot}>
        <View style={[styles.scanButton, armed && styles.scanning]}><MaterialCommunityIcons name="waves" size={31} color="#fff" /></View>
        <Text style={styles.scanLabel}>{armed ? 'Scanning' : 'Scan'}</Text>
      </TouchableOpacity>
      {item('Trend', 'Trend', 'trending-up-outline')}{item('Tips', 'Tips', 'bulb-outline')}
    </View>
  </View>;
}
const styles = StyleSheet.create({
  position: { position: 'absolute', left: 16, right: 16, alignItems: 'center' },
  bar: { width: '100%', maxWidth: 520, flexDirection: 'row', alignItems: 'center', height: 78, backgroundColor: '#1c2637', borderRadius: 27, paddingHorizontal: 8, shadowColor: '#94a3b8', shadowOpacity: 0.25, shadowRadius: 18, shadowOffset: { width: 0, height: 8 }, elevation: 12 },
  tab: { flex: 1, minHeight: 60, justifyContent: 'center', alignItems: 'center', gap: 5 },
  label: { fontSize: 10, fontWeight: '600' },
  scanSlot: { flex: 1, alignItems: 'center', height: 94, marginTop: -20 },
  scanButton: { width: 66, height: 66, backgroundColor: '#0ba6de', borderRadius: 33, borderWidth: 5, borderColor: '#eef3f8', justifyContent: 'center', alignItems: 'center', shadowColor: '#0ba6de', shadowOpacity: 0.45, shadowRadius: 14, shadowOffset: { width: 0, height: 5 }, elevation: 9 },
  scanning: { backgroundColor: '#059669' },
  scanLabel: { color: '#bae6fd', fontSize: 10, marginTop: 3, fontWeight: '700' },
});
