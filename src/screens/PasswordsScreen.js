import React, { useCallback, useEffect, useState } from 'react';
import {
	View,
	Text,
	TextInput,
	TouchableOpacity,
	ScrollView,
	Modal,
	ActivityIndicator,
	Linking,
	StyleSheet
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Clipboard from 'expo-clipboard';
import { listPasswords, createPassword, updatePassword, deletePassword } from '../services/api';
import { encryptWithPublicKey, decryptWithPrivateKey } from '../services/encryption';

export default function PasswordsScreen({ theme, encryptionKeys, onGenerateKey, onOpenEncryptionModal, onToast, toast, onModalChange }) {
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
	const [showFormPassword, setShowFormPassword] = useState(false);
	const [decrypted, setDecrypted] = useState({});

	useEffect(() => {
		setDecrypted({});
		setRevealed({});
	}, [encryptionKeys?.privateKey]);

	useEffect(() => {
		onModalChange?.(formVisible);
		return () => onModalChange?.(false);
	}, [formVisible, onModalChange]);

	const loadPasswords = useCallback(async () => {
		setLoading(true);
		setError('');
		try {
			const res = await listPasswords({
				search: search.trim() || undefined,
				type: typeFilter !== 'all' ? typeFilter : undefined,
				page: 1,
				size: 50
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
		setShowFormPassword(false);
		setFormVisible(true);
	};

	const openEdit = (item) => {
		const itemId = item._id || item.id;
		let plainPassword = decrypted[itemId] || '';
		if (!plainPassword && item.password) {
			try {
				plainPassword = decryptWithPrivateKey(item.password, encryptionKeys?.privateKey);
				setDecrypted((prev) => ({ ...prev, [itemId]: plainPassword }));
			} catch (err) {
				onToast(err?.message || 'Unable to decrypt password with current key.', 'error');
				return;
			}
		}
		setEditingPw(item);
		setFormType(item.type || 'personal');
		setFormName(item.name || '');
		setFormWebsite(item.website || '');
		setFormLoginId(item.loginId || item.username || item.user_id || (item._id ? item.id : '') || '');
		setFormPassword(plainPassword);
		setShowFormPassword(false);
		setFormVisible(true);
	};

	const submitForm = async () => {
		if (!formName.trim() || !formLoginId.trim() || !formPassword) {
			onToast('Name, Login ID, and Password are required.', 'error');
			return;
		}
		if (!encryptionKeys?.publicKey) {
			onToast('Public encryption key is missing. Generate or import keys in Profile.', 'error');
			return;
		}
		setSaving(true);
		try {
			const encryptedPassword = encryptWithPublicKey(formPassword, encryptionKeys.publicKey);
			const payload = {
				type: formType,
				name: formName.trim(),
				website: formWebsite.trim(),
				id: formLoginId.trim(),
				password: encryptedPassword,
			};
			if (editingPw) {
				const editId = editingPw._id || editingPw.id;
				await updatePassword(editId, payload);
				setDecrypted((prev) => ({ ...prev, [editId]: formPassword }));
				onToast('Password updated');
			} else {
				await createPassword(payload);
				onToast('Password saved');
			}
			setFormVisible(false);
			loadPasswords();
		} catch (err) {
			onToast(err?.message || 'Failed to save password.', 'error');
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
			onToast(err?.message || 'Failed to delete password.', 'error');
		}
	};

	const copyPassword = async (item) => {
		const itemId = item._id || item.id;
		try {
			const plain =
				decrypted[itemId] || decryptWithPrivateKey(item.password, encryptionKeys?.privateKey);
			setDecrypted((prev) => ({ ...prev, [itemId]: plain }));
			await Clipboard.setStringAsync(String(plain || ''));
			onToast('Password copied to clipboard');
		} catch (err) {
			onToast(err?.message || 'Unable to decrypt password with current key.', 'error');
		}
	};

	const openWebsite = async (website) => {
		if (!website) return;
		const url = /^https?:\/\//i.test(website) ? website : `https://${website}`;
		try {
			await Linking.openURL(url);
		} catch (_) {
			onToast('Unable to open website');
		}
	};

	const toggleReveal = (item) => {
		const itemId = item._id || item.id;
		if (revealed[itemId]) {
			setRevealed((r) => ({ ...r, [itemId]: false }));
			return;
		}
		try {
			if (!decrypted[itemId]) {
				const plain = decryptWithPrivateKey(item.password, encryptionKeys?.privateKey);
				setDecrypted((prev) => ({ ...prev, [itemId]: plain }));
			}
			setRevealed((r) => ({ ...r, [itemId]: true }));
		} catch (err) {
			onToast(err?.message || 'Unable to decrypt password with current key.', 'error');
		}
	};

	return (
		<View style={{ flex: 1 }}>
			<ScrollView contentContainerStyle={styles.container} showsVerticalScrollIndicator={false}>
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
									{
										backgroundColor: active ? theme.primary : theme.surface,
										borderColor: active ? theme.primary : theme.border
									}
								]}
							>
								<Text
									style={{
										fontSize: 12,
										fontWeight: '600',
										color: active ? '#fff' : theme.muted,
										textTransform: 'capitalize'
									}}
								>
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
						const loginDisplay = item.id || item.loginId || item.username || item.user_id || '';
						const hasWebsite = !!item.website;
						const isWork = String(item.type).toLowerCase() === 'work';

						return (
							<View
								key={itemId}
								style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}
							>
								<View style={styles.cardRow}>
									<View style={{ flex: 1, minWidth: 0 }}>
										<View style={styles.nameRow}>
											<TouchableOpacity
												disabled={!hasWebsite}
												onPress={() => openWebsite(item.website)}
												style={styles.nameBtn}
											>
												<Text
													style={[
														styles.name,
														{ color: hasWebsite ? theme.primary : theme.text }
													]}
													numberOfLines={1}
												>
													{item.name}
												</Text>
												{hasWebsite && (
													<Ionicons name="open-outline" size={13} color={theme.primary} />
												)}
											</TouchableOpacity>
											<View
												style={[
													styles.badge,
													{ backgroundColor: isWork ? theme.successBg : theme.primaryTint }
												]}
											>
												<Text
													style={{
														fontSize: 10,
														fontWeight: '700',
														color: isWork ? theme.success : theme.primary,
														textTransform: 'capitalize'
													}}
												>
													{item.type}
												</Text>
											</View>
										</View>
										{loginDisplay ? (
											<Text style={[styles.loginId, { color: theme.muted }]} numberOfLines={1}>
												{loginDisplay}
											</Text>
										) : null}
									</View>

									<View style={styles.actions}>
										<TouchableOpacity
											onPress={() => toggleReveal(item)}
											style={styles.iconAction}
										>
											<Ionicons
												name={isRev ? 'eye-off-outline' : 'eye-outline'}
												size={17}
												color={theme.muted}
											/>
										</TouchableOpacity>
										<TouchableOpacity
											onPress={() => copyPassword(item)}
											style={styles.iconAction}
										>
											<Ionicons name="copy-outline" size={17} color={theme.primary} />
										</TouchableOpacity>
										<TouchableOpacity onPress={() => openEdit(item)} style={styles.iconAction}>
											<Ionicons name="pencil" size={15} color={theme.muted} />
										</TouchableOpacity>
										<TouchableOpacity
											onPress={() => handleDelete(itemId)}
											style={styles.iconAction}
										>
											<Ionicons name="trash-outline" size={15} color={theme.danger} />
										</TouchableOpacity>
									</View>
								</View>

								{isRev && (
									<View
										style={[
											styles.revealedBox,
											{ backgroundColor: theme.surface2, borderColor: theme.border }
										]}
									>
										<Text style={[styles.secretText, { color: theme.text }]} selectable>
											{decrypted[itemId] || ''}
										</Text>
									</View>
								)}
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
										style={[
											styles.chip,
											{
												backgroundColor: formType === t ? theme.primary : theme.surface2,
												borderColor: theme.border
											}
										]}
									>
										<Text
											style={{
												fontSize: 12,
												fontWeight: '600',
												color: formType === t ? '#fff' : theme.text,
												textTransform: 'capitalize'
											}}
										>
											{t}
										</Text>
									</TouchableOpacity>
								))}
							</View>

							<Text style={[styles.fieldLabel, { color: theme.muted }]}>Name</Text>
							<TextInput
								value={formName}
								onChangeText={setFormName}
								placeholder="e.g. GitHub"
								placeholderTextColor={theme.placeholder}
								style={[
									styles.input,
									{ backgroundColor: theme.surface2, borderColor: theme.border, color: theme.text }
								]}
							/>

							<Text style={[styles.fieldLabel, { color: theme.muted }]}>Website</Text>
							<TextInput
								value={formWebsite}
								onChangeText={setFormWebsite}
								placeholder="https://example.com"
								placeholderTextColor={theme.placeholder}
								autoCapitalize="none"
								style={[
									styles.input,
									{ backgroundColor: theme.surface2, borderColor: theme.border, color: theme.text }
								]}
							/>

							<Text style={[styles.fieldLabel, { color: theme.muted }]}>Login ID</Text>
							<TextInput
								value={formLoginId}
								onChangeText={setFormLoginId}
								placeholder="username or email"
								placeholderTextColor={theme.placeholder}
								autoCapitalize="none"
								style={[
									styles.input,
									{ backgroundColor: theme.surface2, borderColor: theme.border, color: theme.text }
								]}
							/>

							<Text style={[styles.fieldLabel, { color: theme.muted }]}>Password</Text>
							<View style={styles.pwRow}>
								<TextInput
									value={formPassword}
									onChangeText={setFormPassword}
									secureTextEntry={!showFormPassword}
									placeholder="Strong password"
									placeholderTextColor={theme.placeholder}
									style={[
										styles.input,
										{
											flex: 1,
											paddingRight: 42,
											backgroundColor: theme.surface2,
											borderColor: theme.border,
											color: theme.text
										}
									]}
								/>
								<TouchableOpacity onPress={() => setShowFormPassword((v) => !v)} style={styles.eyeBtn}>
									<Ionicons
										name={showFormPassword ? 'eye-off' : 'eye'}
										size={18}
										color={theme.muted}
									/>
								</TouchableOpacity>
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
										{editingPw ? 'Save Password' : 'Add Password'}
									</Text>
								)}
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
	activeBanner: {
		flexDirection: 'row',
		alignItems: 'center',
		justifyContent: 'space-between',
		borderRadius: 12,
		paddingHorizontal: 12,
		paddingVertical: 10,
		gap: 8
	},
	errorCard: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, borderRadius: 12 },
	emptyCard: { borderRadius: 14, borderWidth: 1, padding: 24, alignItems: 'center' },
	smallBtn: { paddingHorizontal: 10, paddingVertical: 7, borderRadius: 8 },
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
	chip: { paddingHorizontal: 14, paddingVertical: 7, borderRadius: 10, borderWidth: 1 },
	card: { borderRadius: 14, borderWidth: 1, padding: 14, gap: 8 },
	cardRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
	nameRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 8 },
	nameBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, maxWidth: '75%' },
	name: { fontSize: 14, fontWeight: '600' },
	badge: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999 },
	loginId: { fontSize: 12, marginTop: 3 },
	actions: { flexDirection: 'row', alignItems: 'center', gap: 6 },
	iconAction: { padding: 4 },
	revealedBox: { paddingHorizontal: 10, paddingVertical: 7, borderRadius: 8, borderWidth: 1 },
	secretText: { fontSize: 12, fontFamily: 'monospace' },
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
	modalBody: { padding: 16, paddingBottom: 32, gap: 6 },
	pwRow: { position: 'relative', flexDirection: 'row', alignItems: 'center' },
	eyeBtn: { position: 'absolute', right: 12, padding: 4 },
	fieldLabel: { fontSize: 11, fontWeight: '600', marginTop: 6, marginBottom: 4 },
	input: { height: 42, borderWidth: 1, borderRadius: 9, paddingHorizontal: 12, fontSize: 13 },
	submitBtn: { height: 44, borderRadius: 10, alignItems: 'center', justifyContent: 'center', marginTop: 16 },
	submitText: { color: '#fff', fontSize: 13, fontWeight: '600' }
});
