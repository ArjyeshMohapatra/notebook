import { randomBytes } from "node:crypto";
import { argon2id, argon2Verify } from "hash-wasm";

const ARGON2_SERVER_PARAMS = {
  parallelism: 1,
  iterations: 3,
  memorySize: 65536, // 64 MiB (in KiB)
  hashLength: 32,
  outputType: "encoded" as const,
};

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  return argon2id({...ARGON2_SERVER_PARAMS, password: password.normalize(), salt});
}

export async function verifyPassword(password: string, storedHash: string): Promise<boolean> {
  return argon2Verify({
    password: password.normalize(),
    hash: storedHash,
  });
}
