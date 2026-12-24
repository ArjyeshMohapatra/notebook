import { argon2id } from "hash-wasm";

export const DEFAULT_KDF_PARAMS = {
    memory_size: 65536,
    iterations: 3,
    parallelism: 1
};


// Converts binary data into a Base64 string.
function fromStringtoBase64(bytes: Uint8Array): string {
    let binary: string = "";
    for (let i = 0; i < bytes.length; i++) {
        binary += String.fromCharCode(bytes[i]);
    }
    return btoa(binary);
}

// Converts Base64 back into binary data.
function fromBase64ToString(base64: string): Uint8Array<ArrayBuffer> {
    const binary = atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
        bytes[i] = binary.charCodeAt(i);
    }
    return bytes;
}

// Generates random salt value.
export function generateSalt(byteLength = 16): Uint8Array<ArrayBuffer> {
    return crypto.getRandomValues(new Uint8Array(byteLength));
}

// Derive the wrapping key from the user's password using Argon2id
export async function deriveWrappingKey(password: string, salt: Uint8Array, params = DEFAULT_KDF_PARAMS): Promise<CryptoKey> {
    const rawKey = await argon2id({
        password,
        salt,
        memorySize: params.memory_size,
        iterations: params.iterations,
        parallelism: params.parallelism,
        hashLength: 32, // 32 bytes × 8 bits = 256 bits key.
        outputType: "binary"
    });
    
    return crypto.subtle.importKey(
        "raw",
        rawKey as Uint8Array<ArrayBuffer>,
        { name: "AES-GCM", length: 256 },
        false,
        ["wrapKey", "unwrapKey"]
    );
}

// Generate a random 256-bit Master Key (encrypts notes/titles)
export async function generateMasterKey(): Promise<CryptoKey> {
  return crypto.subtle.generateKey(
    { name: "AES-GCM", length: 256 },
    true, // extractable so we can wrap it with the Wrapping Key
    ["encrypt", "decrypt"]
  );
}

// Wrap (encrypt) the Master Key for safe storage in PostgreSQL
export async function wrapMasterKey(masterKey: CryptoKey, wrappingKey: CryptoKey): Promise<{ wrappedMasterKey: string; wrapNonce: string }> {
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const wrapped = await crypto.subtle.wrapKey("raw", masterKey, wrappingKey, {
      name: "AES-GCM",
      iv,
    });
  
    return {
      wrappedMasterKey: fromStringtoBase64(new Uint8Array(wrapped)),
      wrapNonce: fromStringtoBase64(iv),
    };
  }

// Unwrap (decrypt) the Master Key after login
export async function unwrapMasterKey(wrappedMasterKeyB64: string, wrapNonceB64: string, wrappingKey: CryptoKey): Promise<CryptoKey> {
  return crypto.subtle.unwrapKey(
    "raw",
    fromBase64ToString(wrappedMasterKeyB64),
    wrappingKey,
    { name: "AES-GCM", iv: fromBase64ToString(wrapNonceB64) },
    { name: "AES-GCM", length: 256 },
    false, // keep non-extractable in memory once unlocked
    ["encrypt", "decrypt"]
  );
}

// Encrypt any UTF-8 string (note title, body, etc.)
export async function encryptText(plaintext: string, masterKey: CryptoKey): Promise<{ ciphertext: string; nonce: string }> {
  const iv = crypto.getRandomValues(new Uint8Array(12)); // nonce
  const encoded = new TextEncoder().encode(plaintext);
  const encrypted = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv },
    masterKey,
    encoded
  );

  return {
    ciphertext: fromStringtoBase64(new Uint8Array(encrypted)),
    nonce: fromStringtoBase64(iv),
  };
}

// Decrypt a base64 ciphertext back into UTF-8 text
export async function decryptText(ciphertextB64: string, nonceB64: string, masterKey: CryptoKey): Promise<string> {
  const decrypted = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv: fromBase64ToString(nonceB64) },
    masterKey,
    fromBase64ToString(ciphertextB64)
  );

  return new TextDecoder().decode(decrypted);
}