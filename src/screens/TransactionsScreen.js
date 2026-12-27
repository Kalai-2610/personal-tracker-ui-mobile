import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
	View,
	Text,
	TextInput,
	TouchableOpacity,
	ScrollView,
	Modal,
	ActivityIndicator,
	Platform,
	StyleSheet
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import DateTimePicker from '@react-native-community/datetimepicker';
import { formatINR, formatDateShort, toIsoDate, parseIsoDate } from '../utils/formatters';
import {
	listTransactions,
	createTransaction,
	updateTransaction,
	deleteTransaction,
	getTransactionsSummary,
	listLookups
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
	{ value: 'type_payment_mode', label: 'Type & Payment Mode' }
];

const SORT_OPTIONS = [
	{ value: 'date_desc', label: 'Newest' },
	{ value: 'date_asc', label: 'Oldest' },
	{ value: 'amount_desc', label: 'Amount: High-Low' },
	{ value: 'amount_asc', label: 'Amount: Low-High' }
];

const YEAR_REQUIRED_GROUPS = new Set([
	'month',
	'month_type',
	'type',
	'type_payment_mode',
	'category',
	'sub_category',
	'payment_mode'
]);

const MONTHS = [
	{ value: 1, label: 'Jan' },
	{ value: 2, label: 'Feb' },
	{ value: 3, label: 'Mar' },
	{ value: 4, label: 'Apr' },
	{ value: 5, label: 'May' },
	{ value: 6, label: 'Jun' },
	{ value: 7, label: 'Jul' },
	{ value: 8, label: 'Aug' },
	{ value: 9, label: 'Sep' },
	{ value: 10, label: 'Oct' },
	{ value: 11, label: 'Nov' },
	{ value: 12, label: 'Dec' }
];

const getLookupId = (item) => item?._id || item?.id;

export default function TransactionsScreen({ theme, onToast, toast }) {
	const currentYear = new Date().getFullYear();

	const [mode, setMode] = useState('list');
	const [search, setSearch] = useState('');
	const [typeFilter, setTypeFilter] = useState('');
	const [accountFilter, setAccountFilter] = useState([]);
	const [categoryFilter, setCategoryFilter] = useState([]);
	const [paymentModeFilter, setPaymentModeFilter] = useState([]);
	const [summaryYear, setSummaryYear] = useState(String(currentYear));
	const [summaryMonth, setSummaryMonth] = useState(null);
	const [summaryStartDate, setSummaryStartDate] = useState('');
	const [summaryEndDate, setSummaryEndDate] = useState('');
	const [filterVisible, setFilterVisible] = useState(false);

	const [sortBy, setSortBy] = useState('date_desc');
	const [groupBy, setGroupBy] = useState('type_account');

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
	const [datePicker, setDatePicker] = useState({ visible: false, target: null });

	const openDatePicker = (target) => setDatePicker({ visible: true, target });

	const activePickerDate =
	datePicker.target === 'start'
		? parseIsoDate(summaryStartDate)
		: datePicker.target === 'end'
		? parseIsoDate(summaryEndDate)
		: parseIsoDate(formDate);

	const handleDateChange = (event, selectedDate) => {
	const { target } = datePicker;
	if (Platform.OS === 'android') {
		setDatePicker({ visible: false, target: null });
	}
	if (event?.type === 'dismissed' || !selectedDate) return;
	const iso = toIsoDate(selectedDate);
	if (target === 'form') setFormDate(iso);
	if (target === 'start') setSummaryStartDate(iso);
	if (target === 'end') setSummaryEndDate(iso);
	};

	const findLookupId = useCallback(
		(lookupType, name) => {
			if (!name) return undefined;
			const found = lookups.find(
				(l) => l.type === lookupType && String(l.name).toLowerCase() === String(name).toLowerCase()
			);
			return getLookupId(found);
		},
		[lookups]
	);

	const toggleFilterId = (setter, id) => {
		if (mode === 'summary') {
			setter((prev) => (prev[0] === id ? [] : [id]));
		} else {
			setter((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
		}
	};

	const clearFilters = () => {
		setTypeFilter('');
		setAccountFilter([]);
		setCategoryFilter([]);
		setPaymentModeFilter([]);
		if (mode === 'summary') {
			setSummaryYear(String(currentYear));
			setSummaryMonth(null);
			setSummaryStartDate('');
			setSummaryEndDate('');
		} else {
			setSortBy('date_desc');
		}
	};

	const activeFilterCount =
		(typeFilter ? 1 : 0) +
		(mode === 'summary'
			? (accountFilter[0] ? 1 : 0) +
				(categoryFilter[0] ? 1 : 0) +
				(paymentModeFilter[0] ? 1 : 0) +
				(summaryMonth ? 1 : 0) +
				(summaryStartDate.trim() ? 1 : 0) +
				(summaryEndDate.trim() ? 1 : 0)
			: accountFilter.length + categoryFilter.length + paymentModeFilter.length);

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
				const [sortField, sortDir] =
					sortBy === 'date_asc'
						? ['date', 'asc']
						: sortBy === 'amount_desc'
							? ['amount', 'desc']
							: sortBy === 'amount_asc'
								? ['amount', 'asc']
								: ['date', 'desc'];

				const res = await listTransactions({
					search: search.trim() || undefined,
					type: typeFilter || undefined,
					account: accountFilter.length ? accountFilter : undefined,
					category: categoryFilter.length ? categoryFilter : undefined,
					payment_mode: paymentModeFilter.length ? paymentModeFilter : undefined,
					sortBy: sortField,
					sortOrder: sortDir,
					page: 1,
					size: 50
				});
				const items = res?.data || res?.rows || res || [];
				setTransactions(Array.isArray(items) ? items : []);
			} else {
				const parsedYear = Number(summaryYear);
				const yearValue =
					parsedYear >= 1900 && parsedYear <= 2100
						? parsedYear
						: YEAR_REQUIRED_GROUPS.has(groupBy)
							? currentYear
							: undefined;

				const res = await getTransactionsSummary({
					group_by: groupBy,
					type: typeFilter || undefined,
					account: accountFilter[0] || undefined,
					category: categoryFilter[0] || undefined,
					payment_mode: paymentModeFilter[0] || undefined,
					year: yearValue,
					month: summaryMonth || undefined,
					start_date: summaryStartDate.trim() || undefined,
					end_date: summaryEndDate.trim() || undefined
				});
				const rows = res?.data || res?.rows || res || [];
				const normalized = (Array.isArray(rows) ? rows : []).map((r) => {
					return {
						label: buildSummaryLabel(r, groupBy),
						total: Number(r.total_amount ?? r.total ?? r.amount ?? 0),
						count: Number(r.count ?? r.transaction_count ?? 0)
					};
				});
				setSummaryRows(normalized);
			}
		} catch (err) {
			setError(err?.message || 'Failed to load transactions.');
		} finally {
			setLoading(false);
		}
	}, [
		mode,
		search,
		typeFilter,
		accountFilter,
		categoryFilter,
		paymentModeFilter,
		summaryYear,
		summaryMonth,
		summaryStartDate,
		summaryEndDate,
		sortBy,
		groupBy,
		currentYear
	]);

	useEffect(() => {
		loadLookups();
	}, [loadLookups]);

	useEffect(() => {
		loadData();
	}, [loadData]);

	const accounts = useMemo(() => lookups.filter((l) => l.type === 'account'), [lookups]);
	const types = useMemo(() => lookups.filter((l) => l.type === 'type'), [lookups]);
	const paymentModes = useMemo(() => lookups.filter((l) => l.type === 'payment_mode'), [lookups]);

	const filterCategories = useMemo(() => {
		if (!typeFilter) return lookups.filter((l) => l.type === 'category');
		return lookups.filter(
			(l) => l.type === 'category' && (l.parent_id === typeFilter || l.parentId === typeFilter)
		);
	}, [lookups, typeFilter]);

	const availableCategories = useMemo(() => {
		if (!formType) return []
		const typeObj = lookups.find((l) => l.type === 'type' && l.name === formType);
		const typeId = getLookupId(typeObj);
		if (!typeId) return [];
		return lookups.filter(
			(l) => l.type === 'category' && (l.parent_id === typeId || l.parentId === typeId)
		);
	}, [lookups, formType]);

	const availableSubCategories = useMemo(() => {
		if (!formCategory) return [];
		const catObj = lookups.find((l) => l.type === 'category' && l.name === formCategory);
		const catId = getLookupId(catObj);
		if (!catId) return [];
		return lookups.filter(
			(l) => l.type === 'sub_category' && (l.parent_id === catId || l.parentId === catId)
		);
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
		if (!formDesc.trim()) {
			onToast('Description is required.', 'error');
			return;
		}
		if (!Number(formAmount) || Number(formAmount) <= 0) {
			onToast('Enter a valid positive amount.', 'error');
			return;
		}
		setSaving(true);
		try {
			const payload = {
				date: formDate,
				description: formDesc.trim(),
				amount: Number(formAmount),
				account: findLookupId('account', formAccount),
				type: findLookupId('type', formType),
				category: findLookupId('category', formCategory) || undefined,
				sub_category: findLookupId('sub_category', formSubCategory) || undefined,
				payment_mode: findLookupId('payment_mode', formPaymentMode) || undefined
			};
			if (editingTx) {
				await updateTransaction(getLookupId(editingTx), payload);
				onToast('Transaction updated');
			} else {
				await createTransaction(payload);
				onToast('Transaction added');
			}
			setFormVisible(false);
			loadData();
		} catch (err) {
			onToast(err?.message || 'Failed to save transaction.', 'error');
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
			onToast(err?.message || 'Failed to delete transaction.', 'error');
		}
	};

	const maxSummaryTotal = summaryRows.length ? Math.max(...summaryRows.map((r) => r.total), 1) : 1;

	const renderDatePicker = (targets) =>
		datePicker.visible && targets.includes(datePicker.target) ? (
			<DateTimePicker
			value={activePickerDate}
			mode="date"
			display={Platform.OS === 'ios' ? 'inline' : 'default'}
			onChange={handleDateChange}
			/>
		) : null;

	const formatMonthValue = (m) => {
	const match = MONTHS.find((item) => item.value === Number(m));
	return match ? match.label : m;
	};

	const buildSummaryLabel = (r, currentGroupBy) => {
	const fieldMap = {
		type_account: [r.type, r.account],
		category: [r.category],
		sub_category: [r.sub_category],
		payment_mode: [r.payment_mode],
		month_type: [r.month != null ? formatMonthValue(r.month) : null, r.type],
		month: [r.month != null ? formatMonthValue(r.month) : null],
		year_type: [r.year, r.type],
		year: [r.year],
		type: [r.type],
		type_payment_mode: [r.type, r.payment_mode],
	};

	const parts = fieldMap[currentGroupBy] || [];
	return (
		parts.filter((v) => v !== undefined && v !== null && v !== '').join(' · ') ||
		r.label ||
		'Summary'
	);
	};
	return (
		<View style={{ flex: 1 }}>
			<ScrollView contentContainerStyle={styles.container} showsVerticalScrollIndicator={false}>
				<View style={styles.topBar}>
					<View
						style={[
							styles.segment,
							{ flex: 1, backgroundColor: theme.surface2, borderColor: theme.border }
						]}
					>
						{['list', 'summary'].map((m) => (
							<TouchableOpacity
								key={m}
								onPress={() => setMode(m)}
								style={[styles.segmentBtn, mode === m && { backgroundColor: theme.surface }]}
							>
								<Text
									style={{
										fontSize: 12,
										fontWeight: '600',
										color: mode === m ? theme.text : theme.muted,
										textTransform: 'capitalize'
									}}
								>
									{m}
								</Text>
							</TouchableOpacity>
						))}
					</View>

					<TouchableOpacity
						onPress={() => setFilterVisible(true)}
						style={[
							styles.iconFilterBtn,
							{
								backgroundColor: activeFilterCount > 0 ? theme.primaryTint : theme.surface,
								borderColor: activeFilterCount > 0 ? theme.primary : theme.border
							}
						]}
					>
						<Ionicons
							name="options-outline"
							size={18}
							color={activeFilterCount > 0 ? theme.primary : theme.text}
						/>
						{activeFilterCount > 0 && (
							<View style={[styles.filterBadge, { backgroundColor: theme.primary }]}>
								<Text style={styles.filterBadgeText}>{activeFilterCount}</Text>
							</View>
						)}
					</TouchableOpacity>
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

						{loading ? (
							<ActivityIndicator style={{ marginTop: 28 }} color={theme.primary} />
						) : transactions.length === 0 ? (
							<View
								style={[
									styles.emptyCard,
									{ backgroundColor: theme.surface, borderColor: theme.border }
								]}
							>
								<Text style={{ color: theme.muted, fontSize: 13 }}>No transactions found.</Text>
							</View>
						) : (
							transactions.map((tx) => {
								const txId = getLookupId(tx);
								const isInc = String(tx.type).toLowerCase() === 'income';
								return (
									<View
										key={txId}
										style={[
											styles.card,
											{ backgroundColor: theme.surface, borderColor: theme.border }
										]}
									>
										<View style={styles.cardLeft}>
											<View
												style={[
													styles.txIcon,
													{ backgroundColor: isInc ? theme.successBg : theme.dangerBg }
												]}
											>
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
													{tx.category}
													{tx.sub_category ? ` › ${tx.sub_category}` : ''}
												</Text>
												<Text style={[styles.txMeta, { color: theme.muted }]}>
													{tx.account} · {tx.payment_mode} · {formatDateShort(tx.date)}
												</Text>
											</View>
										</View>
										<View style={styles.cardRight}>
											<Text
												style={[styles.txAmount, { color: isInc ? theme.success : theme.text }]}
											>
												{isInc ? '+' : '-'}
												{formatINR(tx.amount)}
											</Text>
											<View style={styles.actionRow}>
												<TouchableOpacity
													onPress={() => openEdit(tx)}
													style={styles.iconAction}
												>
													<Ionicons name="pencil" size={14} color={theme.muted} />
												</TouchableOpacity>
												<TouchableOpacity
													onPress={() => handleDelete(txId)}
													style={styles.iconAction}
												>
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
						<ScrollView
							horizontal
							showsHorizontalScrollIndicator={false}
							contentContainerStyle={{ gap: 8 }}
						>
							{GROUP_OPTIONS.map((opt) => {
								const active = groupBy === opt.value;
								return (
									<TouchableOpacity
										key={opt.value}
										onPress={() => setGroupBy(opt.value)}
										style={[
											styles.chip,
											{
												backgroundColor: active ? theme.primary : theme.surface,
												borderColor: active ? theme.primary : theme.border
											}
										]}
									>
										<Text
											style={{
												fontSize: 11,
												fontWeight: '600',
												color: active ? '#fff' : theme.muted
											}}
										>
											{opt.label}
										</Text>
									</TouchableOpacity>
								);
							})}
						</ScrollView>

						<View style={styles.chipRow}>
							<TouchableOpacity
								onPress={() => {
									setTypeFilter('');
									setCategoryFilter([]);
								}}
								style={[
									styles.chip,
									{
										backgroundColor: !typeFilter ? theme.primaryTint : theme.surface,
										borderColor: !typeFilter ? theme.primary : theme.border
									}
								]}
							>
								<Text
									style={{
										fontSize: 11,
										fontWeight: '600',
										color: !typeFilter ? theme.primary : theme.muted
									}}
								>
									All Types
								</Text>
							</TouchableOpacity>
							{types.map((t) => {
								const tid = getLookupId(t);
								const active = typeFilter === tid;
								return (
									<TouchableOpacity
										key={tid}
										onPress={() => {
											setTypeFilter(tid);
											setCategoryFilter([]);
										}}
										style={[
											styles.chip,
											{
												backgroundColor: active ? theme.primaryTint : theme.surface,
												borderColor: active ? theme.primary : theme.border
											}
										]}
									>
										<Text
											style={{
												fontSize: 11,
												fontWeight: '600',
												color: active ? theme.primary : theme.muted
											}}
										>
											{t.name}
										</Text>
									</TouchableOpacity>
								);
							})}
						</View>

						{loading ? (
							<ActivityIndicator style={{ marginTop: 28 }} color={theme.primary} />
						) : summaryRows.length === 0 ? (
							<View
								style={[
									styles.emptyCard,
									{ backgroundColor: theme.surface, borderColor: theme.border }
								]}
							>
								<Text style={{ color: theme.muted, fontSize: 13 }}>No summary data found.</Text>
							</View>
						) : (
							summaryRows.map((row, idx) => {
								const pct = Math.max(6, Math.round((row.total / maxSummaryTotal) * 100));
								return (
									<View
										key={`${row.label}-${idx}`}
										style={[
											styles.summaryCard,
											{ backgroundColor: theme.surface, borderColor: theme.border }
										]}
									>
										<View style={styles.summaryTop}>
											<View style={{ flex: 1 }}>
												<Text style={[styles.txTitle, { color: theme.text }]}>{row.label}</Text>
												<Text style={[styles.txSub, { color: theme.muted }]}>
													{row.count} transaction{row.count === 1 ? '' : 's'}
												</Text>
											</View>
											<Text style={[styles.txAmount, { color: theme.primary }]}>
												{formatINR(row.total)}
											</Text>
										</View>
										<View style={[styles.barTrack, { backgroundColor: theme.surface2 }]}>
											<View
												style={[
													styles.barFill,
													{ width: `${pct}%`, backgroundColor: theme.primary }
												]}
											/>
										</View>
									</View>
								);
							})
						)}
					</>
				)}
			</ScrollView>

			<TouchableOpacity onPress={openAdd} style={[styles.fab, { backgroundColor: theme.primary }]}>
				<Ionicons name="add" size={24} color="#ffffff" />
			</TouchableOpacity>

			<Modal visible={filterVisible} animationType="slide" transparent>
				<View style={styles.modalOverlay}>
					<View style={[styles.modalSheet, { backgroundColor: theme.surface, borderColor: theme.border }]}>
						<View style={[styles.modalHeader, { borderBottomColor: theme.border }]}>
							<Text style={[styles.modalTitle, { color: theme.text }]}>Filter Transactions</Text>
							<TouchableOpacity onPress={() => setFilterVisible(false)}>
								<Ionicons name="close" size={22} color={theme.muted} />
							</TouchableOpacity>
						</View>

						<ScrollView contentContainerStyle={styles.modalBody}>
							{mode === 'list' && (
								<>
									<Text style={[styles.fieldLabel, { color: theme.muted }]}>Sort By</Text>
									<View style={styles.wrapRow}>
										{SORT_OPTIONS.map((opt) => {
											const active = sortBy === opt.value;
											return (
												<TouchableOpacity
													key={opt.value}
													onPress={() => setSortBy(opt.value)}
													style={[
														styles.chip,
														{
															backgroundColor: active ? theme.primaryTint : theme.surface2,
															borderColor: active ? theme.primary : theme.border
														}
													]}
												>
													<Text
														style={{
															fontSize: 11,
															fontWeight: '600',
															color: active ? theme.primary : theme.text
														}}
													>
														{opt.label}
													</Text>
												</TouchableOpacity>
											);
										})}
									</View>
								</>
							)}
							{mode === 'summary' && (
								<>
									<Text style={[styles.fieldLabel, { color: theme.muted }]}>Year</Text>
									<TextInput
										value={summaryYear}
										onChangeText={setSummaryYear}
										keyboardType="numeric"
										maxLength={4}
										placeholder={String(currentYear)}
										placeholderTextColor={theme.placeholder}
										style={[
											styles.input,
											{
												backgroundColor: theme.surface2,
												borderColor: theme.border,
												color: theme.text
											}
										]}
									/>

									<Text style={[styles.fieldLabel, { color: theme.muted }]}>Month (Optional)</Text>
									<ScrollView
										horizontal
										showsHorizontalScrollIndicator={false}
										contentContainerStyle={styles.chipRow}
									>
										<TouchableOpacity
											onPress={() => setSummaryMonth(null)}
											style={[
												styles.chip,
												{
													backgroundColor: !summaryMonth ? theme.primaryTint : theme.surface2,
													borderColor: !summaryMonth ? theme.primary : theme.border
												}
											]}
										>
											<Text
												style={{
													fontSize: 11,
													fontWeight: '600',
													color: !summaryMonth ? theme.primary : theme.text
												}}
											>
												All
											</Text>
										</TouchableOpacity>
										{MONTHS.map((m) => {
											const active = summaryMonth === m.value;
											return (
												<TouchableOpacity
													key={m.value}
													onPress={() => setSummaryMonth(active ? null : m.value)}
													style={[
														styles.chip,
														{
															backgroundColor: active
																? theme.primaryTint
																: theme.surface2,
															borderColor: active ? theme.primary : theme.border
														}
													]}
												>
													<Text
														style={{
															fontSize: 11,
															fontWeight: '600',
															color: active ? theme.primary : theme.text
														}}
													>
														{m.label}
													</Text>
												</TouchableOpacity>
											);
										})}
									</ScrollView>

									<View style={styles.row2}>
										<View style={{ flex: 1 }}>
											<Text style={[styles.fieldLabel, { color: theme.muted }]}>
												Start Date
											</Text>
											<TouchableOpacity
												onPress={() => openDatePicker('start')}
												style={[styles.dateBtn, { backgroundColor: theme.surface2, borderColor: theme.border }]}
											>
												<Text style={{ fontSize: 13, color: summaryStartDate ? theme.text : theme.placeholder }}>
												{summaryStartDate ? formatDateShort(summaryStartDate) : 'DD-MM-YYYY'}
												</Text>
												<Ionicons name="calendar-outline" size={16} color={theme.muted} />
									    	</TouchableOpacity>
										</View>
										<View style={{ flex: 1 }}>
											<Text style={[styles.fieldLabel, { color: theme.muted }]}>
												End Date
											</Text>
											<TouchableOpacity
												onPress={() => openDatePicker('end')}
												style={[styles.dateBtn, { backgroundColor: theme.surface2, borderColor: theme.border }]}
											>
												<Text style={{ fontSize: 13, color: summaryEndDate ? theme.text : theme.placeholder }}>
												{summaryEndDate ? formatDateShort(summaryEndDate) : 'DD-MM-YYYY'}
												</Text>
												<Ionicons name="calendar-outline" size={16} color={theme.muted} />
											</TouchableOpacity>
										</View>
									</View>
								</>
							)}

							<Text style={[styles.fieldLabel, { color: theme.muted }]}>Type</Text>
							<View style={styles.wrapRow}>
								<TouchableOpacity
									onPress={() => {
										setTypeFilter('');
										setCategoryFilter([]);
									}}
									style={[
										styles.chip,
										{
											backgroundColor: !typeFilter ? theme.primary : theme.surface2,
											borderColor: theme.border
										}
									]}
								>
									<Text
										style={{
											fontSize: 11,
											fontWeight: '600',
											color: !typeFilter ? '#fff' : theme.text
										}}
									>
										All
									</Text>
								</TouchableOpacity>
								{types.map((t) => {
									const tid = getLookupId(t);
									const active = typeFilter === tid;
									return (
										<TouchableOpacity
											key={tid}
											onPress={() => {
												setTypeFilter(tid);
												setCategoryFilter([]);
											}}
											style={[
												styles.chip,
												{
													backgroundColor: active ? theme.primary : theme.surface2,
													borderColor: theme.border
												}
											]}
										>
											<Text
												style={{
													fontSize: 11,
													fontWeight: '600',
													color: active ? '#fff' : theme.text
												}}
											>
												{t.name}
											</Text>
										</TouchableOpacity>
									);
								})}
							</View>

							<Text style={[styles.fieldLabel, { color: theme.muted }]}>Account</Text>
							<View style={styles.wrapRow}>
								{accounts.map((a) => {
									const aid = getLookupId(a);
									const active =
										mode === 'summary' ? accountFilter[0] === aid : accountFilter.includes(aid);
									return (
										<TouchableOpacity
											key={aid}
											onPress={() => toggleFilterId(setAccountFilter, aid)}
											style={[
												styles.chip,
												{
													backgroundColor: active ? theme.primaryTint : theme.surface2,
													borderColor: active ? theme.primary : theme.border
												}
											]}
										>
											<Text
												style={{
													fontSize: 11,
													fontWeight: '600',
													color: active ? theme.primary : theme.text
												}}
											>
												{a.name}
											</Text>
										</TouchableOpacity>
									);
								})}
							</View>

							{formType && availableCategories.length > 0 && (
                <>
                  <Text style={[styles.fieldLabel, { color: theme.muted }]}>Category</Text>
                  <View style={styles.wrapRow}>
                    {availableCategories.map((c) => (
                      <TouchableOpacity
                        key={getLookupId(c)}
                        onPress={() => {
                          setFormCategory(c.name);
                          setFormSubCategory('');
                        }}
                        style={[
                          styles.chip,
                          {
                            backgroundColor: formCategory === c.name ? theme.primaryTint : theme.surface2,
                            borderColor: formCategory === c.name ? theme.primary : theme.border
                          }
                        ]}
                      >
                        <Text
                          style={{
                            fontSize: 11,
                            fontWeight: '600',
                            color: formCategory === c.name ? theme.primary : theme.text
                          }}
                        >+                          {c.name}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                </>
              )}

							<Text style={[styles.fieldLabel, { color: theme.muted }]}>Payment Mode</Text>
							<View style={styles.wrapRow}>
								{paymentModes.map((p) => {
									const pid = getLookupId(p);
									const active =
										mode === 'summary'
											? paymentModeFilter[0] === pid
											: paymentModeFilter.includes(pid);
									return (
										<TouchableOpacity
											key={pid}
											onPress={() => toggleFilterId(setPaymentModeFilter, pid)}
											style={[
												styles.chip,
												{
													backgroundColor: active ? theme.primaryTint : theme.surface2,
													borderColor: active ? theme.primary : theme.border
												}
											]}
										>
											<Text
												style={{
													fontSize: 11,
													fontWeight: '600',
													color: active ? theme.primary : theme.text
												}}
											>
												{p.name}
											</Text>
										</TouchableOpacity>
									);
								})}
							</View>

							<View style={styles.row2}>
								<TouchableOpacity
									onPress={clearFilters}
									style={[
										styles.submitBtn,
										styles.secondaryBtn,
										{ borderColor: theme.border, backgroundColor: theme.surface2 }
									]}
								>
									<Text style={{ color: theme.text, fontSize: 13, fontWeight: '600' }}>
										Clear All
									</Text>
								</TouchableOpacity>
								<TouchableOpacity
									onPress={() => setFilterVisible(false)}
									style={[styles.submitBtn, { flex: 1, backgroundColor: theme.primary }]}
								>
									<Text style={styles.submitText}>Apply</Text>
								</TouchableOpacity>
							</View>
						</ScrollView>
					</View>
					{renderDatePicker(['start', 'end'])}
				</View>
			</Modal>

			<Modal visible={formVisible} animationType="slide" transparent>
				<View style={styles.modalOverlay}>
						{toast?.msg ? (
						<View
							style={[
								styles.modalToast,
								{ backgroundColor: toast.type === 'error' ? theme.danger : theme.text }
							]}
						>
							<Text
								style={{
									color: toast.type === 'error' ? '#fff' : theme.surface,
									fontSize: 12,
									fontWeight: '600'
								}}
							>
								{toast.msg}
							</Text>
						</View>
					) : null}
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
								style={[
									styles.input,
									{ backgroundColor: theme.surface2, borderColor: theme.border, color: theme.text }
								]}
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
										style={[
											styles.input,
											{
												backgroundColor: theme.surface2,
												borderColor: theme.border,
												color: theme.text
											}
										]}
									/>
								</View>
								<View style={{ flex: 1 }}>
									<Text style={[styles.fieldLabel, { color: theme.muted }]}>Date</Text>
									<TouchableOpacity
										onPress={() => openDatePicker('form')}
										style={[styles.dateBtn, { backgroundColor: theme.surface2, borderColor: theme.border }]}
										>
										<Text style={{ fontSize: 13, color: theme.text }}>
											{formDate ? formatDateShort(formDate) : 'DD-MM-YYYY'}
										</Text>
										<Ionicons name="calendar-outline" size={16} color={theme.muted} />
									</TouchableOpacity>
								</View>
							</View>

							<Text style={[styles.fieldLabel, { color: theme.muted }]}>Type</Text>
							<View style={styles.wrapRow}>
								{types.map((t) => (
									<TouchableOpacity
										key={getLookupId(t)}
										onPress={() => {
											setFormType(t.name);
											setFormCategory('');
											setFormSubCategory('');
										}}
										style={[
											styles.chip,
											{
												backgroundColor: formType === t.name ? theme.primary : theme.surface2,
												borderColor: theme.border
											}
										]}
									>
										<Text
											style={{
												fontSize: 12,
												fontWeight: '600',
												color: formType === t.name ? '#fff' : theme.text
											}}
										>
											{t.name}
										</Text>
									</TouchableOpacity>
								))}
							</View>

							<Text style={[styles.fieldLabel, { color: theme.muted }]}>Account</Text>
							<View style={styles.wrapRow}>
								{accounts.map((a) => (
									<TouchableOpacity
										key={getLookupId(a)}
										onPress={() => setFormAccount(a.name)}
										style={[
											styles.chip,
											{
												backgroundColor:
													formAccount === a.name ? theme.primaryTint : theme.surface2,
												borderColor: formAccount === a.name ? theme.primary : theme.border
											}
										]}
									>
										<Text
											style={{
												fontSize: 11,
												fontWeight: '600',
												color: formAccount === a.name ? theme.primary : theme.text
											}}
										>
											{a.name}
										</Text>
									</TouchableOpacity>
								))}
							</View>

							<Text style={[styles.fieldLabel, { color: theme.muted }]}>Category</Text>
							<View style={styles.wrapRow}>
								{availableCategories.map((c) => (
									<TouchableOpacity
										key={getLookupId(c)}
										onPress={() => {
											setFormCategory(c.name);
											setFormSubCategory('');
										}}
										style={[
											styles.chip,
											{
												backgroundColor:
													formCategory === c.name ? theme.primaryTint : theme.surface2,
												borderColor: formCategory === c.name ? theme.primary : theme.border
											}
										]}
									>
										<Text
											style={{
												fontSize: 11,
												fontWeight: '600',
												color: formCategory === c.name ? theme.primary : theme.text
											}}
										>
											{c.name}
										</Text>
									</TouchableOpacity>
								))}
							</View>

							{formType && formCategory && availableSubCategories.length > 0 && (
								<>
									<Text style={[styles.fieldLabel, { color: theme.muted }]}>Sub-category</Text>
									<View style={styles.wrapRow}>
										{availableSubCategories.map((s) => (
											<TouchableOpacity
												key={getLookupId(s)}
												onPress={() => setFormSubCategory(s.name)}
												style={[
													styles.chip,
													{
														backgroundColor:
															formSubCategory === s.name
																? theme.primaryTint
																: theme.surface2,
														borderColor:
															formSubCategory === s.name ? theme.primary : theme.border
													}
												]}
											>
												<Text
													style={{
														fontSize: 11,
														fontWeight: '600',
														color: formSubCategory === s.name ? theme.primary : theme.text
													}}
												>
													{s.name}
												</Text>
											</TouchableOpacity>
										))}
									</View>
								</>
							)}

							<Text style={[styles.fieldLabel, { color: theme.muted }]}>Payment Mode</Text>
							<View style={styles.wrapRow}>
								{paymentModes.map((p) => (
									<TouchableOpacity
										key={getLookupId(p)}
										onPress={() => setFormPaymentMode(p.name)}
										style={[
											styles.chip,
											{
												backgroundColor:
													formPaymentMode === p.name ? theme.primaryTint : theme.surface2,
												borderColor: formPaymentMode === p.name ? theme.primary : theme.border
											}
										]}
									>
										<Text
											style={{
												fontSize: 11,
												fontWeight: '600',
												color: formPaymentMode === p.name ? theme.primary : theme.text
											}}
										>
											{p.name}
										</Text>
									</TouchableOpacity>
								))}
							</View>

							<TouchableOpacity
								onPress={submitForm}
								disabled={saving}
								style={[
									styles.submitBtn,
									{ backgroundColor: theme.primary, opacity: saving ? 0.7 : 1 }
								]}
							>
								{saving ? (
									<ActivityIndicator color="#fff" />
								) : (
									<Text style={styles.submitText}>
										{editingTx ? 'Save Changes' : 'Add Transaction'}
									</Text>
								)}
							</TouchableOpacity>
						</ScrollView>
					</View>
					{renderDatePicker(['form'])}
				</View>
			</Modal>
		</View>
	);
}

const styles = StyleSheet.create({
	container: { padding: 16, paddingBottom: 100, gap: 12 },
	topBar: { flexDirection: 'row', alignItems: 'center', gap: 10 },
	segment: { flexDirection: 'row', padding: 4, borderRadius: 12, borderWidth: 1 },
	segmentBtn: { flex: 1, paddingVertical: 8, borderRadius: 9, alignItems: 'center' },
	iconFilterBtn: {
		width: 42,
		height: 42,
		borderRadius: 12,
		borderWidth: 1,
		alignItems: 'center',
		justifyContent: 'center'
	},
	filterBadge: {
		position: 'absolute',
		top: -4,
		right: -4,
		minWidth: 16,
		height: 16,
		borderRadius: 8,
		alignItems: 'center',
		justifyContent: 'center',
		paddingHorizontal: 4
	},
	filterBadgeText: { color: '#fff', fontSize: 10, fontWeight: '700' },
	errorCard: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, borderRadius: 12 },
	emptyCard: { borderRadius: 14, borderWidth: 1, padding: 24, alignItems: 'center' },
	searchBox: {
		flexDirection: 'row',
		alignItems: 'center',
		gap: 8,
		borderWidth: 1,
		borderRadius: 10,
		paddingHorizontal: 12,
		height: 42
	},
	searchInput: { flex: 1, fontSize: 13 },
	chipRow: { flexDirection: 'row', gap: 8 },
	wrapRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 10 },
	chip: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: 10, borderWidth: 1 },
	card: {
		borderRadius: 14,
		borderWidth: 1,
		padding: 14,
		flexDirection: 'row',
		justifyContent: 'space-between',
		gap: 10
	},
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
	fab: {
		position: 'absolute',
		right: 16,
		bottom: 16,
		width: 52,
		height: 52,
		borderRadius: 16,
		alignItems: 'center',
		justifyContent: 'center',
		elevation: 6
	},
	modalToast: {
		position: 'absolute',
		top: 56,
		left: 20,
		right: 20,
		paddingHorizontal: 16,
		paddingVertical: 10,
		borderRadius: 12,
		elevation: 12,
		zIndex: 999
	},
	modalOverlay: { flex: 1, backgroundColor: 'rgba(13,21,40,0.55)', justifyContent: 'flex-end' },
	modalSheet: { borderTopLeftRadius: 22, borderTopRightRadius: 22, borderWidth: 1, maxHeight: '88%' },
	modalHeader: {
		flexDirection: 'row',
		justifyContent: 'space-between',
		alignItems: 'center',
		padding: 16,
		borderBottomWidth: 1
	},
	modalTitle: { fontSize: 16, fontWeight: '700' },
	modalBody: { padding: 16, paddingBottom: 32, gap: 8 },
	fieldLabel: { fontSize: 11, fontWeight: '600', marginTop: 6, marginBottom: 4 },
	input: { height: 42, borderWidth: 1, borderRadius: 9, paddingHorizontal: 12, fontSize: 13 },
	row2: { flexDirection: 'row', gap: 10 },
	submitBtn: { height: 44, borderRadius: 10, alignItems: 'center', justifyContent: 'center', marginTop: 16 },
	secondaryBtn: { flex: 1, borderWidth: 1 },
	submitText: { color: '#fff', fontSize: 13, fontWeight: '600' },
	dateBtn: {
		height: 42,
		borderWidth: 1,
		borderRadius: 9,
		paddingHorizontal: 12,
		flexDirection: 'row',
		alignItems: 'center',
		justifyContent: 'space-between',
	},
});
