import React, { useCallback, useEffect, useState } from 'react';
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
import { listUsers, createUser, updateUser, updateUserStatus } from '../services/api';

export default function UsersScreen({ theme, onToast, toast, onModalChange }) {
	const [statusFilter, setStatusFilter] = useState('active');
	const [search, setSearch] = useState('');
	const [users, setUsers] = useState([]);
	const [loading, setLoading] = useState(true);
	const [error, setError] = useState('');

	const [formVisible, setFormVisible] = useState(false);
	const [saving, setSaving] = useState(false);
	const [editingUser, setEditingUser] = useState(null);
	const [formName, setFormName] = useState('');
	const [formEmail, setFormEmail] = useState('');
	const [formPassword, setFormPassword] = useState('');

	useEffect(() => {
		onModalChange?.(formVisible);
		return () => onModalChange?.(false);
	}, [formVisible, onModalChange]);

	const loadUsers = useCallback(async () => {
		setLoading(true);
		setError('');
		try {
			const res = await listUsers({
				...(statusFilter === 'deactivated' ? { is_active: 0 } : {}),
				search: search.trim() || undefined,
				page: 1,
				size: 50
			});
			const items = res?.data || res?.rows || res || [];
			const list = (Array.isArray(items) ? items : []).filter((u) => {
				const active = u.is_active !== undefined ? Boolean(u.is_active) : u.status === 'active';
				return statusFilter === 'active' ? active : !active;
			});
			setUsers(list);
		} catch (err) {
			setError(err?.message || 'Failed to load users.');
		} finally {
			setLoading(false);
		}
	}, [statusFilter, search]);

	useEffect(() => {
		loadUsers();
	}, [loadUsers]);

	const openAdd = () => {
		setEditingUser(null);
		setFormName('');
		setFormEmail('');
		setFormPassword('');
		setFormVisible(true);
	};

	const openEdit = (u) => {
		setEditingUser(u);
		setFormName(u.name || '');
		setFormEmail(u.email || '');
		setFormVisible(true);
	};

	const submitForm = async () => {
		if (!formName.trim() || !formEmail.trim()) {
			onToast('Name and Email are required.', 'error');
			return;
		}
		if (!editingUser && formPassword.length < 8) {
			onToast('Password must be at least 8 characters.', 'error');
			return;
		}
		setSaving(true);
		try {
			const payload = { name: formName.trim(), email: formEmail.trim() };
			if (editingUser) {
				await updateUser(editingUser._id || editingUser.id, payload);
				onToast('User updated');
			} else {
				await createUser({ ...payload, password: formPassword });
				onToast('User created');
			}
			setFormVisible(false);
			loadUsers();
		} catch (err) {
			onToast(err?.message || 'Failed to save user.', 'error');
		} finally {
			setSaving(false);
		}
	};

	const handleToggleStatus = async (u) => {
		if (u.isSystem) return;
		const currentlyActive = u.is_active !== undefined ? Boolean(u.is_active) : u.status === 'active';
		const nextActive = !currentlyActive;
		try {
			await updateUserStatus(u._id || u.id, nextActive);
			onToast(`User ${nextActive ? 'reactivated' : 'deactivated'}`);
			loadUsers();
		} catch (err) {
			onToast(err?.message || 'Failed to update user status.', 'error');
		}
	};

	return (
		<View style={{ flex: 1 }}>
			<ScrollView contentContainerStyle={styles.container} showsVerticalScrollIndicator={false}>
				<View style={[styles.segment, { backgroundColor: theme.surface2, borderColor: theme.border }]}>
					{['active', 'deactivated'].map((st) => (
						<TouchableOpacity
							key={st}
							onPress={() => setStatusFilter(st)}
							style={[styles.segmentBtn, statusFilter === st && { backgroundColor: theme.surface }]}
						>
							<Text
								style={{
									fontSize: 12,
									fontWeight: '600',
									color: statusFilter === st ? theme.text : theme.muted,
									textTransform: 'capitalize'
								}}
							>
								{st}
							</Text>
						</TouchableOpacity>
					))}
				</View>

				{error ? (
					<View style={[styles.errorCard, { backgroundColor: theme.dangerBg }]}>
						<Text style={{ color: theme.danger, fontSize: 12, flex: 1 }}>{error}</Text>
						<TouchableOpacity onPress={loadUsers}>
							<Text style={{ color: theme.danger, fontSize: 12, fontWeight: '700' }}>Retry</Text>
						</TouchableOpacity>
					</View>
				) : null}

				<View style={[styles.searchBox, { backgroundColor: theme.surface, borderColor: theme.border }]}>
					<Ionicons name="search" size={16} color={theme.muted} />
					<TextInput
						value={search}
						onChangeText={setSearch}
						placeholder="Search users by name or email..."
						placeholderTextColor={theme.placeholder}
						style={[styles.searchInput, { color: theme.text }]}
					/>
				</View>

				{loading ? (
					<ActivityIndicator style={{ marginTop: 28 }} color={theme.primary} />
				) : users.length === 0 ? (
					<View style={[styles.emptyCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
						<Text style={{ color: theme.muted, fontSize: 13 }}>No users found.</Text>
					</View>
				) : (
					users.map((u) => {
						const uid = u._id || u.id;
						const isActive = u.is_active !== undefined ? Boolean(u.is_active) : u.status === 'active';
						return (
							<View
								key={uid}
								style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}
							>
								<View style={{ flex: 1 }}>
									<View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
										<Text style={[styles.name, { color: theme.text }]}>{u.name}</Text>
										{u.isSystem && (
											<View style={styles.sysBadge}>
												<Text style={{ fontSize: 10, fontWeight: '700', color: '#b45309' }}>
													System
												</Text>
											</View>
										)}
									</View>
									<Text style={[styles.email, { color: theme.muted }]}>{u.email}</Text>
								</View>
								<View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
									<TouchableOpacity onPress={() => openEdit(u)} style={{ padding: 4 }}>
										<Ionicons name="pencil" size={15} color={theme.muted} />
									</TouchableOpacity>
									{!u.isSystem && (
										<TouchableOpacity
											onPress={() => handleToggleStatus(u)}
											style={[
												styles.statusBtn,
												{ backgroundColor: isActive ? theme.dangerBg : theme.successBg }
											]}
										>
											<Text
												style={{
													fontSize: 11,
													fontWeight: '600',
													color: isActive ? theme.danger : theme.success
												}}
											>
												{isActive ? 'Deactivate' : 'Reactivate'}
											</Text>
										</TouchableOpacity>
									)}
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
								{editingUser ? 'Edit User' : 'New User'}
							</Text>
							<TouchableOpacity onPress={() => setFormVisible(false)}>
								<Ionicons name="close" size={22} color={theme.muted} />
							</TouchableOpacity>
						</View>
						<View style={styles.modalBody}>
							<Text style={[styles.fieldLabel, { color: theme.muted }]}>Full Name</Text>
							<TextInput
								value={formName}
								onChangeText={setFormName}
								placeholder="Enter full name"
								placeholderTextColor={theme.placeholder}
								style={[
									styles.input,
									{ backgroundColor: theme.surface2, borderColor: theme.border, color: theme.text }
								]}
							/>
							<Text style={[styles.fieldLabel, { color: theme.muted }]}>Email</Text>
							<TextInput
								value={formEmail}
								onChangeText={setFormEmail}
								placeholder="name@example.com"
								placeholderTextColor={theme.placeholder}
								autoCapitalize="none"
								style={[
									styles.input,
									{ backgroundColor: theme.surface2, borderColor: theme.border, color: theme.text }
								]}
							/>
							{!editingUser && (
								<>
									<Text style={[styles.fieldLabel, { color: theme.muted }]}>Password</Text>
									<TextInput
										value={formPassword}
										onChangeText={setFormPassword}
										placeholder="At least 8 characters"
										placeholderTextColor={theme.placeholder}
										secureTextEntry
										style={[
											styles.input,
											{
												backgroundColor: theme.surface2,
												borderColor: theme.border,
												color: theme.text
											}
										]}
									/>
								</>
							)}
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
									<Text style={styles.submitText}>{editingUser ? 'Save User' : 'Create User'}</Text>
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
	segment: { flexDirection: 'row', padding: 4, borderRadius: 12, borderWidth: 1 },
	segmentBtn: { flex: 1, paddingVertical: 8, borderRadius: 9, alignItems: 'center' },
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
	sysBadge: { backgroundColor: '#fef3c7', paddingHorizontal: 7, paddingVertical: 2, borderRadius: 6 },
	email: { fontSize: 12, marginTop: 2 },
	statusBtn: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 8 },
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
