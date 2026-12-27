import AsyncStorage from '@react-native-async-storage/async-storage';
import forge from 'node-forge';

export const ENCRYPTION_KEYS_STORAGE_KEY = 'personalTrackerEncryptionKeys';
export const EMPTY_ENCRYPTION_KEYS = { publicKey: '', privateKey: '' };

function normalizePem(pem) {
  return String(pem || '').trim();
}

export async function getStoredEncryptionKeys() {
  try {
    const raw = await AsyncStorage.getItem(ENCRYPTION_KEYS_STORAGE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export async function setStoredEncryptionKeys(keys) {
  const payload = { ...keys, storedAt: Date.now() };
  await AsyncStorage.setItem(ENCRYPTION_KEYS_STORAGE_KEY, JSON.stringify(payload));
  return payload;
}

export async function clearStoredEncryptionKeys() {
  await AsyncStorage.removeItem(ENCRYPTION_KEYS_STORAGE_KEY);
}

export function generateEncryptionKeyPair() {
  return new Promise((resolve, reject) => {
    forge.pki.rsa.generateKeyPair({ bits: 2048, e: 0x10001 }, (err, keyPair) => {
      if (err) {
        reject(err);
        return;
      }
      // Export SPKI public PEM + PKCS#8 private PEM (matches Web Crypto exportKey)
      const publicKey = forge.pki.publicKeyToPem(keyPair.publicKey);
      const rsaPrivateKeyAsn1 = forge.pki.privateKeyToAsn1(keyPair.privateKey);
      const privateKeyInfo = forge.pki.wrapRsaPrivateKey(rsaPrivateKeyAsn1);
      const privateKey = forge.pki.privateKeyInfoToPem(privateKeyInfo);

      resolve({
        publicKey: normalizePem(publicKey),
        privateKey: normalizePem(privateKey),
      });
    });
  });
}

export function encryptWithPublicKey(value, publicKeyPem) {
  if (!publicKeyPem) {
    throw new Error('Public encryption key is not available. Generate or import keys in Profile.');
  }
  const publicKey = forge.pki.publicKeyFromPem(normalizePem(publicKeyPem));
  const encryptedBytes = publicKey.encrypt(forge.util.encodeUtf8(String(value)), 'RSA-OAEP', {
    md: forge.md.sha256.create(),
    mgf1: { md: forge.md.sha256.create() },
  });
  return forge.util.encode64(encryptedBytes);
}

export function decryptWithPrivateKey(value, privateKeyPem) {
  if (!privateKeyPem) {
    throw new Error('Private encryption key is not available. Import your key JSON in Profile.');
  }
  const privateKey = forge.pki.privateKeyFromPem(normalizePem(privateKeyPem));
  const decryptedBytes = privateKey.decrypt(forge.util.decode64(String(value)), 'RSA-OAEP', {
    md: forge.md.sha256.create(),
    mgf1: { md: forge.md.sha256.create() },
  });
  return forge.util.decodeUtf8(decryptedBytes);
}