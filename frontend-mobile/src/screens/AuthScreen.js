import { useState } from 'react';
import {
  View, Text, TextInput, TouchableOpacity, Image,
  StyleSheet, ScrollView, KeyboardAvoidingView, Platform, ActivityIndicator, useWindowDimensions
} from 'react-native';
import { useAuth } from '../context/AuthContext';
import { API_BASE_URL } from '../utils/api';
import { getApiSetupHint } from '../utils/apiBaseUrl';

// Same palette as the web sign-in page (Tailwind sky / slate).
const C = {
  page: '#f5f7fa',
  ink: '#0f172a',
  text: '#475569',
  muted: '#64748b',
  line: '#e2e8f0',
  brand: '#0284c7',
  brandDark: '#0369a1',
  placeholder: '#94a3b8',
};

const HIGHLIGHTS = [
  { title: 'Safe', text: 'Non-invasive', icon: '+', bg: '#e0f2fe', fg: '#0369a1' },
  { title: 'Real-time', text: 'Live results', icon: '○', bg: '#d1fae5', fg: '#047857' },
  { title: 'Track', text: 'Your trends', icon: '⌃', bg: '#e0e7ff', fg: '#4338ca' },
];

function formatAuthError(err) {
  if (err.message === 'Invalid response from server') {
    return 'Login succeeded but server response was unexpected. Check backend is running.';
  }
  const detail = err.response?.data?.detail;
  if (Array.isArray(detail)) {
    return detail.map((e) => e.msg).join(', ');
  }
  if (typeof detail === 'string') {
    return detail;
  }
  if (!err.response) {
    return `Cannot reach the server at ${API_BASE_URL}. ${getApiSetupHint()}`;
  }
  return 'Something went wrong. Try again.';
}

export default function AuthScreen({ navigation }) {
  const { height, width } = useWindowDimensions();
  const compact = height < 740;
  const narrow = width < 380;
  const [form, setForm] = useState({ email: '', password: '' });
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const { login } = useAuth();

  const handle = (key, val) => setForm({ ...form, [key]: val });

  const submit = async () => {
    setError('');
    if (!form.email || !form.password) {
      setError('Email and password are required.');
      return;
    }
    setLoading(true);
    try {
      await login(form.email, form.password);
    } catch (err) {
      setError(formatAuthError(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView style={styles.flex} contentContainerStyle={[styles.container, compact && styles.containerCompact]}
        keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag">
        <View style={styles.brandRow}>
          <Image source={require('../../assets/breathdx-logo.png')} style={styles.logo}
            accessibilityLabel="BreathDx logo" resizeMode="contain" />
          <View>
            <Text style={styles.brandName}>BreathDx</Text>
            <Text style={styles.brandSub}>HEALTH MONITORING SYSTEM</Text>
          </View>
        </View>

        <View style={[styles.intro, compact && styles.introCompact]}>
          <Text style={styles.eyebrow}>BREATHE TODAY,</Text>
          <Text style={[styles.headline, compact && styles.headlineCompact]} accessibilityRole="header">
            A <Text style={styles.headlineAccent}>Healthier</Text>{'\n'}Tomorrow
          </Text>
          <Text style={styles.tagline}>Non-invasive diabetes monitoring using breath analysis for a healthier you.</Text>
        </View>

        <View style={styles.highlights}>
          {HIGHLIGHTS.map((item) => (
            <View key={item.title} style={[styles.highlight, narrow && styles.highlightNarrow]}>
              <View style={[styles.highlightIcon, { backgroundColor: item.bg }]}>
                <Text style={[styles.highlightIconText, { color: item.fg }]} accessibilityElementsHidden importantForAccessibility="no">{item.icon}</Text>
              </View>
              <View style={[styles.flexShrink, narrow && styles.centerText]}>
                <Text style={[styles.highlightTitle, narrow && styles.centerText]}>{item.title}</Text>
                <Text style={[styles.highlightText, narrow && styles.centerText]} numberOfLines={1}>{item.text}</Text>
              </View>
            </View>
          ))}
        </View>

        <View style={styles.card}>
          <Text style={styles.cardEyebrow}>PATIENT PORTAL</Text>
          <Text style={styles.cardTitle}>Sign in to your account</Text>
          <Text style={styles.cardSubtitle}>View your breath scan results, trends and health tips.</Text>

          <Text style={styles.label} nativeID="email-label">EMAIL</Text>
          <TextInput
            style={styles.input}
            placeholder="patient@email.com"
            placeholderTextColor={C.placeholder}
            keyboardType="email-address"
            autoCapitalize="none"
            autoComplete="email"
            textContentType="emailAddress"
            accessibilityLabelledBy="email-label"
            value={form.email}
            onChangeText={(v) => handle('email', v)}
          />

          <Text style={[styles.label, styles.labelSpaced]} nativeID="password-label">PASSWORD</Text>
          <View style={styles.passwordWrap}>
            <TextInput
              style={[styles.input, styles.passwordInput]}
              placeholder="••••••••"
              placeholderTextColor={C.placeholder}
              secureTextEntry={!showPassword}
              autoComplete="password"
              textContentType="password"
              accessibilityLabelledBy="password-label"
              value={form.password}
              onChangeText={(v) => handle('password', v)}
              onSubmitEditing={submit}
              returnKeyType="go"
            />
            <TouchableOpacity style={styles.showBtn} onPress={() => setShowPassword(!showPassword)}
              accessibilityRole="button" accessibilityLabel={showPassword ? 'Hide password' : 'Show password'}>
              <Text style={styles.showText}>{showPassword ? 'Hide' : 'Show'}</Text>
            </TouchableOpacity>
          </View>
          <TouchableOpacity accessibilityRole="link" onPress={() => navigation.navigate('ForgotPassword')} style={styles.forgot}>
            <Text style={styles.forgotText}>Forgot password?</Text>
          </TouchableOpacity>

          {error ? <Text style={styles.error} accessibilityRole="alert">{error}</Text> : null}

          <TouchableOpacity accessibilityRole="button" accessibilityLabel="Login as Patient"
            style={[styles.btn, loading && styles.btnDisabled]} onPress={submit} disabled={loading}>
            {loading ? <ActivityIndicator color="#fff" /> : <Text style={styles.btnText}>Login as Patient</Text>}
          </TouchableOpacity>

          <View style={styles.note}>
            <Text style={styles.noteIcon} accessibilityElementsHidden importantForAccessibility="no">i</Text>
            <Text style={styles.noteText}>
              Patient accounts are created by your healthcare provider. Sign in with the temporary password emailed to you; you will be asked to set your own password.
            </Text>
          </View>
        </View>

        <Text style={styles.footer}>For monitoring purposes only; not a medical diagnosis.</Text>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, backgroundColor: C.page },
  flexShrink: { flexShrink: 1 },
  container: { flexGrow: 1, paddingHorizontal: 22, paddingTop: 34, paddingBottom: 28 },
  containerCompact: { paddingTop: 22 },

  brandRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  logo: { width: 48, height: 48, borderRadius: 16 },
  brandName: { fontSize: 20, fontWeight: '700', color: C.ink, letterSpacing: -0.3 },
  brandSub: { fontSize: 10, fontWeight: '700', color: C.muted, letterSpacing: 2.4, marginTop: 1 },

  intro: { marginTop: 34 },
  introCompact: { marginTop: 22 },
  eyebrow: { fontSize: 12, fontWeight: '700', color: C.brandDark, letterSpacing: 3.6 },
  headline: { fontSize: 40, lineHeight: 43, fontWeight: '800', color: C.ink, letterSpacing: -1, marginTop: 10 },
  headlineCompact: { fontSize: 34, lineHeight: 37 },
  headlineAccent: { color: C.brandDark },
  tagline: { fontSize: 15, lineHeight: 23, color: C.text, marginTop: 12 },

  highlights: { flexDirection: 'row', gap: 10, marginTop: 20, marginBottom: 22 },
  highlight: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8 },
  highlightNarrow: { flexDirection: 'column', gap: 6 },
  centerText: { alignItems: 'center', textAlign: 'center' },
  highlightIcon: { width: 34, height: 34, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  highlightIconText: { fontSize: 15, fontWeight: '800' },
  highlightTitle: { fontSize: 13, fontWeight: '700', color: C.ink },
  highlightText: { fontSize: 11, color: C.text },

  card: {
    backgroundColor: '#fff', borderRadius: 24, borderWidth: 1, borderColor: C.line, padding: 22,
    shadowColor: '#94a3b8', shadowOffset: { width: 0, height: 14 }, shadowOpacity: 0.22, shadowRadius: 24, elevation: 6,
  },
  cardEyebrow: { fontSize: 11, fontWeight: '700', color: C.brandDark, letterSpacing: 2.6 },
  cardTitle: { fontSize: 23, fontWeight: '700', color: C.ink, letterSpacing: -0.5, marginTop: 8 },
  cardSubtitle: { fontSize: 14, lineHeight: 20, color: C.text, marginTop: 6, marginBottom: 20 },

  label: { fontSize: 12, fontWeight: '700', color: '#334155', letterSpacing: 1.8, marginBottom: 8 },
  labelSpaced: { marginTop: 16 },
  input: {
    backgroundColor: '#fff', borderWidth: 1, borderColor: C.line, borderRadius: 14, minHeight: 54,
    paddingHorizontal: 16, paddingVertical: 13, color: C.ink, fontSize: 16,
  },
  passwordWrap: { position: 'relative', justifyContent: 'center' },
  passwordInput: { paddingRight: 72 },
  showBtn: { position: 'absolute', right: 0, top: 0, bottom: 0, paddingHorizontal: 16, justifyContent: 'center' },
  showText: { fontSize: 13, fontWeight: '600', color: C.muted },
  forgot: { alignSelf: 'flex-start', paddingVertical: 10 },
  forgotText: { color: C.brandDark, fontSize: 13, fontWeight: '600' },

  error: { color: '#b91c1c', fontSize: 13, lineHeight: 19, marginBottom: 12, backgroundColor: '#fef2f2', borderWidth: 1, borderColor: '#fecaca', padding: 12, borderRadius: 12 },
  btn: {
    backgroundColor: C.brand, borderRadius: 14, paddingVertical: 16, alignItems: 'center', marginTop: 6,
    shadowColor: C.brand, shadowOffset: { width: 0, height: 8 }, shadowOpacity: 0.3, shadowRadius: 14, elevation: 5,
  },
  btnDisabled: { opacity: 0.6 },
  btnText: { color: '#fff', fontWeight: '700', fontSize: 16 },

  note: { flexDirection: 'row', gap: 10, marginTop: 18, backgroundColor: '#f0f9ff', borderRadius: 14, padding: 12 },
  noteIcon: { width: 20, height: 20, borderRadius: 10, backgroundColor: C.brandDark, color: '#fff', textAlign: 'center', fontSize: 12, fontWeight: '800', lineHeight: 20, overflow: 'hidden' },
  noteText: { flex: 1, fontSize: 12.5, lineHeight: 19, color: C.text },

  footer: { textAlign: 'center', fontSize: 12, color: C.muted, marginTop: 20 },
});
