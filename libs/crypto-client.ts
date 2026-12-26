
"use client";

import { argon2id } from "hash-wasm";

export type KdfParameters = {
  memorySize: number;
  iterations: number;
  parallelism: number;
};

export const DEFAULT_KDF_PARAMS: KdfParameters = {
  memorySize: 65536,
  iterations: 3,
  parallelism: 1,
};

// Convert binary data into Base64.
export function bytesToBase64(bytes: Uint8Array): string {
  let binary = "";

  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }

  return btoa(binary);
}

// Convert Base64 into binary data.
export function base64ToBytes(base64: string): Uint8Array<ArrayBuffer> {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);

  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }

  return bytes;
}

// Derive authentication credential.
export async function deriveAuthHash(
  password: string,
  email: string,
  params: KdfParameters = DEFAULT_KDF_PARAMS
): Promise<string> {
  const encoder = new TextEncoder(); // converts JavaScript strings into UTF-8 bytes.

  // cryptographic functions operate on bytes, not ordinary JavaScript strings.
  const saltDigest = await crypto.subtle.digest(
    "SHA-256",
    encoder.encode(`cryptnotes:auth:${email.trim().toLowerCase()}`)
  );

  const salt = new Uint8Array(saltDigest).slice(0, 16);

  const hashBytes = await argon2id({
    password,
    salt,
    parallelism: params.parallelism,
    iterations: params.iterations,
    memorySize: params.memorySize,
    hashLength: 32,
    outputType: "binary",
  });

  return bytesToBase64(hashBytes);
}

// Derive the key used to wrap and unwrap the master key.
export async function deriveWrappingKey(
  password: string,
  salt: Uint8Array,
  params: KdfParameters = DEFAULT_KDF_PARAMS
): Promise<CryptoKey> {
  const keyBytes = await argon2id({
    password,
    salt,
    parallelism: params.parallelism,
    iterations: params.iterations,
    memorySize: params.memorySize,
    hashLength: 32,
    outputType: "binary",
  });

  return crypto.subtle.importKey(
    "raw",
    new Uint8Array(keyBytes),
    { name: "AES-GCM", length: 256 },
    false,
    ["wrapKey", "unwrapKey"]
  );
}

// Generate a master key and wrap it for database storage.
export async function createAndWrapMasterKey(
  password: string,
  params: KdfParameters = DEFAULT_KDF_PARAMS
) {
  const kdfSalt = crypto.getRandomValues(new Uint8Array(16));
  const wrapNonce = crypto.getRandomValues(new Uint8Array(12));

  const wrappingKey = await deriveWrappingKey(
    password,
    kdfSalt,
    params
  );

  // Temporarily extractable so Web Crypto can wrap it.
  const temporaryMasterKey = await crypto.subtle.generateKey(
    { name: "AES-GCM", length: 256 },
    true,
    ["encrypt", "decrypt"]
  );

  const wrappedBuffer = await crypto.subtle.wrapKey(
    "raw",
    temporaryMasterKey,
    wrappingKey,
    {
      name: "AES-GCM",
      iv: wrapNonce,
    }
  );

  // Re-import as a non-extractable key.
  const masterKey = await crypto.subtle.unwrapKey(
    "raw",
    wrappedBuffer,
    wrappingKey,
    {
      name: "AES-GCM",
      iv: wrapNonce,
    },
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"]
  );

  return {
    masterKey,
    kdfSalt: bytesToBase64(kdfSalt),
    kdfParameters: params,
    wrappedMasterKey: bytesToBase64(new Uint8Array(wrappedBuffer)),
    wrapNonce: bytesToBase64(wrapNonce),
  };
}

// Recover the master key during login.
export async function unwrapMasterKey(
  password: string,
  encryption: {
    kdfSalt: string;
    kdfParameters: KdfParameters;
    wrappedMasterKey: string;
    wrapNonce: string;
  }
): Promise<CryptoKey> {
  const salt = base64ToBytes(encryption.kdfSalt);
  const nonce = base64ToBytes(encryption.wrapNonce);
  const wrapped = base64ToBytes(encryption.wrappedMasterKey);

  const wrappingKey = await deriveWrappingKey(
    password,
    salt,
    encryption.kdfParameters
  );

  return crypto.subtle.unwrapKey(
    "raw",
    wrapped,
    wrappingKey,
    {
      name: "AES-GCM",
      iv: nonce,
    },
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"]
  );
}

export type EncryptedField = {
  ciphertext: string;
  nonce: string;
};

// Encrypt a UTF-8 string using the non-extractable Master Key.
export async function encryptText(
  plaintext: string,
  masterKey: CryptoKey
): Promise<EncryptedField> {
  const encoder = new TextEncoder();
  const nonce = crypto.getRandomValues(new Uint8Array(12));

  const encryptedBuffer = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv: nonce },
    masterKey,
    encoder.encode(plaintext)
  );

  return {
    ciphertext: bytesToBase64(new Uint8Array(encryptedBuffer)),
    nonce: bytesToBase64(nonce),
  };
}

// Decrypt a Base64 AES-GCM ciphertext back into a UTF-8 string.
export async function decryptText(
  encrypted: EncryptedField,
  masterKey: CryptoKey
): Promise<string> {
  const nonce = base64ToBytes(encrypted.nonce);
  const ciphertext = base64ToBytes(encrypted.ciphertext);

  const decryptedBuffer = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv: nonce },
    masterKey,
    ciphertext
  );

  return new TextDecoder().decode(decryptedBuffer);
}
