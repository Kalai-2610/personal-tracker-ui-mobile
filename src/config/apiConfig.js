import AsyncStorage from '@react-native-async-storage/async-storage';

const STORAGE_KEY = '@api_base_url';

let cachedUrl = null;

export async function hasSavedApiBaseUrl() {
  const saved = await AsyncStorage.getItem(STORAGE_KEY);
  return Boolean(saved && saved.trim());
}

export async function getApiBaseUrl() {
  if (cachedUrl) return cachedUrl;
  const saved = await AsyncStorage.getItem(STORAGE_KEY);
  if (saved && saved.trim()) {
    cachedUrl = saved.trim().replace(/\/+$/, '');
    return cachedUrl;
  }
  return process.env.EXPO_PUBLIC_API_BASE_URL?.replace(/\/+$/, '') || null;
}

export async function setApiBaseUrl(url) {
  const normalized = url.trim().replace(/\/+$/, '');
  if (!/^https?:\/\//i.test(normalized)) {
    throw new Error('API Base URL must start with http:// or https://');
  }
  await AsyncStorage.setItem(STORAGE_KEY, normalized);
  cachedUrl = normalized;
  return normalized;
}