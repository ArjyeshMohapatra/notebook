import { z } from "zod";

export const signupSchema = z.object({
  username: z.string().trim().min(3).max(50),
  email: z.email(),
  password: z.string().min(10),
  kdfSalt: z.base64(),
  kdfParameters: z.object({
    memorySize: z.number().int().positive(),
    iterations: z.number().int().positive(),
    parallelism: z.number().int().positive(),
  }),
  wrappedMasterKey: z.base64(),
  wrapNonce: z.base64(),
});

export const loginSchema = z.object({
  username: z.string().trim(),
  email: z.email(),
  password: z.string().min(6),
});

export type SignupInput = z.infer<typeof signupSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
