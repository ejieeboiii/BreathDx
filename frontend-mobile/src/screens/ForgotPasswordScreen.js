import { useState } from 'react';
import {
  ActivityIndicator, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { forgotPassword } from '../utils/api';

function errorText(err) {
  const detail = err?.response?.data?.detail;
  if (typeof detail === 'string') return detail;
  if (Array.isArray(detail)) return detail.map((item) => item.msg).join(', ');
  if (!err?.response) return 'Cannot reach the server. Check your internet connection.';
  return 'Something went wrong. Try again.';
}

export default function ForgotPasswordScreen({ navigation }) {
  const insets = useSafeAreaInsets();
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const submit = async () => {
    setError('');
    setMessage('');
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) {
      setError('Enter the email address your provider registered for you.');
      return;
    }
    setBusy(true);
    try {
      const res = await forgotPassword(email.trim());
      setMessage(`${res.data.message} Open the link in the email to choose a new password; it expires in 30 minutes.`);
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  };

  return <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
    <ScrollView contentContainerStyle={[styles.container, { paddingTop: Math.max(insets.top, 24) + 16 }]} keyboardShouldPersistTaps="handled">
      <TouchableOpacity accessibilityRole="button" onPress={() => navigation.goBack()} style={styles.back}>
        <Text style={styles.backText}>‹ Back to sign in</Text>
      </TouchableOpacity>
      <View style={styles.card}>
        <Text style={styles.title}>Forgot your password?</Text>
        <Text style={styles.subtitle}>Enter your email and we will send you a secure link to reset your password.</Text>
        <Text style={styles.label}>EMAIL</Text>
        <TextInput style={styles.input} placeholder="patient@email.com" placeholderTextColor="#9aaaba"
          keyboardType="email-address" autoCapitalize="none" autoComplete="email" value={email} onChangeText={setEmail} />
        {error ? <Text style={styles.error}>{error}</Text> : null}
        {message ? <Text style={styles.success}>{message}</Text> : null}
        <TouchableOpacity accessibilityRole="button" style={styles.btn} onPress={submit} disabled={busy}>
          {busy ? <ActivityIndicator color="#fff" /> : <Text style={styles.btnText}>Email me a reset link</Text>}
        </TouchableOpacity>
      </View>
    </ScrollView>
  </KeyboardAvoidingView>;
}

export const formStyles = StyleSheet.create({
  // Same palette as the sign-in screen and the web dashboard (Tailwind sky / slate).
  container: { flexGrow: 1, backgroundColor: '#f5f7fa', paddingHorizontal: 22, paddingBottom: 32 },
  card: { backgroundColor: '#fff', borderRadius: 24, borderWidth: 1, borderColor: '#e2e8f0', padding: 22, shadowColor: '#94a3b8', shadowOffset: { width: 0, height: 14 }, shadowOpacity: 0.22, shadowRadius: 24, elevation: 6 },
  title: { color: '#0f172a', fontSize: 24, fontWeight: '700', letterSpacing: -0.5 },
  subtitle: { color: '#475569', fontSize: 14, lineHeight: 21, marginTop: 8, marginBottom: 22 },
  label: { fontSize: 12, color: '#334155', fontWeight: '700', letterSpacing: 1.8, marginBottom: 8 },
  input: { backgroundColor: '#fff', borderWidth: 1, borderColor: '#e2e8f0', borderRadius: 14, minHeight: 54, paddingHorizontal: 16, paddingVertical: 13, color: '#0f172a', fontSize: 16, marginBottom: 16 },
  error: { color: '#b91c1c', fontSize: 13, lineHeight: 19, marginBottom: 12, backgroundColor: '#fef2f2', borderWidth: 1, borderColor: '#fecaca', padding: 12, borderRadius: 12 },
  success: { color: '#166534', fontSize: 13, lineHeight: 19, marginBottom: 12, backgroundColor: '#ecfdf5', borderWidth: 1, borderColor: '#a7f3d0', padding: 12, borderRadius: 12 },
  btn: { backgroundColor: '#0284c7', borderRadius: 14, paddingVertical: 16, alignItems: 'center', marginTop: 4, shadowColor: '#0284c7', shadowOffset: { width: 0, height: 8 }, shadowOpacity: 0.3, shadowRadius: 14, elevation: 5 },
  btnText: { color: '#fff', fontWeight: '700', fontSize: 16 },
  back: { paddingVertical: 8, marginBottom: 14 },
  backText: { color: '#0369a1', fontSize: 15, fontWeight: '600' },
});
const styles = formStyles;
