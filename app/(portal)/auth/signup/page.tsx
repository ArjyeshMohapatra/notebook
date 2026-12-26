"use client";

import { FormEvent, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { AlertCircle, Eye, EyeOff, Loader2 } from "lucide-react";
import Link from "next/link";
import {
  createAndWrapMasterKey,
  deriveAuthHash,
} from "@/libs/crypto-client";
import { useCrypto } from "@/libs/crypto-context";

export default function SignupPage() {
  const router = useRouter();
  const { setSession, isUnlocked, isRestoring } = useCrypto();

  useEffect(() => {
    if (!isRestoring && isUnlocked) {
      router.replace("/notes");
    }
  }, [isRestoring, isUnlocked, router]);

  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      const authHash = await deriveAuthHash(password, email);
      const {
        masterKey,
        kdfSalt,
        kdfParameters,
        wrappedMasterKey,
        wrapNonce,
      } = await createAndWrapMasterKey(password);

      const res = await fetch("/api/auth/signup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          username,
          email,
          password: authHash,
          kdfSalt,
          kdfParameters,
          wrappedMasterKey,
          wrapNonce,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Signup failed");
        return;
      }

      await setSession(data.user, masterKey);
      router.replace("/notes");
    } catch (err) {
      console.error(err);
      setError("Something went wrong during signup");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-3">
      <header className="space-y-1.5">
        <h1 className="text-2xl font-semibold tracking-tight text-white">
          Create your account
        </h1>
      </header>

      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-lg border border-red-400/30 bg-red-500/15 px-3.5 py-2.5 text-sm text-red-200"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <div className="space-y-1.5">
          <label
            htmlFor="username"
            className="block text-sm font-medium text-[#d8dce9]"
          >
            Username
          </label>
          <input
            id="username"
            type="text"
            autoComplete="username"
            placeholder="yourname"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            required
            minLength={3}
            maxLength={50}
            className="w-full rounded-lg border border-white/10 bg-[#2b2e3d] px-3.5 py-2.5 text-sm text-white placeholder:text-[#7f859e] outline-none transition focus:border-[#a5b0e3] focus:ring-2 focus:ring-[#a5b0e3]/20"
          />
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="email"
            className="block text-sm font-medium text-[#d8dce9]"
          >
            Email
          </label>
          <input
            id="email"
            type="email"
            autoComplete="email"
            placeholder="you@example.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
            className="w-full rounded-lg border border-white/10 bg-[#2b2e3d] px-3.5 py-2.5 text-sm text-white placeholder:text-[#7f859e] outline-none transition focus:border-[#a5b0e3] focus:ring-2 focus:ring-[#a5b0e3]/20"
          />
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="password"
            className="block text-sm font-medium text-[#d8dce9]"
          >
            Password
          </label>
          <div className="relative">
            <input
              id="password"
              type={showPassword ? "text" : "password"}
              autoComplete="new-password"
              placeholder="At least 6 characters"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              minLength={6}
              className="w-full rounded-lg border border-white/10 bg-[#2b2e3d] px-3.5 py-2.5 pr-10 text-sm text-white placeholder:text-[#7f859e] outline-none transition focus:border-[#a5b0e3] focus:ring-2 focus:ring-[#a5b0e3]/20"
            />
            <button
              type="button"
              onClick={() => setShowPassword((prev) => !prev)}
              aria-label={showPassword ? "Hide password" : "Show password"}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md p-1 text-[#9ca3bc] transition hover:text-white cursor-pointer"
            >
              {showPassword ? (
                <EyeOff className="h-4 w-4" />
              ) : (
                <Eye className="h-4 w-4" />
              )}
            </button>
          </div>
        </div>

        <button
          type="submit"
          disabled={loading}
          className="mt-2 inline-flex w-full items-center justify-center gap-2 rounded-lg bg-[#eef0f7] px-4 py-2.5 text-sm font-medium text-[#262936] shadow-sm transition hover:bg-white active:scale-[0.99] disabled:pointer-events-none disabled:opacity-60 cursor-pointer"
        >
          {loading ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              Creating keys...
            </>
          ) : (
            "Create account"
          )}
        </button>
      </form>

      <p className="text-center text-sm text-[#b7bccf]">
        Already have an account?{" "}
        <Link
          href="/auth/login"
          className="font-medium text-white underline-offset-4 hover:underline"
        >
          Log in
        </Link>
      </p>
    </div>
  );
}
