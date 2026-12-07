import { createContext, useContext, useEffect, useRef, useState } from 'react';
import { Modal, Pressable, StyleSheet, View } from 'react-native';
import { getMyScan, startMyScan, stopMyScan } from '../utils/api';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import PatientScan from '../components/PatientScan';

const ScanContext = createContext(null);
export const usePatientScan = () => useContext(ScanContext);

export function ScanProvider({ children }) {
  const [visible, setVisible] = useState(false);
  const [armed, setArmed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [revision, setRevision] = useState(0);
  const armedRef = useRef(false);
  const requestVersion = useRef(0);
  const busyRef = useRef(false);
  useEffect(() => {
    let active = true;
    let timer;
    const poll = async () => {
      const version = requestVersion.current;
      try {
        const { data } = await getMyScan();
        if (!active || version !== requestVersion.current || busyRef.current) return;
        setArmed(data.armed);
        if (armedRef.current && !data.armed) {
          setRevision(value => value + 1);
          setMessage('Session ended. Check your latest result. A session can also expire or be cancelled.');
        }
        armedRef.current = data.armed;
      } catch {
        if (active && armedRef.current) setError('Connection interrupted. Your scan may still be active. Reconnect to check its status.');
      } finally { if (active) timer = setTimeout(poll, 3000); }
    };
    poll();
    return () => { active = false; clearTimeout(timer); };
  }, []);
  const act = async () => {
    if (busyRef.current) return;
    busyRef.current = true; requestVersion.current += 1;
    setBusy(true); setError('');
    try {
      const { data } = await (armedRef.current ? stopMyScan() : startMyScan());
      armedRef.current = data.armed; setArmed(data.armed); setMessage(data.message);
    } catch (err) {
      const detail = err.response?.data?.detail;
      setError(err.response?.status === 404 ? 'This server provides results only. Connect to your device server to start a scan.'
        : typeof detail === 'string' ? detail : 'Cannot reach the device server. Check your connection and try again.');
    } finally { busyRef.current = false; setBusy(false); }
  };
  const close = () => { if (!busyRef.current) setVisible(false); };
  return <SafeAreaProvider><ScanContext.Provider value={{ open: () => setVisible(true), close, armed, busy, message, error, act, revision }}>
    {children}
    <Modal visible={visible} transparent animationType="slide" onRequestClose={close} statusBarTranslucent>
      <View style={styles.modal}>
        <Pressable accessibilityRole="button" accessibilityLabel="Close scan panel" style={styles.backdrop} onPress={close} />
        <PatientScan />
      </View>
    </Modal>
  </ScanContext.Provider></SafeAreaProvider>;
}
const styles = StyleSheet.create({
  modal: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(15,23,42,0.45)' },
  backdrop: { ...StyleSheet.absoluteFillObject },
});
