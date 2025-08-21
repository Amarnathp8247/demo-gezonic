// frontend/src/crypto/crypto.helper.js

// --- Session Keys (in-memory) ---
export let sessionKeys = { privateKey: null, publicKey: null, aesKey: null };

/* =========================
   Base64 helpers (robust)
   ========================= */

function normalizeInputToStringOrBytes(input) {
  if (input instanceof ArrayBuffer) return new Uint8Array(input);
  if (input instanceof Uint8Array) return input;

  if (typeof input !== "string") {
    throw new TypeError("Expected base64 string or byte array");
  }

  const s = input.replace(/[\r\n\s]/g, "").replace(/-/g, "+").replace(/_/g, "/");
  const pad = s.length % 4 === 0 ? 0 : 4 - (s.length % 4);
  return s + "=".repeat(pad === 4 ? 0 : pad);
}

function b64ToU8Once(b64) {
  if (b64 instanceof Uint8Array) return b64;
  if (b64 instanceof ArrayBuffer) return new Uint8Array(b64);

  const s = normalizeInputToStringOrBytes(b64);
  const bin = atob(s);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

function isAsciiBase64Bytes(u8) {
  for (let i = 0; i < u8.length; i++) {
    const c = u8[i];
    const ok =
      (c >= 0x41 && c <= 0x5a) ||
      (c >= 0x61 && c <= 0x7a) ||
      (c >= 0x30 && c <= 0x39) ||
      c === 0x2b || c === 0x2f || c === 0x3d;
    if (!ok) return false;
  }
  return true;
}

export function base64ToUint8ArraySmart(b64) {
  const first = b64ToU8Once(b64);
  if (first.length > 0 && isAsciiBase64Bytes(first)) {
    try {
      const inner = new TextDecoder().decode(first);
      return b64ToU8Once(inner);
    } catch {
      return first;
    }
  }
  return first;
}

export function base64ToArrayBufferSmart(b64) {
  return base64ToUint8ArraySmart(b64).buffer;
}

export function base64ToUint8Array(b64) {
  return b64ToU8Once(b64);
}

export function base64ToArrayBuffer(b64) {
  return base64ToUint8Array(b64).buffer;
}

export function uint8ArrayToBase64(u8) {
  if (!(u8 instanceof Uint8Array)) u8 = new Uint8Array(u8);
  return btoa(String.fromCharCode(...u8));
}

export function arrayBufferToBase64(buf) {
  return uint8ArrayToBase64(new Uint8Array(buf));
}

/* =========================
   RSA (OAEP-SHA256)
   ========================= */

export async function generateKeyPair() {
  const keyPair = await window.crypto.subtle.generateKey(
    {
      name: "RSA-OAEP",
      modulusLength: 2048,
      publicExponent: new Uint8Array([1, 0, 1]),
      hash: "SHA-256",
    },
    true,
    ["encrypt", "decrypt"]
  );
  sessionKeys.privateKey = keyPair.privateKey;
  sessionKeys.publicKey = keyPair.publicKey;
  await saveKeyPair(keyPair);
  return keyPair;
}

export async function exportPublicKey(publicKey) {
  const spki = await window.crypto.subtle.exportKey("spki", publicKey);
  const b64 = arrayBufferToBase64(spki);
  const body = b64.match(/.{1,64}/g)?.join("\n") ?? b64;
  return `-----BEGIN PUBLIC KEY-----\n${body}\n-----END PUBLIC KEY-----`;
}

export async function saveKeyPair(keyPair) {
  try {
    const privJwk = await window.crypto.subtle.exportKey("jwk", keyPair.privateKey);
    const pubJwk = await window.crypto.subtle.exportKey("jwk", keyPair.publicKey);
    localStorage.setItem("rsa_private_jwk", JSON.stringify(privJwk));
    localStorage.setItem("rsa_public_jwk", JSON.stringify(pubJwk));
    return true;
  } catch (err) {
    console.error("Failed to save keypair:", err);
    return false;
  }
}

export async function loadKeyPair() {
  try {
    const priv = localStorage.getItem("rsa_private_jwk");
    const pub = localStorage.getItem("rsa_public_jwk");
    if (!priv || !pub) return null;

    const privateKey = await window.crypto.subtle.importKey(
      "jwk",
      JSON.parse(priv),
      { name: "RSA-OAEP", hash: "SHA-256" },
      true,
      ["decrypt"]
    );
    const publicKey = await window.crypto.subtle.importKey(
      "jwk",
      JSON.parse(pub),
      { name: "RSA-OAEP", hash: "SHA-256" },
      true,
      ["encrypt"]
    );

    sessionKeys.privateKey = privateKey;
    sessionKeys.publicKey = publicKey;
    return sessionKeys;
  } catch (err) {
    console.error("Failed to load keypair:", err);
    return null;
  }
}

export function clearSavedKeyPair() {
  localStorage.removeItem("rsa_private_jwk");
  localStorage.removeItem("rsa_public_jwk");
  sessionKeys.privateKey = null;
  sessionKeys.publicKey = null;
}

/**
 * Ensures sessionKeys have a valid RSA keypair
 */
export async function ensureKeyPair() {
  if (!sessionKeys.privateKey || !sessionKeys.publicKey) {
    const loaded = await loadKeyPair();
    if (!loaded) await generateKeyPair();
  }
}

/* =========================
   AES (CBC-256)
   ========================= */

export async function generateAESKey() {
  const key = await window.crypto.subtle.generateKey(
    { name: "AES-CBC", length: 256 },
    true,
    ["encrypt", "decrypt"]
  );
  sessionKeys.aesKey = key;
  return key;
}

export async function exportAESKey(key) {
  const raw = await window.crypto.subtle.exportKey("raw", key);
  return arrayBufferToBase64(raw);
}

export async function importAESKey(rawBase64) {
  const raw = base64ToArrayBufferSmart(rawBase64);
  const key = await window.crypto.subtle.importKey(
    "raw",
    raw,
    { name: "AES-CBC" },
    true,
    ["encrypt", "decrypt"]
  );
  sessionKeys.aesKey = key;
  return key;
}

export async function encryptAES(data, aesKey) {
  const iv = window.crypto.getRandomValues(new Uint8Array(16));
  const enc = new TextEncoder();
  const ct = await window.crypto.subtle.encrypt(
    { name: "AES-CBC", iv },
    aesKey,
    enc.encode(JSON.stringify(data))
  );
  return {
    ciphertext: arrayBufferToBase64(ct),
    iv: arrayBufferToBase64(iv),
  };
}

export async function decryptAES(ciphertextB64, aesKey, ivB64) {
  const ctBuf = base64ToArrayBufferSmart(ciphertextB64);
  const ivU8 = base64ToUint8ArraySmart(ivB64);
  if (ivU8.length !== 16) {
    throw new Error(`Invalid IV length ${ivU8.length}; AES-CBC requires 16 bytes`);
  }
  const plain = await window.crypto.subtle.decrypt(
    { name: "AES-CBC", iv: ivU8 },
    aesKey,
    ctBuf
  );
  return JSON.parse(new TextDecoder().decode(plain));
}

/* =========================
   Hybrid AES <-> RSA
   ========================= */

async function importRsaPublicKeyFromPem(pem) {
  const b64 = pem
    .replace(/-----BEGIN PUBLIC KEY-----/g, "")
    .replace(/-----END PUBLIC KEY-----/g, "")
    .replace(/[\r\n\s]/g, "");
  return window.crypto.subtle.importKey(
    "spki",
    base64ToUint8Array(b64).buffer,
    { name: "RSA-OAEP", hash: "SHA-256" },
    true,
    ["encrypt"]
  );
}

export async function encryptAESKey(aesKey, publicKeyPemOrJwk) {
  let pubKey;
  if (typeof publicKeyPemOrJwk === "string" && publicKeyPemOrJwk.includes("-----BEGIN")) {
    pubKey = await importRsaPublicKeyFromPem(publicKeyPemOrJwk);
  } else if (typeof publicKeyPemOrJwk === "object") {
    pubKey = await window.crypto.subtle.importKey(
      "jwk",
      publicKeyPemOrJwk,
      { name: "RSA-OAEP", hash: "SHA-256" },
      true,
      ["encrypt"]
    );
  } else {
    pubKey = await importRsaPublicKeyFromPem(String(publicKeyPemOrJwk));
  }

  const rawKey = await window.crypto.subtle.exportKey("raw", aesKey);
  const wrapped = await window.crypto.subtle.encrypt({ name: "RSA-OAEP" }, pubKey, rawKey);
  return arrayBufferToBase64(wrapped);
}

export async function decryptAESKey(encryptedBase64, privateKey) {
  const wrapped = base64ToArrayBufferSmart(encryptedBase64);
  const raw = await window.crypto.subtle.decrypt({ name: "RSA-OAEP" }, privateKey, wrapped);
  const key = await window.crypto.subtle.importKey(
    "raw",
    raw,
    { name: "AES-CBC" },
    true,
    ["encrypt", "decrypt"]
  );
  sessionKeys.aesKey = key;
  return key;
}
