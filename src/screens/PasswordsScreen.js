import React, { useCallback, useEffect, useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ScrollView,
  Modal,
  ActivityIndicator,
  StyleSheet,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Clipboard from 'expo-clipboard';
import {
  listPasswords,
  createPassword,
  updatePassword,
  deletePassword,
} from '../services/api';

export default function PasswordsScreen({
  theme,
  encryptionKeys,
  onGenerateKey,
  onOpenEncryptionModal,
  onToast,
}) {
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState('all');
  const [passwords, setPasswords] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [revealed, setRevealed] = useState({});

  const [formVisible, setFormVisible] = useState(false);
  const [saving, setSaving] = useState(false);
  const [editingPw, setEditingPw] = useState(null);
  const [formType, setFormType] = useState('personal');
  const [formName, setFormName] = useState('');
  const [formWebsite, setFormWebsite] = useState('');
  const [formLoginId, setFormLoginId] = useState('');
  const [formPassword, setFormPassword] = useState('');

  const loadPasswords = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await listPasswords({
        search: search.trim() || undefined,
        type: typeFilter !== 'all' ? typeFilter : undefined,
        page: 1,
        size: 50,
      });
      const items = res?.data || res?.rows || res || [];
      setPasswords(Array.isArray(items) ? items : []);
    } catch (err) {
      setError(err?.message || 'Failed to load passwords.');
    } finally {
      setLoading(false);
    }
  }, [search, typeFilter]);

  useEffect(() => {
    loadPasswords();
  }, [loadPasswords]);

  const openAdd = () => {
    setEditingPw(null);
    setFormType('personal');
    setFormName('');
    setFormWebsite('');
    setFormLoginId('');
    setFormPassword('');
    setFormVisible(true);
  };

  const openEdit = (item) => {
    setEditingPw(item);
    setFormType(item.type || 'personal');
    setFormName(item.name || '');
    setFormWebsite(item.website || '');
    setFormLoginId(item.loginId || item.username || item.user_id || (item._id ? item.id : '') || '');
    setFormPassword(item.password || '');
    setFormVisible(true);
  };

  const submitForm = async () => {
    if (!formName.trim() || !formLoginId.trim() || !formPassword) return;
    setSaving(true);
    try {
      const payload = {
        type: formType,
        name: formName.trim(),
        website: formWebsite.trim(),
        id: formLoginId.trim(),
        password: formPassword,
      };
      if (editingPw) {
        await updatePassword(editingPw._id ||editingPw.id, payload);
        onToast('Password updated');
      } else {
        await createPassword(payload);
        onToast('Password saved');
      }
      setFormVisible(false);
      loadPasswords();
    } catch (err) {
      setError(err?.message || 'Failed to save password.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id) => {
    try {
      await deletePassword(id);
      onToast('Password deleted');
      loadPasswords();
    } catch (err) {
      setError(err?.message || 'Failed to delete password.');
    }
  };

  const copyPassword = async (pw) => {
    await Clipboard.setStringAsync(String(pw || ''));
    onToast('Password copied to clipboard');
  };

  return (
    <View style={{ flex: 1 }}>
      <ScrollView contentContainerStyle={styles.container} showsVerticalScrollIndicator={false}>
        {!encryptionKeys ? (
          <View style={[styles.bannerCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
            <View style={{ flex: 1 }}>
              <Text style={{ fontSize: 12, fontWeight: '700', color: theme.text }}>Vault Key</Text>
              <Text style={{ fontSize: 11, color: theme.muted, marginTop: 2 }}>
                Generate or import JSON key.
              </Text>
            </View>
            <View style={{ flexDirection: 'row', gap: 6 }}>
              <TouchableOpacity
                onPress={onOpenEncryptionModal}
                style={[styles.smallBtn, { backgroundColor: theme.surface2, borderColor: theme.border, borderWidth: 1 }]}
              >
                <Text style={{ fontSize: 11, fontWeight: '600', color: theme.text }}>Import JSON</Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={onGenerateKey}
                style={[styles.smallBtn, { backgroundColor: theme.primary }]}
              >
                <Text style={{ fontSize: 11, fontWeight: '600', color: '#fff' }}>Generate</Text>
              </TouchableOpacity>
            </View>
          </View>
        ) : (
          <View style={[styles.activeBanner, { backgroundColor: theme.successBg }]}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flex: 1 }}>
              <Ionicons name="shield-checkmark" size={16} color={theme.success} />
              <Text style={{ fontSize: 12, color: theme.success, flex: 1 }} numberOfLines={1}>
                {encryptionKeys.status}
              </Text>
            </View>
            <TouchableOpacity onPress={onOpenEncryptionModal}>
              <Text style={{ fontSize: 11, fontWeight: '700', color: theme.success, textDecorationLine: 'underline' }}>
                Manage
              </Text>
            </TouchableOpacity>
          </View>
        )}

        {error ? (
          <View style={[styles.errorCard, { backgroundColor: theme.dangerBg }]}>
            <Text style={{ color: theme.danger, fontSize: 12, flex: 1 }}>{error}</Text>
            <TouchableOpacity onPress={loadPasswords}>
              <Text style={{ color: theme.danger, fontSize: 12, fontWeight: '700' }}>Retry</Text>
            </TouchableOpacity>
          </View>
        ) : null}

        <View style={[styles.searchBox, { backgroundColor: theme.surface, borderColor: theme.border }]}>
          <Ionicons name="search" size={16} color={theme.muted} />
          <TextInput
            value={search}
            onChangeText={setSearch}
            placeholder="Search site, name, or login ID..."
            placeholderTextColor={theme.placeholder}
            style={[styles.searchInput, { color: theme.text }]}
          />
        </View>

        <View style={styles.chipRow}>
          {['all', 'personal', 'work'].map((t) => {
            const active = typeFilter === t;
            return (
              <TouchableOpacity
                key={t}
                onPress={() => setTypeFilter(t)}
                style={[
                  styles.chip,
                  { backgroundColor: active ? theme.primary : theme.surface, borderColor: active ? theme.primary : theme.border },
                ]}
              >
                <Text style={{ fontSize: 12, fontWeight: '600', color: active ? '#fff' : theme.muted, textTransform: 'capitalize' }}>
                  {t}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        {loading ? (
          <ActivityIndicator style={{ marginTop: 28 }} color={theme.primary} />
        ) : passwords.length === 0 ? (
          <View style={[styles.emptyCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
            <Text style={{ color: theme.muted, fontSize: 13 }}>No passwords found.</Text>
          </View>
        ) : (
          passwords.map((item) => {
            const itemId = item._id || item.id;
            const isRev = !!revealed[itemId];
            const loginDisplay = item.loginId || item.username || item.user_id|| (item._id ? item.id : '') || '';
            return (
              <View key={itemId} style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}>
                <View style={styles.cardTop}>
                  <View style={{ flex: 1 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                      <Text style={[styles.name, { color: theme.text }]}>{item.name}</Text>
                      <View style={[styles.badge, { backgroundColor: theme.primaryTint }]}>
                        <Text style={{ fontSize: 10, fontWeight: '600', color: theme.primary, textTransform: 'capitalize' }}>
                          {item.type}
                        </Text>
                      </View>
                    </View>
                    <Text style={[styles.loginId, { color: theme.muted }]}>{loginDisplay}</Text>
                  </View>
                  <View style={{ flexDirection: 'row', gap: 8 }}>
                    <TouchableOpacity onPress={() => openEdit(item)} style={styles.iconAction}>
                      <Ionicons name="pencil" size={15} color={theme.muted} />
                    </TouchableOpacity>
                    <TouchableOpacity onPress={() => handleDelete(itemId)} style={styles.iconAction}>
                      <Ionicons name="trash-outline" size={15} color={theme.danger} />
                    </TouchableOpacity>
                  </View>
                </View>

                <View style={[styles.secretRow, { backgroundColor: theme.surface2, borderColor: theme.border }]}>
                  <Text style={[styles.secretText, { color: theme.text }]} numberOfLines={1}>
                    {isRev ? item.password : '••••••••••••'}
                  </Text>
                  <View style={{ flexDirection: 'row', gap: 10 }}>
                    <TouchableOpacity onPress={() => setRevealed((r) => ({ ...r, [itemId]: !r[itemId] }))}>
                      <Ionicons name={isRev ? 'eye-off-outline' : 'eye-outline'} size={17} color={theme.muted} />
                    </TouchableOpacity>
                    <TouchableOpacity onPress={() => copyPassword(item.password)}>
                      <Ionicons name="copy-outline" size={17} color={theme.primary} />
                    </TouchableOpacity>
                  </View>
                </View>
              </View>
            );
          })
        )}
      </ScrollView>

      <TouchableOpacity onPress={openAdd} style={[styles.fab, { backgroundColor: theme.primary }]}>
        <Ionicons name="add" size={24} color="#ffffff" />
      </TouchableOpacity>

      <Modal visible={formVisible} animationType="slide" transparent>
        <View style={styles.modalOverlay}>
          <View style={[styles.modalSheet, { backgroundColor: theme.surface, borderColor: theme.border }]}>
            <View style={[styles.modalHeader, { borderBottomColor: theme.border }]}>
              <Text style={[styles.modalTitle, { color: theme.text }]}>
                {editingPw ? 'Edit Password' : 'New Password'}
              </Text>
              <TouchableOpacity onPress={() => setFormVisible(false)}>
                <Ionicons name="close" size={22} color={theme.muted} />
              </TouchableOpacity>
            </View>
            <ScrollView contentContainerStyle={styles.modalBody}>
              <Text style={[styles.fieldLabel, { color: theme.muted }]}>Type</Text>
              <View style={styles.chipRow}>
                {['personal', 'work'].map((t) => (
                  <TouchableOpacity
                    key={t}
                    onPress={() => setFormType(t)}
                    style={[styles.chip, { backgroundColor: formType === t ? theme.primary : theme.surface2, borderColor: theme.border }]}
                  >
                    <Text style={{ fontSize: 12, fontWeight: '600', color: formType === t ? '#fff' : theme.text, textTransform: 'capitalize' }}>{t}</Text>
                  </TouchableOpacity>
                ))}
              </View>

              <Text style={[styles.fieldLabel, { color: theme.muted }]}>Name</Text>
              <TextInput
                value={formName}
                onChangeText={setFormName}
                placeholder="e.g. GitHub"
                placeholderTextColor={theme.placeholder}
                style={[styles.input, { backgroundColor: theme.surface2, borderColor: theme.border, color: theme.text }]}
              />

              <Text style={[styles.fieldLabel, { color: theme.muted }]}>Website</Text>
              <TextInput
                value={formWebsite}
                onChangeText={setFormWebsite}
                placeholder="https://example.com"
                placeholderTextColor={theme.placeholder}
                autoCapitalize="none"
                style={[styles.input, { backgroundColor: theme.surface2, borderColor: theme.border, color: theme.text }]}
              />

              <Text style={[styles.fieldLabel, { color: theme.muted }]}>Login ID</Text>
              <TextInput
                value={formLoginId}
                onChangeText={setFormLoginId}
                placeholder="username or email"
                placeholderTextColor={theme.placeholder}
                autoCapitalize="none"
                style={[styles.input, { backgroundColor: theme.surface2, borderColor: theme.border, color: theme.text }]}
              />

              <Text style={[styles.fieldLabel, { color: theme.muted }]}>Password</Text>
              <TextInput
                value={formPassword}
                onChangeText={setFormPassword}
                placeholder="Strong password"
                placeholderTextColor={theme.placeholder}
                style={[styles.input, { backgroundColor: theme.surface2, borderColor: theme.border, color: theme.text }]}
              />

              <TouchableOpacity
                onPress={submitForm}
                disabled={saving}
                style={[styles.submitBtn, { backgroundColor: theme.primary, opacity: saving ? 0.7 : 1 }]}
              >
                {saving ? <ActivityIndicator color="#fff" /> : <Text style={styles.submitText}>{editingPw ? 'Save Password' : 'Add Password'}</Text>}
              </TouchableOpacity>
            </ScrollView>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { padding: 16, paddingBottom: 100, gap: 12 },
  bannerCard: { flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: 14, borderWidth: 1, padding: 12 },
  activeBanner: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderRadius: 12, paddingHorizontal: 12, paddingVertical: 10, gap: 8 },
  errorCard: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, borderRadius: 12 },
  emptyCard: { borderRadius: 14, borderWidth: 1, padding: 24, alignItems: 'center' },
  smallBtn: { paddingHorizontal: 10, paddingVertical: 7, borderRadius: 8 },
  searchBox: { flexDirection: 'row', alignItems: 'center', gap: 8, borderWidth: 1, borderRadius: 10, paddingHorizontal: 12, height: 42 },
  searchInput: { flex: 1, fontSize: 13 },
  chipRow: { flexDirection: 'row', gap: 8 },
  chip: { paddingHorizontal: 14, paddingVertical: 7, borderRadius: 10, borderWidth: 1 },
  card: { borderRadius: 14, borderWidth: 1, padding: 14, gap: 10 },
  cardTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  name: { fontSize: 14, fontWeight: '600' },
  badge: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: 6 },
  loginId: { fontSize: 12, marginTop: 3 },
  iconAction: { padding: 4 },
  secretRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 12, paddingVertical: 9, borderRadius: 10, borderWidth: 1 },
  secretText: { fontSize: 12, fontFamily: 'monospace', flex: 1, marginRight: 10 },
  fab: { position: 'absolute', right: 16, bottom: 86, width: 52, height: 52, borderRadius: 16, alignItems: 'center', justifyContent: 'center', elevation: 6 },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(13,21,40,0.55)', justifyContent: 'flex-end' },
  modalSheet: { borderTopLeftRadius: 22, borderTopRightRadius: 22, borderWidth: 1, maxHeight: '88%' },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 16, borderBottomWidth: 1 },
  modalTitle: { fontSize: 16, fontWeight: '700' },
  modalBody: { padding: 16, paddingBottom: 32, gap: 6 },
  fieldLabel: { fontSize: 11, fontWeight: '600', marginTop: 6, marginBottom: 4 },
  input: { height: 42, borderWidth: 1, borderRadius: 9, paddingHorizontal: 12, fontSize: 13 },
  submitBtn: { height: 44, borderRadius: 10, alignItems: 'center', justifyContent: 'center', marginTop: 16 },
  submitText: { color: '#fff', fontSize: 13, fontWeight: '600' },
});
