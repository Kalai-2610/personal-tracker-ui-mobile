import React, { useCallback, useEffect, useMemo, useState } from 'react';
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
import { formatINR, formatDateShort } from '../utils/formatters';
import {
  listTransactions,
  createTransaction,
  updateTransaction,
  deleteTransaction,
  getTransactionsSummary,
  listLookups,
} from '../services/api';

const GROUP_OPTIONS = [
  { value: 'type_account', label: 'Type & Account' },
  { value: 'category', label: 'Category' },
  { value: 'sub_category', label: 'Sub-category' },
  { value: 'payment_mode', label: 'Payment Mode' },
  { value: 'month_type', label: 'Month & Type' },
  { value: 'month', label: 'Month' },
  { value: 'year_type', label: 'Year & Type' },
  { value: 'year', label: 'Year' },
  { value: 'type', label: 'Type' },
  { value: 'type_payment_mode', label: 'Type & Payment Mode' },
];

export default function TransactionsScreen({ theme, onToast }) {
  const [mode, setMode] = useState('list');
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState('');
  const [sortBy, setSortBy] = useState('date_desc');
  const [groupBy, setGroupBy] = useState('type_account');
  const [summaryType, setSummaryType] = useState('');

  const [transactions, setTransactions] = useState([]);
  const [summaryRows, setSummaryRows] = useState([]);
  const [lookups, setLookups] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [formVisible, setFormVisible] = useState(false);
  const [saving, setSaving] = useState(false);
  const [editingTx, setEditingTx] = useState(null);
  const [formDate, setFormDate] = useState('2026-12-12');
  const [formAmount, setFormAmount] = useState('');
  const [formDesc, setFormDesc] = useState('');
  const [formAccount, setFormAccount] = useState('');
  const [formType, setFormType] = useState('');
  const [formCategory, setFormCategory] = useState('');
  const [formSubCategory, setFormSubCategory] = useState('');
  const [formPaymentMode, setFormPaymentMode] = useState('');

  const loadLookups = useCallback(async () => {
    try {
      const res = await listLookups({ size: 200 });
      const items = res?.data || res?.rows || res || [];
      if (Array.isArray(items)) setLookups(items);
    } catch (_) {}
  }, []);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      if (mode === 'list') {
        const [sortField, sortDir] = sortBy === 'date_asc'
          ? ['date', 'asc']
          : sortBy === 'amount_desc'
          ? ['amount', 'desc']
          : sortBy === 'amount_asc'
          ? ['amount', 'asc']
          : ['date', 'desc'];

          const selectedTypeObj = typeFilter ? lookups.find((l) => l.type === 'type' && String(l.name).toLowerCase() === typeFilter.toLowerCase())  : null;
        const res = await listTransactions({
          search: search.trim() || undefined,
          type: selectedTypeObj ? (selectedTypeObj._id || selectedTypeObj.id) : undefined,
          sortBy: sortField,
          sortOrder: sortDir,
          page: 1,
          size: 50,
        });
        const items = res?.data || res?.rows || res || [];
        setTransactions(Array.isArray(items) ? items : []);
      } else {
        const res = await getTransactionsSummary({
          group_by: groupBy,
          type: summaryType || undefined,
        });
        const rows = res?.data || res?.rows || res || [];
        const normalized = (Array.isArray(rows) ? rows : []).map((r) => {
          const label =
            r.label ||
            [r.year, r.month, r.type, r.account, r.category, r.sub_category, r.payment_mode]
              .filter(Boolean)
              .join(' · ') ||
            'Summary';
          return {
            label,
            total: Number(r.total_amount ?? r.total ?? r.amount ?? 0),
            count: Number(r.count ?? r.transaction_count ?? 0),
          };
        });
        setSummaryRows(normalized);
      }
    } catch (err) {
      setError(err?.message || 'Failed to load transactions.');
    } finally {
      setLoading(false);
    }
  }, [mode, search, typeFilter, sortBy, groupBy, summaryType, lookups]);

  useEffect(() => {
    loadLookups();
  }, [loadLookups]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const accounts = useMemo(() => lookups.filter((l) => l.type === 'account'), [lookups]);
  const types = useMemo(() => lookups.filter((l) => l.type === 'type'), [lookups]);
  const paymentModes = useMemo(() => lookups.filter((l) => l.type === 'payment_mode'), [lookups]);

  const availableCategories = useMemo(() => {
    const typeObj = lookups.find((l) => l.type === 'type' && l.name === formType);
    const typeId = typeObj?._id || typeObj?.id;
    return lookups.filter((l) => l.type === 'category' && (!typeId || l.parent_id === typeId || l.parentId === typeId));
  }, [lookups, formType]);

  const availableSubCategories = useMemo(() => {
    const catObj = lookups.find((l) => l.type === 'category' && l.name === formCategory);
    const catId = catObj?._id || catObj?.id;
    return lookups.filter((l) => l.type === 'sub_category' && (!catId || l.parent_id === catId || l.parentId === catId));
  }, [lookups, formCategory]);

  const openAdd = () => {
    setEditingTx(null);
    setFormDate(new Date().toISOString().slice(0, 10));
    setFormAmount('');
    setFormDesc('');
    setFormAccount(accounts[0]?.name || '');
    setFormType(types[0]?.name || '');
    setFormCategory('');
    setFormSubCategory('');
    setFormPaymentMode(paymentModes[0]?.name || '');
    setFormVisible(true);
  };

  const openEdit = (tx) => {
    setEditingTx(tx);
    setFormDate(String(tx.date || '').slice(0, 10));
    setFormAmount(String(tx.amount || ''));
    setFormDesc(tx.description || '');
    setFormAccount(tx.account || '');
    setFormType(tx.type || '');
    setFormCategory(tx.category || '');
    setFormSubCategory(tx.sub_category || '');
    setFormPaymentMode(tx.payment_mode || '');
    setFormVisible(true);
  };

  const submitForm = async () => {
    if (!formDesc.trim() || !Number(formAmount)) return;
    setSaving(true);
    try {
      const findLookupId = (type, name) => {
        const match = lookups.find((l) => l.type === type && l.name === name);
        return match ? (match._id || match.id) : undefined;
      };
      const payload = {
        date: formDate,
        description: formDesc.trim(),
        account: findLookupId('account', formAccount),
        type: findLookupId('type', formType),
        category: formCategory ? findLookupId('category', formCategory) : undefined,
        sub_category: formSubCategory ? findLookupId('sub_category', formSubCategory) : undefined,
        payment_mode: formPaymentMode ? findLookupId('payment_mode', formPaymentMode) : undefined,
        amount: Number(formAmount),
      };
      if (editingTx) {
        await updateTransaction(editingTx._id || editingTx.id, payload);
        onToast('Transaction updated');
      } else {
        await createTransaction(payload);
        onToast('Transaction added');
      }
      setFormVisible(false);
      loadData();
    } catch (err) {
      setError(err?.message || 'Failed to save transaction.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id) => {
    try {
      await deleteTransaction(id);
      onToast('Transaction deleted');
      loadData();
    } catch (err) {
      setError(err?.message || 'Failed to delete transaction.');
    }
  };

  const maxSummaryTotal = summaryRows.length ? Math.max(...summaryRows.map((r) => r.total), 1) : 1;

  return (
    <View style={{ flex: 1 }}>
      <ScrollView contentContainerStyle={styles.container} showsVerticalScrollIndicator={false}>
        <View style={[styles.segment, { backgroundColor: theme.surface2, borderColor: theme.border }]}>
          {['list', 'summary'].map((m) => (
            <TouchableOpacity
              key={m}
              onPress={() => setMode(m)}
              style={[styles.segmentBtn, mode === m && { backgroundColor: theme.surface }]}
            >
              <Text style={{ fontSize: 12, fontWeight: '600', color: mode === m ? theme.text : theme.muted, textTransform: 'capitalize' }}>
                {m}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        {error ? (
          <View style={[styles.errorCard, { backgroundColor: theme.dangerBg }]}>
            <Text style={{ color: theme.danger, fontSize: 12, flex: 1 }}>{error}</Text>
            <TouchableOpacity onPress={loadData}>
              <Text style={{ color: theme.danger, fontSize: 12, fontWeight: '700' }}>Retry</Text>
            </TouchableOpacity>
          </View>
        ) : null}

        {mode === 'list' ? (
          <>
            <View style={[styles.searchBox, { backgroundColor: theme.surface, borderColor: theme.border }]}>
              <Ionicons name="search" size={16} color={theme.muted} />
              <TextInput
                value={search}
                onChangeText={setSearch}
                placeholder="Search description, category..."
                placeholderTextColor={theme.placeholder}
                style={[styles.searchInput, { color: theme.text }]}
              />
            </View>

            <View style={styles.filterRow}>
              <View style={styles.chipRow}>
                {['', 'Income', 'Expense'].map((t) => {
                  const active = typeFilter === t;
                  return (
                    <TouchableOpacity
                      key={t || 'all'}
                      onPress={() => setTypeFilter(t)}
                      style={[
                        styles.chip,
                        { backgroundColor: active ? theme.primary : theme.surface, borderColor: active ? theme.primary : theme.border },
                      ]}
                    >
                      <Text style={{ fontSize: 11, fontWeight: '600', color: active ? '#fff' : theme.muted }}>
                        {t || 'All'}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
              <TouchableOpacity
                onPress={() => setSortBy((s) => (s === 'date_desc' ? 'amount_desc' : s === 'amount_desc' ? 'amount_asc' : 'date_desc'))}
                style={styles.sortBtn}
              >
                <Ionicons name="swap-vertical" size={14} color={theme.primary} />
                <Text style={{ fontSize: 11, fontWeight: '600', color: theme.primary }}>
                  {sortBy === 'date_desc' ? 'Newest' : sortBy === 'amount_desc' ? 'High-Low' : 'Low-High'}
                </Text>
              </TouchableOpacity>
            </View>

            {loading ? (
              <ActivityIndicator style={{ marginTop: 28 }} color={theme.primary} />
            ) : transactions.length === 0 ? (
              <View style={[styles.emptyCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
                <Text style={{ color: theme.muted, fontSize: 13 }}>No transactions found.</Text>
              </View>
            ) : (
              transactions.map((tx) => {
                const txId = tx._id || tx.id;
                const isInc = String(tx.type).toLowerCase() === 'income';
                return (
                  <View key={txId} style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}>
                    <View style={styles.cardLeft}>
                      <View style={[styles.txIcon, { backgroundColor: isInc ? theme.successBg : theme.dangerBg }]}>
                        <Ionicons
                          name={isInc ? 'arrow-down-outline' : 'arrow-up-outline'}
                          size={16}
                          color={isInc ? theme.success : theme.danger}
                        />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={[styles.txTitle, { color: theme.text }]} numberOfLines={1}>
                          {tx.description}
                        </Text>
                        <Text style={[styles.txSub, { color: theme.muted }]} numberOfLines={1}>
                          {tx.category}{tx.sub_category ? ` › ${tx.sub_category}` : ''}
                        </Text>
                        <Text style={[styles.txMeta, { color: theme.muted }]}>
                          {tx.account} · {tx.payment_mode} · {formatDateShort(tx.date)}
                        </Text>
                      </View>
                    </View>
                    <View style={styles.cardRight}>
                      <Text style={[styles.txAmount, { color: isInc ? theme.success : theme.text }]}>
                        {isInc ? '+' : '-'}{formatINR(tx.amount)}
                      </Text>
                      <View style={styles.actionRow}>
                        <TouchableOpacity onPress={() => openEdit(tx)} style={styles.iconAction}>
                          <Ionicons name="pencil" size={14} color={theme.muted} />
                        </TouchableOpacity>
                        <TouchableOpacity onPress={() => handleDelete(txId)} style={styles.iconAction}>
                          <Ionicons name="trash-outline" size={14} color={theme.danger} />
                        </TouchableOpacity>
                      </View>
                    </View>
                  </View>
                );
              })
            )}
          </>
        ) : (
          <>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
              {GROUP_OPTIONS.map((opt) => {
                const active = groupBy === opt.value;
                return (
                  <TouchableOpacity
                    key={opt.value}
                    onPress={() => setGroupBy(opt.value)}
                    style={[
                      styles.chip,
                      { backgroundColor: active ? theme.primary : theme.surface, borderColor: active ? theme.primary : theme.border },
                    ]}
                  >
                    <Text style={{ fontSize: 11, fontWeight: '600', color: active ? '#fff' : theme.muted }}>
                      {opt.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>

            <View style={styles.chipRow}>
              {['', 'Income', 'Expense'].map((t) => {
                const active = summaryType === t;
                return (
                  <TouchableOpacity
                    key={t || 'all'}
                    onPress={() => setSummaryType(t)}
                    style={[
                      styles.chip,
                      { backgroundColor: active ? theme.primaryTint : theme.surface, borderColor: active ? theme.primary : theme.border },
                    ]}
                  >
                    <Text style={{ fontSize: 11, fontWeight: '600', color: active ? theme.primary : theme.muted }}>
                      {t || 'All Types'}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            {loading ? (
              <ActivityIndicator style={{ marginTop: 28 }} color={theme.primary} />
            ) : summaryRows.map((row) => {
              const pct = Math.max(6, Math.round((row.total / maxSummaryTotal) * 100));
              return (
                <View key={row.label} style={[styles.summaryCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
                  <View style={styles.summaryTop}>
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.txTitle, { color: theme.text }]}>{row.label}</Text>
                      <Text style={[styles.txSub, { color: theme.muted }]}>
                        {row.count} transaction{row.count === 1 ? '' : 's'}
                      </Text>
                    </View>
                    <Text style={[styles.txAmount, { color: theme.primary }]}>{formatINR(row.total)}</Text>
                  </View>
                  <View style={[styles.barTrack, { backgroundColor: theme.surface2 }]}>
                    <View style={[styles.barFill, { width: `${pct}%`, backgroundColor: theme.primary }]} />
                  </View>
                </View>
              );
            })}
          </>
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
                {editingTx ? 'Edit Transaction' : 'New Transaction'}
              </Text>
              <TouchableOpacity onPress={() => setFormVisible(false)}>
                <Ionicons name="close" size={22} color={theme.muted} />
              </TouchableOpacity>
            </View>
            <ScrollView contentContainerStyle={styles.modalBody}>
              <Text style={[styles.fieldLabel, { color: theme.muted }]}>Description</Text>
              <TextInput
                value={formDesc}
                onChangeText={setFormDesc}
                placeholder="What was this for?"
                placeholderTextColor={theme.placeholder}
                style={[styles.input, { backgroundColor: theme.surface2, borderColor: theme.border, color: theme.text }]}
              />

              <View style={styles.row2}>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.fieldLabel, { color: theme.muted }]}>Amount (INR)</Text>
                  <TextInput
                    value={formAmount}
                    onChangeText={setFormAmount}
                    keyboardType="numeric"
                    placeholder="0.00"
                    placeholderTextColor={theme.placeholder}
                    style={[styles.input, { backgroundColor: theme.surface2, borderColor: theme.border, color: theme.text }]}
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.fieldLabel, { color: theme.muted }]}>Date (YYYY-MM-DD)</Text>
                  <TextInput
                    value={formDate}
                    onChangeText={setFormDate}
                    style={[styles.input, { backgroundColor: theme.surface2, borderColor: theme.border, color: theme.text }]}
                  />
                </View>
              </View>

              <Text style={[styles.fieldLabel, { color: theme.muted }]}>Type</Text>
              <View style={styles.wrapRow}>
                {types.map((t) => (
                  <TouchableOpacity
                    key={t.id}
                    onPress={() => {
                      setFormType(t.name);
                      setFormCategory('');
                      setFormSubCategory('');
                    }}
                    style={[styles.chip, { backgroundColor: formType === t.name ? theme.primary : theme.surface2, borderColor: theme.border }]}
                  >
                    <Text style={{ fontSize: 12, fontWeight: '600', color: formType === t.name ? '#fff' : theme.text }}>{t.name}</Text>
                  </TouchableOpacity>
                ))}
              </View>

              <Text style={[styles.fieldLabel, { color: theme.muted }]}>Account</Text>
              <View style={styles.wrapRow}>
                {accounts.map((a) => (
                  <TouchableOpacity
                    key={a.id}
                    onPress={() => setFormAccount(a.name)}
                    style={[styles.chip, { backgroundColor: formAccount === a.name ? theme.primaryTint : theme.surface2, borderColor: formAccount === a.name ? theme.primary : theme.border }]}
                  >
                    <Text style={{ fontSize: 11, fontWeight: '600', color: formAccount === a.name ? theme.primary : theme.text }}>{a.name}</Text>
                  </TouchableOpacity>
                ))}
              </View>

              <Text style={[styles.fieldLabel, { color: theme.muted }]}>Category</Text>
              <View style={styles.wrapRow}>
                {availableCategories.map((c) => (
                  <TouchableOpacity
                    key={c.id}
                    onPress={() => {
                      setFormCategory(c.name);
                      setFormSubCategory('');
                    }}
                    style={[styles.chip, { backgroundColor: formCategory === c.name ? theme.primaryTint : theme.surface2, borderColor: formCategory === c.name ? theme.primary : theme.border }]}
                  >
                    <Text style={{ fontSize: 11, fontWeight: '600', color: formCategory === c.name ? theme.primary : theme.text }}>{c.name}</Text>
                  </TouchableOpacity>
                ))}
              </View>

              {availableSubCategories.length > 0 && (
                <>
                  <Text style={[styles.fieldLabel, { color: theme.muted }]}>Sub-category</Text>
                  <View style={styles.wrapRow}>
                    {availableSubCategories.map((s) => (
                      <TouchableOpacity
                        key={s.id}
                        onPress={() => setFormSubCategory(s.name)}
                        style={[styles.chip, { backgroundColor: formSubCategory === s.name ? theme.primaryTint : theme.surface2, borderColor: formSubCategory === s.name ? theme.primary : theme.border }]}
                      >
                        <Text style={{ fontSize: 11, fontWeight: '600', color: formSubCategory === s.name ? theme.primary : theme.text }}>{s.name}</Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                </>
              )}

              <Text style={[styles.fieldLabel, { color: theme.muted }]}>Payment Mode</Text>
              <View style={styles.wrapRow}>
                {paymentModes.map((p) => (
                  <TouchableOpacity
                    key={p.id}
                    onPress={() => setFormPaymentMode(p.name)}
                    style={[styles.chip, { backgroundColor: formPaymentMode === p.name ? theme.primaryTint : theme.surface2, borderColor: formPaymentMode === p.name ? theme.primary : theme.border }]}
                  >
                    <Text style={{ fontSize: 11, fontWeight: '600', color: formPaymentMode === p.name ? theme.primary : theme.text }}>{p.name}</Text>
                  </TouchableOpacity>
                ))}
              </View>

              <TouchableOpacity
                onPress={submitForm}
                disabled={saving}
                style={[styles.submitBtn, { backgroundColor: theme.primary, opacity: saving ? 0.7 : 1 }]}
              >
                {saving ? <ActivityIndicator color="#fff" /> : <Text style={styles.submitText}>{editingTx ? 'Save Changes' : 'Add Transaction'}</Text>}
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
  segment: { flexDirection: 'row', padding: 4, borderRadius: 12, borderWidth: 1 },
  segmentBtn: { flex: 1, paddingVertical: 8, borderRadius: 9, alignItems: 'center' },
  errorCard: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, borderRadius: 12 },
  emptyCard: { borderRadius: 14, borderWidth: 1, padding: 24, alignItems: 'center' },
  searchBox: { flexDirection: 'row', alignItems: 'center', gap: 8, borderWidth: 1, borderRadius: 10, paddingHorizontal: 12, height: 42 },
  searchInput: { flex: 1, fontSize: 13 },
  filterRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  chipRow: { flexDirection: 'row', gap: 8 },
  wrapRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 10 },
  chip: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: 10, borderWidth: 1 },
  sortBtn: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  card: { borderRadius: 14, borderWidth: 1, padding: 14, flexDirection: 'row', justifyContent: 'space-between', gap: 10 },
  cardLeft: { flexDirection: 'row', gap: 10, flex: 1 },
  txIcon: { width: 36, height: 36, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  txTitle: { fontSize: 14, fontWeight: '600' },
  txSub: { fontSize: 11, marginTop: 2 },
  txMeta: { fontSize: 10, marginTop: 4 },
  cardRight: { alignItems: 'flex-end', justifyContent: 'space-between' },
  txAmount: { fontSize: 14, fontWeight: '700' },
  actionRow: { flexDirection: 'row', gap: 8, marginTop: 6 },
  iconAction: { padding: 4 },
  summaryCard: { borderRadius: 14, borderWidth: 1, padding: 14, gap: 10 },
  summaryTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  barTrack: { height: 6, borderRadius: 3, overflow: 'hidden' },
  barFill: { height: 6, borderRadius: 3 },
  fab: { position: 'absolute', right: 16, bottom: 86, width: 52, height: 52, borderRadius: 16, alignItems: 'center', justifyContent: 'center', elevation: 6 },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(13,21,40,0.55)', justifyContent: 'flex-end' },
  modalSheet: { borderTopLeftRadius: 22, borderTopRightRadius: 22, borderWidth: 1, maxHeight: '88%' },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 16, borderBottomWidth: 1 },
  modalTitle: { fontSize: 16, fontWeight: '700' },
  modalBody: { padding: 16, paddingBottom: 32, gap: 8 },
  fieldLabel: { fontSize: 11, fontWeight: '600', marginTop: 6, marginBottom: 4 },
  input: { height: 42, borderWidth: 1, borderRadius: 9, paddingHorizontal: 12, fontSize: 13 },
  row2: { flexDirection: 'row', gap: 10 },
  submitBtn: { height: 44, borderRadius: 10, alignItems: 'center', justifyContent: 'center', marginTop: 16 },
  submitText: { color: '#fff', fontSize: 13, fontWeight: '600' },
});
