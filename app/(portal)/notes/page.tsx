"use client";

import { useRouter } from "next/navigation";
import { useCrypto } from "@/libs/crypto-context";

export default function NotesPage() {
  const router = useRouter();
  const { user, isUnlocked, isRestoring, logout } = useCrypto();

  if (isRestoring) {
    return <p className="p-6">Restoring session...</p>;
  }

  if (!isUnlocked || !user) {
    return (
      <main className="p-6 space-y-2">
        <p>You are logged out.</p>
        <button
          onClick={() => router.replace("/auth/login")}
          className="underline"
        >
          Go to Login
        </button>
      </main>
    );
  }

  async function handleLogout() {
    try {
      await logout();
    } finally {
      router.replace("/auth/login");
    }
  }

  return (
    <main className="p-6 space-y-4">
      <h1 className="text-xl font-semibold">Unlocked as {user.username}</h1>
      <p className="text-sm">
        Refresh this page or open it in another tab—it should stay unlocked.
      </p>
      <button onClick={handleLogout} className="border rounded px-4 py-2">
        Logout
      </button>
    </main>
  );
}
