"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useCrypto } from "@/libs/crypto-context";

export default function Home() {
  const router = useRouter();
  const { isUnlocked, isRestoring } = useCrypto();

  useEffect(() => {
    if (isRestoring) return;
    router.replace(isUnlocked ? "/notes" : "/auth/login");
  }, [isRestoring, isUnlocked, router]);

  return (
    <main className="min-h-screen flex items-center justify-center p-6">
      <p className="text-sm text-zinc-500">Loading CryptNotes...</p>
    </main>
  );
}
