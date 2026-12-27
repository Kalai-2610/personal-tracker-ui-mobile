import React, { useEffect, useState, useRef } from 'react';
import {
	View,
	Text,
	TextInput,
	TouchableOpacity,
	Modal,
	StyleSheet,
	Alert,
	ActivityIndicator,
} from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system';
import * as Sharing from 'expo-sharing';

import { THEMES } from './src/theme/colors';
import { generateEncryptionKeyPair } from './src/services/encryption';
import {
	initApiConfig,
	getApiBaseUrl,
	signOut,
	changePassword,
} from './src/services/api';
import LoginScreen from './src/screens/LoginScreen';
import HomeScreen from './src/screens/HomeScreen';
import TransactionsScreen from './src/screens/TransactionsScreen';
import PasswordsScreen from './src/screens/PasswordsScreen';
import LookupsScreen from './src/screens/LookupsScreen';
import UsersScreen from './src/screens/UsersScreen';

export default function App() {
	const [ready, setReady] = useState(false);
	const [themeMode, setThemeMode] = useState('light');
	const [apiUrl, setApiUrl] = useState('http://localhost:3000');
	const [user, setUser] = useState(null);
	const [activeTab, setActiveTab] = useState('home');
	const [sessionSeconds, setSessionSeconds] = useState(1800);
	const [encryptionKeys, setEncryptionKeys] = useState(null);

	const [profileOpen, setProfileOpen] = useState(false);
	const [encModalOpen, setEncModalOpen] = useState(false);
	const [cpwModalOpen, setCpwModalOpen] = useState(false);
	const [oldPw, setOldPw] = useState('');
	const [newPw, setNewPw] = useState('');
	const [cpwLoading, setCpwLoading] = useState(false);
	const [toast, setToast] = useState({ msg: '', type: 'default' });
	const [screenModalOpen, setScreenModalOpen] = useState(false);
	const anyModalOpen = screenModalOpen || profileOpen || cpwModalOpen || encModalOpen;

	const toastTimerRef = useRef(null);

	const theme = THEMES[themeMode];

	const showToast = (msg, type = 'default') => {
		if (!msg) return;
		if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
		setToast({ msg: String(msg), type });
		toastTimerRef.current = setTimeout(() => {
			setToast({ msg: '', type: 'default' });
		}, 3200);
	};

	useEffect(() => {
		setScreenModalOpen(false);
	}, [activeTab]);

	useEffect(() => {
		(async () => {
			try {
				const cfg = await initApiConfig();
				setApiUrl(cfg.baseUrl || getApiBaseUrl());
				const savedTheme = await AsyncStorage.getItem('personalTrackerTheme');
				if (savedTheme === 'dark' || savedTheme === 'light') setThemeMode(savedTheme);
				const savedKeys = await AsyncStorage.getItem('personalTrackerEncryptionKeys');
				if (savedKeys) setEncryptionKeys(JSON.parse(savedKeys));
			} catch (_) { }
			setReady(true);
		})();
	}, []);

	useEffect(() => {
		if (!user) return undefined;
		const timer = setInterval(() => {
			setSessionSeconds((s) => (s > 0 ? s - 1 : 0));
		}, 1000);
		return () => clearInterval(timer);
	}, [user]);

	const toggleTheme = async () => {
		const next = themeMode === 'light' ? 'dark' : 'light';
		setThemeMode(next);
		try {
			await AsyncStorage.setItem('personalTrackerTheme', next);
		} catch (_) { }
	};

	const generateEncryptionKey = async () => {
		try {
			showToast('Generating 2048-bit RSA key pair...');
			const { publicKey, privateKey } = await generateEncryptionKeyPair();
			const keyObj = {
				createdAt: new Date().toISOString(),
				storedAt: Date.now(),
				userId: user?.Id,
				source: 'generated',
				status: 'RSA-OAEP 2048-bit active',
				publicKey,
				privateKey,
			};
			setEncryptionKeys(keyObj);
			await AsyncStorage.setItem('personalTrackerEncryptionKeys', JSON.stringify(keyObj));
			showToast('Encryption key pair generated');
		} catch (err) {
			showToast(err?.message || 'Failed to generate encryption keys.', 'error');
		}
	};

	const importEncryptionJson = async () => {
		try {
			const res = await DocumentPicker.getDocumentAsync({
				type: 'application/json',
				copyToCacheDirectory: true,
			});
			if (res.canceled || !res.assets?.length) return;
			const asset = res.assets[0];
			const raw = await FileSystem.readAsStringAsync(asset.uri);
			const parsed = JSON.parse(raw);
			if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
				Alert.alert('Invalid JSON', 'JSON file must contain an encryption key object.');
				return;
			}
			const keyData = parsed.keys && typeof parsed.keys === 'object' ? parsed.keys : parsed;
			const imported = {
				createdAt: keyData.createdAt || new Date().toISOString(),
				source: 'imported',
				userId: user?.Id,
				fileName: asset.name || 'encryption-keys.json',
				status: `Imported from ${asset.name || 'JSON'}`,
				publicKey: keyData.publicKey || keyData.public_key || keyData.pub || null,
				privateKey: keyData.privateKey || keyData.private_key || keyData.priv || null,
				raw: keyData,
			};
			setEncryptionKeys(imported);
			await AsyncStorage.setItem('personalTrackerEncryptionKeys', JSON.stringify(imported));
			setEncModalOpen(false);
			showToast('Encryption keys imported from JSON');
		} catch (err) {
			showToast(err?.message || 'Failed to generate encryption keys.', 'error');
		}
	};

	const exportEncryptionJson = async () => {
		if (!encryptionKeys) {
			showToast('No encryption keys to export');
			return;
		}
		try {
			const path = `${FileSystem.documentDirectory}personal-tracker-encryption-keys.json`;
			await FileSystem.writeAsStringAsync(path, JSON.stringify(encryptionKeys, null, 2));
			if (await Sharing.isAvailableAsync()) {
				await Sharing.shareAsync(path);
			} else {
				showToast('Saved to app documents');
			}
		} catch (err) {
			Alert.alert('Export Failed', err?.message || 'Unable to export JSON.');
		}
	};

	const clearEncryptionKeys = async () => {
		setEncryptionKeys(null);
		try {
			await AsyncStorage.removeItem('personalTrackerEncryptionKeys');
		} catch (_) { }
		setEncModalOpen(false);
		showToast('Encryption keys cleared');
	};

	const handleChangePassword = async () => {
		if (!oldPw || !newPw) {
			showToast('Enter both current and new password.', 'error');
			return;
		}
		setCpwLoading(true);
		try {
			await changePassword({ old_password: oldPw, new_password: newPw });
			setCpwModalOpen(false);
			setOldPw('');
			setNewPw('');
			showToast('Password updated');
		} catch (err) {
			showToast(err?.message || 'Failed to update password.', 'error');
		} finally {
			setCpwLoading(false);
		}
	};

	const handleSignOut = async () => {
		setProfileOpen(false);
		try {
			await signOut();
		} catch (_) { }
		setUser(null);
	};

	if (!ready) {
		return (
			<SafeAreaProvider>
				<View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: theme.bg }}>
					<ActivityIndicator color={theme.primary} />
				</View>
			</SafeAreaProvider>
		);
	}

	const tabs = user?.isSystem
		? [
			{ id: 'users', label: 'Users', icon: 'people-outline' }
		]
		: [
			{ id: 'home', label: 'Home', icon: 'home-outline' },
			{ id: 'transactions', label: 'Transactions', icon: 'swap-horizontal-outline' },
			{ id: 'passwords', label: 'Passwords', icon: 'key-outline' },
			{ id: 'lookups', label: 'Lookups', icon: 'layers-outline' },
		];

	const titles = {
		home: 'Accounts Summary',
		transactions: 'Transactions',
		passwords: 'Passwords Vault',
		lookups: 'Lookups',
		users: 'User Management',
	};

	const calcRemainingSeconds = (expireOn) => {
		if (!expireOn) return 1800;
		const ms = typeof expireOn === 'number'
			? (expireOn < 1e12 ? expireOn * 1000 : expireOn)
			: new Date(expireOn).getTime();
		if (Number.isNaN(ms)) return 1800;
		return Math.max(0, Math.floor((ms - Date.now()) / 1000));
	};

	const mm = String(Math.floor(sessionSeconds / 60)).padStart(2, '0');
	const ss = String(sessionSeconds % 60).padStart(2, '0');

	return (
		<SafeAreaProvider>
			<StatusBar style={themeMode === 'dark' ? 'light' : 'dark'} />
			{!user ? (
				<LoginScreen
					theme={theme}
					initialApiUrl={apiUrl}
					onToggleTheme={toggleTheme}
					onSignIn={async (u) => {
						try {
							const raw = await AsyncStorage.getItem('personalTrackerEncryptionKeys');
							if (raw) {
								const stored = JSON.parse(raw);
								const isDifferentUser =
									u?.userId && String(stored?.userId || '') !== String(u.userId);
								if (isDifferentUser) {
									await AsyncStorage.removeItem('personalTrackerEncryptionKeys');
									setEncryptionKeys(null);
								} else {
									setEncryptionKeys(stored);
								}
							} else {
								setEncryptionKeys(null);
							}
						} catch (_) { }
						setUser(u);
						setActiveTab(u.isSystem ? 'users' : 'home');
						setSessionSeconds(calcRemainingSeconds(u.expireOn));
					}}
				/>
			) : (
				<SafeAreaView style={[styles.safe, { backgroundColor: theme.bg }]} edges={['top', 'bottom']}>
					<View style={[styles.header, { backgroundColor: theme.surface, borderBottomColor: theme.border }]}>
						<View style={styles.headerLeft}>
							<View style={[styles.brandMark, { backgroundColor: theme.primary }]}>
								<Ionicons name="wallet" size={18} color="#ffffff" />
							</View>
							<View>
								<Text style={[styles.headerTitle, { color: theme.text }]}>{titles[activeTab]}</Text>
								<Text style={[styles.headerSub, { color: theme.muted }]}>
									Session: {mm}:{ss}
								</Text>
							</View>
						</View>
						<View style={styles.headerRight}>
							<TouchableOpacity
								onPress={toggleTheme}
								style={[
									styles.circleBtn,
									{ backgroundColor: theme.surface, borderColor: theme.border }
								]}
							>
								<Ionicons name={themeMode === 'dark' ? 'sunny' : 'moon'} size={16} color={theme.text} />
							</TouchableOpacity>
							<TouchableOpacity
								onPress={() => setProfileOpen(true)}
								style={[
									styles.profileBtn,
									{ backgroundColor: theme.surface, borderColor: theme.border }
								]}
							>
								<View style={[styles.avatar, { backgroundColor: theme.primaryTint }]}>
									<Text style={{ fontSize: 12, fontWeight: '700', color: theme.primary }}>
										{(user.name || user.email || 'U').charAt(0).toUpperCase()}
									</Text>
								</View>
								<Text style={{ fontSize: 12, fontWeight: '600', color: theme.text }} numberOfLines={1}>
									{user.isSystem ? 'Admin' : (user.name || user.email).split(' ')[0]}
								</Text>
								<Ionicons name="chevron-down" size={14} color={theme.muted} />
							</TouchableOpacity>
						</View>
					</View>

					<View style={{ flex: 1 }}>
						{activeTab === 'home' && <HomeScreen theme={theme} onNavigate={setActiveTab} />}
						{activeTab === 'transactions' && (
							<TransactionsScreen theme={theme} onToast={showToast} toast={toast} onModalChange={setScreenModalOpen} />
						)}
						{activeTab === 'passwords' && (
							<PasswordsScreen
								theme={theme}
								encryptionKeys={encryptionKeys}
								onGenerateKey={generateEncryptionKey}
								onOpenEncryptionModal={() => setEncModalOpen(true)}
								onToast={showToast}
								toast={toast}
								onModalChange={setScreenModalOpen}
							/>
						)}
						{activeTab === 'lookups' && <LookupsScreen theme={theme} onToast={showToast} toast={toast} onModalChange={setScreenModalOpen} />}
						{activeTab === 'users' && <UsersScreen theme={theme} onToast={showToast} toast={toast} onModalChange={setScreenModalOpen} />}
					</View>

					<View style={[styles.bottomNav, { backgroundColor: theme.surface, borderTopColor: theme.border }]}>
						{tabs.map((tab) => {
							const active = activeTab === tab.id;
							return (
								<TouchableOpacity
									key={tab.id}
									onPress={() => setActiveTab(tab.id)}
									style={styles.navItem}
								>
									<View style={styles.navPill}>
										<Ionicons
											name={tab.icon}
											size={20}
											color={active ? theme.primary : theme.muted}
										/>
									</View>
									<Text
										style={{
											fontSize: 11,
											fontWeight: active ? '600' : '500',
											color: active ? theme.primary : theme.muted
										}}
									>
										{tab.label}
									</Text>
								</TouchableOpacity>
							);
						})}
					</View>

					{!anyModalOpen && toast.msg ? (
						<View
							style={[
								styles.toast,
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

					<Modal visible={profileOpen} animationType="slide" transparent>
						<View style={styles.modalOverlay}>
							<View
								style={[
									styles.modalSheet,
									{ backgroundColor: theme.surface, borderColor: theme.border }
								]}
							>
								<View style={[styles.modalHeader, { borderBottomColor: theme.border }]}>
									<Text style={[styles.modalTitle, { color: theme.text }]}>Account & Settings</Text>
									<TouchableOpacity onPress={() => setProfileOpen(false)}>
										<Ionicons name="close" size={22} color={theme.muted} />
									</TouchableOpacity>
								</View>
								<View style={styles.modalBody}>
									<View
										style={[
											styles.profileCard,
											{ backgroundColor: theme.surface2, borderColor: theme.border }
										]}
									>
										<View style={[styles.avatarLg, { backgroundColor: theme.primary }]}>
											<Text style={{ color: '#fff', fontWeight: '700', fontSize: 16 }}>
												{(user.name || user.email || 'U').charAt(0).toUpperCase()}
											</Text>
										</View>
										<View style={{ flex: 1 }}>
											<Text style={{ fontSize: 14, fontWeight: '700', color: theme.text }}>
												{user.name || user.email}
											</Text>
											<Text style={{ fontSize: 12, color: theme.muted }}>{user.email}</Text>
											<Text style={{ fontSize: 10, color: theme.muted, marginTop: 2 }}>
												{getApiBaseUrl()}
											</Text>
										</View>
									</View>

									<TouchableOpacity
										onPress={() => {
											setProfileOpen(false);
											setCpwModalOpen(true);
										}}
										style={[styles.menuRow, { borderColor: theme.border }]}
									>
										<Text style={{ fontSize: 13, fontWeight: '500', color: theme.text }}>
											Change Password
										</Text>
										<Ionicons name="lock-closed-outline" size={16} color={theme.muted} />
									</TouchableOpacity>
									{!user?.isSystem && (
										<TouchableOpacity
											onPress={() => {
												setProfileOpen(false);
												setEncModalOpen(true);
											}}
											style={[styles.menuRow, { borderColor: theme.border }]}
										>
											<Text style={{ fontSize: 13, fontWeight: '500', color: theme.text }}>
												Encryption Keys (Generate / Import JSON)
											</Text>
											<Text style={{ fontSize: 11, color: theme.muted }}>
												{encryptionKeys ? 'Active' : 'Not set'}
											</Text>
										</TouchableOpacity>
									)}
									<TouchableOpacity
										onPress={handleSignOut}
										style={[styles.signOutBtn, { backgroundColor: theme.dangerBg }]}
									>
										<Text style={{ fontSize: 13, fontWeight: '700', color: theme.danger }}>
											Sign Out
										</Text>
									</TouchableOpacity>
								</View>
							</View>
						</View>
					</Modal>

					<Modal visible={cpwModalOpen} animationType="slide" transparent>
						<View style={styles.modalOverlay}>
							{toast.msg ? (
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
							<View
								style={[
									styles.modalSheet,
									{ backgroundColor: theme.surface, borderColor: theme.border }
								]}
							>
								<View style={[styles.modalHeader, { borderBottomColor: theme.border }]}>
									<Text style={[styles.modalTitle, { color: theme.text }]}>Change Password</Text>
									<TouchableOpacity onPress={() => setCpwModalOpen(false)}>
										<Ionicons name="close" size={22} color={theme.muted} />
									</TouchableOpacity>
								</View>
								<View style={styles.modalBody}>
									<TextInput
										value={oldPw}
										onChangeText={setOldPw}
										secureTextEntry
										placeholder="Current password"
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
									<TextInput
										value={newPw}
										onChangeText={setNewPw}
										secureTextEntry
										placeholder="New password"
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
									<TouchableOpacity
										onPress={handleChangePassword}
										disabled={cpwLoading}
										style={[
											styles.actionBtn,
											{ backgroundColor: theme.primary, flex: 0, height: 44 }
										]}
									>
										{cpwLoading ? (
											<ActivityIndicator color="#fff" />
										) : (
											<Text style={{ color: '#fff', fontSize: 13, fontWeight: '600' }}>
												Update Password
											</Text>
										)}
									</TouchableOpacity>
								</View>
							</View>
						</View>
					</Modal>

					<Modal visible={encModalOpen} animationType="slide" transparent>
						<View style={styles.modalOverlay}>
							<View
								style={[
									styles.modalSheet,
									{ backgroundColor: theme.surface, borderColor: theme.border }
								]}
							>
								<View style={[styles.modalHeader, { borderBottomColor: theme.border }]}>
									<Text style={[styles.modalTitle, { color: theme.text }]}>Encryption Keys</Text>
									<TouchableOpacity onPress={() => setEncModalOpen(false)}>
										<Ionicons name="close" size={22} color={theme.muted} />
									</TouchableOpacity>
								</View>
								<View style={styles.modalBody}>
									<Text style={{ fontSize: 12, color: theme.muted }}>
										Generate a key pair or import an existing encryption key from a .json file.
									</Text>
									<View
										style={[
											styles.statusBox,
											{ backgroundColor: theme.surface2, borderColor: theme.border }
										]}
									>
										<Text style={{ fontSize: 12, fontFamily: 'monospace', color: theme.text }}>
											{encryptionKeys ? encryptionKeys.status : 'No key pair configured'}
										</Text>
									</View>
									<View style={styles.row2}>
										<TouchableOpacity
											onPress={() => {
												generateEncryptionKey();
												setEncModalOpen(false);
											}}
											style={[styles.actionBtn, { backgroundColor: theme.primary }]}
										>
											<Text style={{ color: '#fff', fontSize: 12, fontWeight: '600' }}>
												Generate Pair
											</Text>
										</TouchableOpacity>
										<TouchableOpacity
											onPress={importEncryptionJson}
											style={[
												styles.actionBtn,
												{
													backgroundColor: theme.surface2,
													borderColor: theme.border,
													borderWidth: 1
												}
											]}
										>
											<Text style={{ color: theme.text, fontSize: 12, fontWeight: '600' }}>
												Import JSON
											</Text>
										</TouchableOpacity>
									</View>
									<View style={styles.row2}>
										<TouchableOpacity
											onPress={exportEncryptionJson}
											style={[
												styles.actionBtn,
												{
													backgroundColor: theme.surface2,
													borderColor: theme.border,
													borderWidth: 1
												}
											]}
										>
											<Text style={{ color: theme.text, fontSize: 12, fontWeight: '600' }}>
												Export JSON
											</Text>
										</TouchableOpacity>
										<TouchableOpacity
											onPress={clearEncryptionKeys}
											style={[styles.actionBtn, { backgroundColor: theme.dangerBg }]}
										>
											<Text style={{ color: theme.danger, fontSize: 12, fontWeight: '600' }}>
												Clear Keys
											</Text>
										</TouchableOpacity>
									</View>
								</View>
							</View>
						</View>
					</Modal>
				</SafeAreaView>
			)}
		</SafeAreaProvider>
	);
}

const styles = StyleSheet.create({
	safe: { flex: 1 },
	header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingVertical: 10, borderBottomWidth: 1 },
	headerLeft: { flexDirection: 'row', alignItems: 'center', gap: 10 },
	brandMark: { width: 34, height: 34, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
	headerTitle: { fontSize: 16, fontWeight: '700' },
	headerSub: { fontSize: 11 },
	headerRight: { flexDirection: 'row', alignItems: 'center', gap: 8 },
	circleBtn: { width: 34, height: 34, borderRadius: 17, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
	profileBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingLeft: 5, paddingRight: 10, paddingVertical: 4, borderRadius: 18, borderWidth: 1 },
	avatar: { width: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
	bottomNav: { flexDirection: 'row', justifyContent: 'space-around', paddingVertical: 8, borderTopWidth: 1 },
	navItem: { alignItems: 'center', gap: 2 },
	navPill: { paddingHorizontal: 14, paddingVertical: 4, borderRadius: 14 },
	toast: { position: 'absolute', top: 68, left: 20, right: 20, paddingHorizontal: 16, paddingVertical: 10, borderRadius: 12, elevation: 12, zIndex: 999 },
	modalToast: { position: 'absolute', top: 56, left: 20, right: 20, paddingHorizontal: 16, paddingVertical: 10, borderRadius: 12, elevation: 12, zIndex: 999 },
	modalOverlay: { flex: 1, backgroundColor: 'rgba(13,21,40,0.55)', justifyContent: 'flex-end' },
	modalSheet: { borderTopLeftRadius: 22, borderTopRightRadius: 22, borderWidth: 1 },
	modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 16, borderBottomWidth: 1 },
	modalTitle: { fontSize: 16, fontWeight: '700' },
	modalBody: { padding: 16, paddingBottom: 32, gap: 10 },
	profileCard: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: 14, borderWidth: 1 },
	avatarLg: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
	menuRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: 14, borderRadius: 12, borderWidth: 1 },
	signOutBtn: { padding: 14, borderRadius: 12, alignItems: 'center', marginTop: 4 },
	statusBox: { padding: 12, borderRadius: 10, borderWidth: 1 },
	input: { height: 42, borderWidth: 1, borderRadius: 9, paddingHorizontal: 12, fontSize: 13 },
	row2: { flexDirection: 'row', gap: 10 },
	actionBtn: { flex: 1, height: 42, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
});
