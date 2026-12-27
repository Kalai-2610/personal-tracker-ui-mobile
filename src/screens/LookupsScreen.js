import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
	View,
	Text,
	TextInput,
	TouchableOpacity,
	ScrollView,
	Modal,
	ActivityIndicator,
	StyleSheet
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { formatDateShort } from '../utils/formatters';
import { listLookups, createLookup, updateLookup, deleteLookup } from '../services/api';

const LOOKUP_TYPES = [
	{ id: 'account', label: 'Accounts' },
	{ id: 'type', label: 'Types' },
	{ id: 'category', label: 'Categories' },
	{ id: 'sub_category', label: 'Sub-categories' },
	{ id: 'payment_mode', label: 'Payment Modes' }
];

export default function LookupsScreen({ theme, onToast, toast, onModalChange }) {
	const [activeType, setActiveType] = useState('account');
	const [parentFilterId, setParentFilterId] = useState(null);
	const [search, setSearch] = useState('');
	const [lookups, setLookups] = useState([]);
	const [loading, setLoading] = useState(true);
	const [error, setError] = useState('');

	const [formVisible, setFormVisible] = useState(false);
	const [saving, setSaving] = useState(false);
	const [editingItem, setEditingItem] = useState(null);
	const [formName, setFormName] = useState('');
	const [formParentId, setFormParentId] = useState(null);

	const loadLookups = useCallback(async () => {
		setLoading(true);
		setError('');
		try {
			const res = await listLookups({ size: 200 });
			const items = res?.data || res?.rows || res || [];
			setLookups(Array.isArray(items) ? items : []);
		} catch (err) {
			setError(err?.message || 'Failed to load lookups.');
		} finally {
			setLoading(false);
		}
	}, []);

	useEffect(() => {
		loadLookups();
	}, [loadLookups]);

	useEffect(() => {
		onModalChange?.(formVisible);
		return () => onModalChange?.(false);
	}, [formVisible, onModalChange]);

	const parentFilter = useMemo(
		() => (parentFilterId ? lookups.find((l) => (l._id || l.id) === parentFilterId) : null),
		[lookups, parentFilterId]
	);

	const filtered = useMemo(() => {
		const q = search.trim().toLowerCase();
		return lookups
			.filter((l) => {
				if (l.type !== activeType) return false;
				const pid = l.parent_id ?? l.parentId ?? null;
				if (parentFilter && pid !== (parentFilter._id || parentFilter.id)) return false;
				if (
					q &&
					!String(l.name || '')
						.toLowerCase()
						.includes(q)
				)
					return false;
				return true;
			})
			.sort((a, b) => String(a.name || '').localeCompare(String(b.name || '')));
	}, [lookups, activeType, parentFilter, search]);

	const parentType = activeType === 'category' ? 'type' : activeType === 'sub_category' ? 'category' : null;
	const availableParents = useMemo(
		() => (parentType ? lookups.filter((l) => l.type === parentType) : []),
		[lookups, parentType]
	);

	const openAdd = () => {
		setEditingItem(null);
		setFormName('');
		setFormParentId(parentFilterId || (availableParents[0]?._id ?? availableParents[0]?.id ?? null));
		setFormVisible(true);
	};

	const openEdit = (item) => {
		setEditingItem(item);
		setFormName(item.name || '');
		setFormParentId(item.parent_id ?? item.parentId ?? null);
		setFormVisible(true);
	};

	const submitForm = async () => {
		if (!formName.trim()) {
			onToast('Name is required.', 'error');
			return;
		}
		setSaving(true);
		try {
			const payload = {
				type: editingItem ? editingItem.type : activeType,
				name: formName.trim(),
				parent_id: formParentId || undefined
			};
			if (editingItem) {
				await updateLookup(editingItem._id || editingItem.id, payload);
				onToast('Lookup updated');
			} else {
				await createLookup(payload);
				onToast('Lookup added');
			}
			setFormVisible(false);
			loadLookups();
		} catch (err) {
			onToast(err?.message || 'Failed to save lookup.', 'error');
		} finally {
			setSaving(false);
		}
	};

	const handleDelete = async (id) => {
		try {
			await deleteLookup(id);
			onToast('Lookup deleted');
			loadLookups();
		} catch (err) {
			onToast(err?.message || 'Failed to delete lookup.', 'error');
		}
	};

	return (
		<View style={{ flex: 1 }}>
			<ScrollView contentContainerStyle={styles.container} showsVerticalScrollIndicator={false}>
				<ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
					{LOOKUP_TYPES.map((t) => {
						const active = activeType === t.id;
						return (
							<TouchableOpacity
								key={t.id}
								onPress={() => {
									setActiveType(t.id);
									setParentFilterId(null);
								}}
								style={[
									styles.chip,
									{
										backgroundColor: active ? theme.primary : theme.surface,
										borderColor: active ? theme.primary : theme.border
									}
								]}
							>
								<Text style={{ fontSize: 12, fontWeight: '600', color: active ? '#fff' : theme.muted }}>
									{t.label}
								</Text>
							</TouchableOpacity>
						);
					})}
				</ScrollView>

				{error ? (
					<View style={[styles.errorCard, { backgroundColor: theme.dangerBg }]}>
						<Text style={{ color: theme.danger, fontSize: 12, flex: 1 }}>{error}</Text>
						<TouchableOpacity onPress={loadLookups}>
							<Text style={{ color: theme.danger, fontSize: 12, fontWeight: '700' }}>Retry</Text>
						</TouchableOpacity>
					</View>
				) : null}

				{parentFilter && (
					<View style={[styles.parentBanner, { backgroundColor: theme.primaryTint }]}>
						<Text style={{ fontSize: 12, color: theme.primary }}>
							Parent: <Text style={{ fontWeight: '700' }}>{parentFilter.name}</Text>
						</Text>
						<TouchableOpacity onPress={() => setParentFilterId(null)}>
							<Text
								style={{
									fontSize: 12,
									fontWeight: '700',
									color: theme.primary,
									textDecorationLine: 'underline'
								}}
							>
								Clear
							</Text>
						</TouchableOpacity>
					</View>
				)}

				<View style={[styles.searchBox, { backgroundColor: theme.surface, borderColor: theme.border }]}>
					<Ionicons name="search" size={16} color={theme.muted} />
					<TextInput
						value={search}
						onChangeText={setSearch}
						placeholder={`Search ${activeType.replace('_', ' ')}...`}
						placeholderTextColor={theme.placeholder}
						style={[styles.searchInput, { color: theme.text }]}
					/>
				</View>

				{loading ? (
					<ActivityIndicator style={{ marginTop: 28 }} color={theme.primary} />
				) : filtered.length === 0 ? (
					<View style={[styles.emptyCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
						<Text style={{ color: theme.muted, fontSize: 13 }}>No lookup items found.</Text>
					</View>
				) : (
					filtered.map((item) => {
						const itemId = item._id || item.id;
						const pid = item.parent_id ?? item.parentId ?? null;
						const parent = pid ? lookups.find((p) => (p._id || p.id) === pid) : null;
						const canDrill = item.type === 'type' || item.type === 'category';
						return (
							<View
								key={itemId}
								style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}
							>
								<View style={{ flex: 1 }}>
									<Text style={[styles.name, { color: theme.text }]}>{item.name}</Text>
									<Text style={[styles.meta, { color: theme.muted }]}>
										{parent ? `Parent: ${parent.name} · ` : ''}Updated{' '}
										{formatDateShort(item.updated_at || item.updatedAt)}
									</Text>
								</View>
								<View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
									{canDrill && (
										<TouchableOpacity
											onPress={() => {
												setActiveType(item.type === 'type' ? 'category' : 'sub_category');
												setParentFilterId(itemId);
											}}
											style={[
												styles.drillBtn,
												{ backgroundColor: theme.surface2, borderColor: theme.border }
											]}
										>
											<Text style={{ fontSize: 11, fontWeight: '600', color: theme.text }}>
												Children
											</Text>
										</TouchableOpacity>
									)}
									<TouchableOpacity onPress={() => openEdit(item)} style={styles.iconAction}>
										<Ionicons name="pencil" size={15} color={theme.muted} />
									</TouchableOpacity>
									<TouchableOpacity onPress={() => handleDelete(itemId)} style={styles.iconAction}>
										<Ionicons name="trash-outline" size={15} color={theme.danger} />
									</TouchableOpacity>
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
								{editingItem ? 'Edit Lookup' : 'New Lookup'}
							</Text>
							<TouchableOpacity onPress={() => setFormVisible(false)}>
								<Ionicons name="close" size={22} color={theme.muted} />
							</TouchableOpacity>
						</View>
						<View style={styles.modalBody}>
							{availableParents.length > 0 && (
								<>
									<Text style={[styles.fieldLabel, { color: theme.muted }]}>
										Parent ({parentType})
									</Text>
									<View style={styles.wrapRow}>
										{availableParents.map((p) => {
											const pId = p._id || p.id;
											return (
												<TouchableOpacity
													key={pId}
													onPress={() => setFormParentId(pId)}
													style={[
														styles.chip,
														{
															backgroundColor:
																formParentId === pId
																	? theme.primaryTint
																	: theme.surface2,
															borderColor:
																formParentId === pId ? theme.primary : theme.border
														}
													]}
												>
													<Text
														style={{
															fontSize: 11,
															fontWeight: '600',
															color: formParentId === pId ? theme.primary : theme.text
														}}
													>
														{p.name}
													</Text>
												</TouchableOpacity>
											);
										})}
									</View>
								</>
							)}

							<Text style={[styles.fieldLabel, { color: theme.muted }]}>Name</Text>
							<TextInput
								value={formName}
								onChangeText={setFormName}
								placeholder="Enter name"
								placeholderTextColor={theme.placeholder}
								style={[
									styles.input,
									{ backgroundColor: theme.surface2, borderColor: theme.border, color: theme.text }
								]}
							/>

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
									<Text style={styles.submitText}>{editingItem ? 'Save Lookup' : 'Add Lookup'}</Text>
								)}
							</TouchableOpacity>
						</View>
					</View>
				</View>
			</Modal>
		</View>
	);
}

const styles = StyleSheet.create({
	container: { padding: 16, paddingBottom: 100, gap: 12 },
	chip: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 10, borderWidth: 1 },
	errorCard: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, borderRadius: 12 },
	emptyCard: { borderRadius: 14, borderWidth: 1, padding: 24, alignItems: 'center' },
	wrapRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 10 },
	parentBanner: {
		flexDirection: 'row',
		justifyContent: 'space-between',
		alignItems: 'center',
		paddingHorizontal: 12,
		paddingVertical: 10,
		borderRadius: 10
	},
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
	card: {
		borderRadius: 14,
		borderWidth: 1,
		padding: 14,
		flexDirection: 'row',
		alignItems: 'center',
		justifyContent: 'space-between',
		gap: 10
	},
	name: { fontSize: 14, fontWeight: '600' },
	meta: { fontSize: 11, marginTop: 2 },
	drillBtn: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 8, borderWidth: 1 },
	iconAction: { padding: 4 },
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
	modalSheet: { borderTopLeftRadius: 22, borderTopRightRadius: 22, borderWidth: 1 },
	modalHeader: {
		flexDirection: 'row',
		justifyContent: 'space-between',
		alignItems: 'center',
		padding: 16,
		borderBottomWidth: 1
	},
	modalTitle: { fontSize: 16, fontWeight: '700' },
	modalBody: { padding: 16, paddingBottom: 32, gap: 6 },
	fieldLabel: { fontSize: 11, fontWeight: '600', marginTop: 6, marginBottom: 4 },
	input: { height: 42, borderWidth: 1, borderRadius: 9, paddingHorizontal: 12, fontSize: 13 },
	submitBtn: { height: 44, borderRadius: 10, alignItems: 'center', justifyContent: 'center', marginTop: 16 },
	submitText: { color: '#fff', fontSize: 13, fontWeight: '600' }
});
