import apiClient from "../api/apiClient";
import {
  sessionKeys,
  generateKeyPair,
  exportPublicKey,
  encryptAES,
  encryptAESKey,
  decryptAESKey,
  decryptAES,
  uint8ArrayToBase64,
  base64ToUint8Array
} from "../crypto/crypto.helper.js";

// Server public key
const SERVER_PUBLIC_KEY = `-----BEGIN PUBLIC KEY-----
MIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEA1LYRHL+5vRJk+Dz1AJyx
XVz2G0ya1XiWxoPLAo5mFwYMXXsiW4Ne5hKwy6UVnBw6jbUy4XvFYdypn/cSHcOy
wpSldDqKTstekphUyAALYgecuwURHqpY0slxEcYVNS2t8rsFH+E0wf4obyIKdhz6
65HRR45xRW+3ewt+GWURJDcnmli0O8KSWSDTNR8MHKywfxOVYMaG1h4Jy9pv6q7Z
lSYBDLvqh5PQkPs7nTCqs2uJD+N/kMfd5+AIJ85PhKiWeqp7YPLeLFhoZKAnVHHv
L+d9mLca248mvlpG4PHIRHb2LIDQbBG8mrT/uyGPQnsmYRMxHDanhJ2xwoK/mwhC
EwIDAQAB
-----END PUBLIC KEY-----`;

// --- Register User ---
export async function register(userData) {
  // Registration does not need hybrid encryption
  const res = await apiClient.post("/auth/register", userData, { withCredentials: true });
  if (!res.data) throw new Error("Registration failed");
  return res.data;
}

// --- Login User ---
export async function login(userData) {
  // 1️⃣ Ensure RSA keys exist
  if (!sessionKeys.privateKey || !sessionKeys.publicKey) {
    const keyPair = await generateKeyPair();
    sessionKeys.privateKey = keyPair.privateKey;
    sessionKeys.publicKey = keyPair.publicKey;
  }

  // 2️⃣ Export client public key
  const publicKeyPem = await exportPublicKey(sessionKeys.publicKey);

  // 3️⃣ Generate AES session key
  const aesKeyHex = Array.from(window.crypto.getRandomValues(new Uint8Array(32)))
    .map(b => b.toString(16).padStart(2, "0"))
    .join("");
  sessionKeys.aesKey = aesKeyHex;

  // 4️⃣ Encrypt login payload
  const { ciphertext, iv } = await encryptAES(userData, aesKeyHex);
  const encryptedKey = await encryptAESKey(aesKeyHex, SERVER_PUBLIC_KEY);

  // 5️⃣ Send encrypted login request
  const res = await apiClient.post(
    "/auth/login",
    {
      encryptedKey,
      iv: uint8ArrayToBase64(iv),
      ciphertext: uint8ArrayToBase64(ciphertext),
      clientPublicKey: publicKeyPem
    },
    { withCredentials: true }
  );

  const encrypted = res.data;
  if (!encrypted || !encrypted.encryptedKey || !encrypted.ciphertext || !encrypted.iv) {
    throw new Error("Invalid encrypted response from server");
  }

  // 6️⃣ Decrypt AES key and payload
  sessionKeys.aesKey = await decryptAESKey(encrypted.encryptedKey, sessionKeys.privateKey);
  const decryptedData = await decryptAES(
    base64ToUint8Array(encrypted.ciphertext),
    sessionKeys.aesKey,
    base64ToUint8Array(encrypted.iv)
  );

  return decryptedData; // contains token, user info, etc.
}

// --- Get Session Keys ---
export function getSessionKeys() {
  return sessionKeys;
}
