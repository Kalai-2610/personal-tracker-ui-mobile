import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  KeyboardAvoidingView,
  Platform,
  ActivityIndicator,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { signIn, setApiBaseUrl, hasSavedApiBaseUrl } from '../services/api';

export default function LoginScreen({ theme, initialApiUrl, onToggleTheme, onSignIn }) {
  const [apiUrl, setApiUrl] = useState(initialApiUrl || '');
  const [needsApiUrl, setNeedsApiUrl] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const userId = data?.userId || null;
  const userObj = data?.user
    ? { ...data.user, userId }
    : {
      userId,
      name: trimmed === 'Administrator' ? 'Administrator' : trimmed.split('@')[0],
      email: trimmed,
      isSystem: trimmed === 'Administrator',
    };
  onSignIn(userObj);

  useEffect(() => {
    hasSavedApiBaseUrl().then((exists) => {
      setNeedsApiUrl(!exists);
    });
  }, []);

  const handleSubmit = async () => {
    const trimmed = email.trim();
    const isEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed);
    if (trimmed !== 'Administrator' && !isEmail) {
      setError('Enter a valid email address or "Administrator".');
      return;
    }
    if (!password) {
      setError('Password is required.');
      return;
    }
    if (needsApiUrl && !/^https?:\/\//i.test(apiUrl.trim())) {
      setError('Enter a valid API Base URL starting with http:// or https://');
      return;
    }
    setError('');
    setLoading(true);
    try {
      if (needsApiUrl) {
        await setApiBaseUrl(apiUrl);
      }
      const data = await signIn(trimmed, password);
      setNeedsApiUrl(false);
      const userObj = data?.user || {
        id: data?.userId,
        name: data?.user_name || (trimmed === 'Administrator' ? 'Administrator' : trimmed.split('@')[0]),
        email: trimmed,
        isSystem: Boolean(data?.isSystem ?? trimmed === 'Administrator'),
        expireOn: data?._expire_on || null,
      };
      onSignIn(userObj);
    } catch (err) {
      setError(err?.message || 'Unable to sign in. Check your credentials and API URL.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={[styles.container, { backgroundColor: theme.bg }]}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <TouchableOpacity
        onPress={onToggleTheme}
        style={[styles.themeBtn, { backgroundColor: theme.surface, borderColor: theme.border }]}
        accessibilityLabel="Toggle theme"
      >
        <Ionicons name={theme.mode === 'dark' ? 'sunny' : 'moon'} size={18} color={theme.text} />
      </TouchableOpacity>

      <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}>
        <View style={styles.header}>
          <View style={[styles.brandMark, { backgroundColor: theme.primary }]}>
            <Ionicons name="wallet" size={20} color="#ffffff" />
          </View>
          <Text style={[styles.title, { color: theme.text }]}>Personal Tracker</Text>
          <Text style={[styles.subtitle, { color: theme.muted }]}>Sign in to your account</Text>
        </View>

        <View style={styles.field}>
          <Text style={[styles.label, { color: theme.text }]}>Email</Text>
          <TextInput
            value={email}
            onChangeText={setEmail}
            placeholder="name@example.com"
            placeholderTextColor={theme.placeholder}
            autoCapitalize="none"
            keyboardType="email-address"
            style={[styles.input, { backgroundColor: theme.surface2, borderColor: theme.border, color: theme.text }]}
          />
        </View>

        <View style={styles.field}>
          <Text style={[styles.label, { color: theme.text }]}>Password</Text>
          <View style={styles.pwRow}>
            <TextInput
              value={password}
              onChangeText={setPassword}
              placeholder="Enter your password"
              placeholderTextColor={theme.placeholder}
              secureTextEntry={!showPassword}
              style={[
                styles.input,
                { flex: 1, paddingRight: 42, backgroundColor: theme.surface2, borderColor: theme.border, color: theme.text },
              ]}
            />
            <TouchableOpacity onPress={() => setShowPassword((v) => !v)} style={styles.eyeBtn}>
              <Ionicons name={showPassword ? 'eye-off' : 'eye'} size={18} color={theme.muted} />
            </TouchableOpacity>
          </View>
        </View>

        {needsApiUrl && (
          <View style={styles.field}>
            <Text style={[styles.label, { color: theme.muted }]}>API Base URL</Text>
            <TextInput
              value={apiUrl}
              onChangeText={setApiUrl}
              placeholder="https://your-api-domain.com"
              placeholderTextColor={theme.placeholder}
              autoCapitalize="none"
              autoCorrect={false}
              keyboardType="url"
              style={[styles.input, { backgroundColor: theme.surface2, borderColor: theme.border, color: theme.text }]}
            />
          </View>
        )}

        {error ? (
          <View style={[styles.errorBox, { backgroundColor: theme.dangerBg }]}>
            <Text style={{ color: theme.danger, fontSize: 12 }}>{error}</Text>
          </View>
        ) : null}

        <TouchableOpacity
          onPress={handleSubmit}
          disabled={loading}
          style={[styles.primaryBtn, { backgroundColor: theme.primary, opacity: loading ? 0.7 : 1 }]}
        >
          {loading ? (
            <ActivityIndicator color="#ffffff" />
          ) : (
            <Text style={styles.primaryBtnText}>Sign In</Text>
          )}
        </TouchableOpacity>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, justifyContent: 'center', padding: 20 },
  themeBtn: {
    position: 'absolute',
    top: 52,
    right: 20,
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 10,
  },
  card: {
    borderRadius: 22,
    borderWidth: 1,
    padding: 28,
    shadowColor: '#121f38',
    shadowOpacity: 0.08,
    shadowRadius: 20,
    shadowOffset: { width: 0, height: 10 },
    elevation: 4,
  },
  header: { alignItems: 'center', marginBottom: 24 },
  brandMark: { width: 42, height: 42, borderRadius: 10, alignItems: 'center', justifyContent: 'center', marginBottom: 12 },
  title: { fontSize: 26, fontWeight: '700', letterSpacing: -0.6 },
  subtitle: { fontSize: 13, marginTop: 4 },
  field: { marginBottom: 16 },
  label: { fontSize: 13, fontWeight: '500', marginBottom: 8 },
  input: { height: 44, borderWidth: 1, borderRadius: 9, paddingHorizontal: 13, fontSize: 13 },
  pwRow: { position: 'relative', flexDirection: 'row', alignItems: 'center' },
  eyeBtn: { position: 'absolute', right: 12, padding: 4 },
  errorBox: { padding: 10, borderRadius: 8, marginBottom: 12 },
  primaryBtn: { height: 44, borderRadius: 10, alignItems: 'center', justifyContent: 'center', marginTop: 4 },
  primaryBtnText: { color: '#ffffff', fontSize: 15, fontWeight: '600' },
});