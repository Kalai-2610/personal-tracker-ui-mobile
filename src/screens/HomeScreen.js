import React, { useCallback, useEffect, useState } from 'react';
import { View, Text, TouchableOpacity, ScrollView, ActivityIndicator, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { formatINR } from '../utils/formatters';
import { getTransactionsSummary, listPasswords } from '../services/api';

export default function HomeScreen({ theme, onNavigate }) {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [accountsList, setAccountsList] = useState([]);
  const [totalIncome, setTotalIncome] = useState(0);
  const [totalExpense, setTotalExpense] = useState(0);
  const [txCount, setTxCount] = useState(0);
  const [passwordsCount, setPasswordsCount] = useState(0);

  const loadSummary = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [sumRes, pwRes] = await Promise.all([
        getTransactionsSummary({ group_by: 'type_account' }),
        listPasswords({ page: 1, size: 1 }),
      ]);

      const rows = sumRes?.data || sumRes?.rows || sumRes || [];
      const byAccount = {};
      let inc = 0;
      let exp = 0;
      let count = 0;

      (Array.isArray(rows) ? rows : []).forEach((r) => {
        const accName = r.account || r.account_name || 'Unknown';
        const txType = String(r.type || '').toLowerCase();
        const amt = Number(r.total_amount ?? r.total ?? r.amount ?? 0);
        const cnt = Number(r.count ?? r.transaction_count ?? 0);

        if (!byAccount[accName]) {
          byAccount[accName] = { name: accName, income: 0, expense: 0, count: 0 };
        }
        byAccount[accName].count += cnt;
        count += cnt;
        if (txType === 'income') {
          inc += amt;
          byAccount[accName].income += amt;
        } else {
          exp += amt;
          byAccount[accName].expense += amt;
        }
      });

      setTotalIncome(inc);
      setTotalExpense(exp);
      setTxCount(count);
      setAccountsList(Object.values(byAccount));
      setPasswordsCount(Number(pwRes?.total ?? pwRes?.pagination?.total ?? pwRes?.data?.length ?? 0));
    } catch (err) {
      setError(err?.message || 'Failed to load accounts summary.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadSummary();
  }, [loadSummary]);

  const netBalance = totalIncome - totalExpense;

  return (
    <ScrollView contentContainerStyle={styles.container} showsVerticalScrollIndicator={false}>
      <View style={[styles.heroCard, { backgroundColor: theme.primary }]}>
        <View style={styles.heroTop}>
          <Text style={styles.heroLabel}>NET BALANCE</Text>
          <TouchableOpacity onPress={loadSummary} style={styles.refreshBtn}>
            <Ionicons name="refresh" size={16} color="#ffffff" />
          </TouchableOpacity>
        </View>
        <Text style={styles.heroBalance}>{formatINR(netBalance)}</Text>
        <View style={styles.heroStats}>
          <View style={styles.heroStatItem}>
            <Text style={styles.heroStatLabel}>Income</Text>
            <Text style={styles.heroStatValue}>{formatINR(totalIncome)}</Text>
          </View>
          <View style={styles.heroStatItem}>
            <Text style={styles.heroStatLabel}>Expense</Text>
            <Text style={styles.heroStatValue}>{formatINR(totalExpense)}</Text>
          </View>
        </View>
      </View>

      {error ? (
        <View style={[styles.errorCard, { backgroundColor: theme.dangerBg }]}>
          <Text style={{ color: theme.danger, fontSize: 12, flex: 1 }}>{error}</Text>
          <TouchableOpacity onPress={loadSummary}>
            <Text style={{ color: theme.danger, fontSize: 12, fontWeight: '700' }}>Retry</Text>
          </TouchableOpacity>
        </View>
      ) : null}

      <View style={styles.quickGrid}>
        <TouchableOpacity
          onPress={() => onNavigate('transactions')}
          style={[styles.quickCard, { backgroundColor: theme.surface, borderColor: theme.border }]}
        >
          <View style={styles.quickTop}>
            <View style={[styles.quickIcon, { backgroundColor: theme.successBg }]}>
              <Ionicons name="receipt-outline" size={16} color={theme.success} />
            </View>
            <Ionicons name="chevron-forward" size={16} color={theme.muted} />
          </View>
          <Text style={[styles.quickCount, { color: theme.text }]}>{txCount}</Text>
          <Text style={[styles.quickLabel, { color: theme.muted }]}>Transactions</Text>
        </TouchableOpacity>

        <TouchableOpacity
          onPress={() => onNavigate('passwords')}
          style={[styles.quickCard, { backgroundColor: theme.surface, borderColor: theme.border }]}
        >
          <View style={styles.quickTop}>
            <View style={[styles.quickIcon, { backgroundColor: theme.primaryTint }]}>
              <Ionicons name="key-outline" size={16} color={theme.primary} />
            </View>
            <Ionicons name="chevron-forward" size={16} color={theme.muted} />
          </View>
          <Text style={[styles.quickCount, { color: theme.text }]}>{passwordsCount}</Text>
          <Text style={[styles.quickLabel, { color: theme.muted }]}>Saved Passwords</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.sectionHeader}>
        <Text style={[styles.sectionTitle, { color: theme.text }]}>Account Breakdown</Text>
        <Text style={[styles.sectionMeta, { color: theme.muted }]}>{accountsList.length} accounts</Text>
      </View>

      {loading ? (
        <ActivityIndicator style={{ marginTop: 24 }} color={theme.primary} />
      ) : accountsList.length === 0 ? (
        <View style={[styles.emptyCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
          <Text style={{ color: theme.muted, fontSize: 13 }}>No account summary data yet.</Text>
        </View>
      ) : (
        accountsList.map((acc) => {
          const bal = acc.income - acc.expense;
          return (
            <View key={acc.name} style={[styles.accCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
              <View style={styles.accRow}>
                <View>
                  <Text style={[styles.accName, { color: theme.text }]}>{acc.name}</Text>
                  <Text style={[styles.accCount, { color: theme.muted }]}>
                    {acc.count} transaction{acc.count === 1 ? '' : 's'}
                  </Text>
                </View>
                <Text style={[styles.accBal, { color: bal >= 0 ? theme.success : theme.danger }]}>
                  {formatINR(bal)}
                </Text>
              </View>
              <View style={[styles.accFooter, { borderTopColor: theme.border }]}>
                <Text style={[styles.accSub, { color: theme.muted }]}>
                  In: <Text style={{ color: theme.success, fontWeight: '600' }}>{formatINR(acc.income)}</Text>
                </Text>
                <Text style={[styles.accSub, { color: theme.muted }]}>
                  Out: <Text style={{ color: theme.danger, fontWeight: '600' }}>{formatINR(acc.expense)}</Text>
                </Text>
              </View>
            </View>
          );
        })
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: 16, paddingBottom: 96, gap: 14 },
  heroCard: { borderRadius: 18, padding: 20, shadowColor: '#5437f3', shadowOpacity: 0.25, shadowRadius: 14, shadowOffset: { width: 0, height: 6 }, elevation: 5 },
  heroTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  heroLabel: { color: 'rgba(255,255,255,0.8)', fontSize: 11, fontWeight: '600', letterSpacing: 0.8 },
  refreshBtn: { padding: 6, borderRadius: 8, backgroundColor: 'rgba(255,255,255,0.18)' },
  heroBalance: { color: '#ffffff', fontSize: 30, fontWeight: '700', marginTop: 4 },
  heroStats: { flexDirection: 'row', marginTop: 16, paddingTop: 14, borderTopWidth: 1, borderTopColor: 'rgba(255,255,255,0.18)', gap: 20 },
  heroStatItem: { flex: 1 },
  heroStatLabel: { color: 'rgba(255,255,255,0.8)', fontSize: 11 },
  heroStatValue: { color: '#ffffff', fontSize: 14, fontWeight: '600', marginTop: 2 },
  errorCard: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, borderRadius: 12 },
  quickGrid: { flexDirection: 'row', gap: 12 },
  quickCard: { flex: 1, borderRadius: 14, borderWidth: 1, padding: 14 },
  quickTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  quickIcon: { width: 32, height: 32, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  quickCount: { fontSize: 20, fontWeight: '700', marginTop: 10 },
  quickLabel: { fontSize: 12, marginTop: 2 },
  sectionHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 4 },
  sectionTitle: { fontSize: 14, fontWeight: '600' },
  sectionMeta: { fontSize: 12 },
  emptyCard: { borderRadius: 14, borderWidth: 1, padding: 24, alignItems: 'center' },
  accCard: { borderRadius: 14, borderWidth: 1, padding: 14 },
  accRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  accName: { fontSize: 14, fontWeight: '600' },
  accCount: { fontSize: 11, marginTop: 2 },
  accBal: { fontSize: 14, fontWeight: '700' },
  accFooter: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 12, paddingTop: 10, borderTopWidth: 1 },
  accSub: { fontSize: 12 },
});
