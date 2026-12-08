import { useState } from 'react';
import {
  ActivityIndicator, KeyboardAvoidingView, Platform, ScrollView, Text, TextInput, TouchableOpacity, View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuth } from '../context/AuthContext';
import { changePassword } from '../utils/api';
import { formStyles as styles } from './ForgotPasswordScreen';

function problemsWith(password) {
  const problems = [];
  if (password.length < 8) problems.push('at least 8 characters');
  if (!/[A-Za-z]/.test(password)) problems.push('a letter');
  if (!/\d/.test(password)) problems.push('a number');
  return problems;
}

/**
 * Shown instead of the app while the account still uses the temporary password
 * emailed by the provider. The rest of the app stays locked until this succeeds.
 */
export default function ChangePasswordScreen() {
  const insets = useSafeAreaInsets();
  const { user, refreshUser, logout } = useAuth();
  const [form, setForm] = useState({ current: '', next: '', confirm: '' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const set = (key) => (value) => setForm((current) => ({ ...current, [key]: value }));

  const submit = async () => {
    setError('');
    const problems = problemsWith(form.next);
    if (!form.current) return setError('Enter the temporary password from your email.');
    if (problems.length) return setError(`Your new password needs ${problems.join(', ')}.`);
    if (form.next !== form.confirm) return setError('The new passwords do not match.');
    setBusy(true);
    try {
      await changePassword(form.current, form.next);
      await refreshUser(); // clears must_change_password and unlocks the app
    } catch (err) {
      const detail = err?.response?.data?.detail;
      setError(typeof detail === 'string' ? detail : 'Could not change your password. Try again.');
      setBusy(false);
    }
  };

  const field = (key, label, autoComplete) => <View key={key}>
    <Text style={styles.label}>{label}</Text>
    <TextInput style={styles.input} secureTextEntry autoCapitalize="none" autoComplete={autoComplete}
      value={form[key]} onChangeText={set(key)} placeholder="••••••••" placeholderTextColor="#9aaaba" />
  </View>;

  return <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
    <ScrollView contentContainerStyle={[styles.container, { paddingTop: Math.max(insets.top, 24) + 16 }]} keyboardShouldPersistTaps="handled">
      <View style={styles.card}>
        <Text style={styles.title}>Create your new password</Text>
        <Text style={styles.subtitle}>
          Welcome{user?.full_name ? `, ${user.full_name.split(' ')[0]}` : ''}! For your security, replace the temporary
          password from your email before using BreathDx. Use at least 8 characters with a letter and a number.
        </Text>
        {field('current', 'TEMPORARY PASSWORD', 'current-password')}
        {field('next', 'NEW PASSWORD', 'new-password')}
        {field('confirm', 'CONFIRM NEW PASSWORD', 'new-password')}
        {error ? <Text style={styles.error}>{error}</Text> : null}
        <TouchableOpacity accessibilityRole="button" style={styles.btn} onPress={submit} disabled={busy}>
          {busy ? <ActivityIndicator color="#fff" /> : <Text style={styles.btnText}>Save and continue</Text>}
        </TouchableOpacity>
        <TouchableOpacity accessibilityRole="button" onPress={logout} style={[styles.back, { alignItems: 'center', marginTop: 12 }]}>
          <Text style={styles.backText}>Sign out</Text>
        </TouchableOpacity>
      </View>
    </ScrollView>
  </KeyboardAvoidingView>;
}
