
"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  ReactNode,
} from "react";

import {
  clearMasterKey,
  loadMasterKey,
  saveMasterKey,
} from "@/libs/key-store";

type AuthUser = {
  id: string;
  username: string;
  email?: string;
};

type CryptoContextValue = {
  user: AuthUser | null;
  masterKey: CryptoKey | null;
  isUnlocked: boolean;
  isRestoring: boolean;
  setSession: (user: AuthUser, masterKey: CryptoKey) => Promise<void>;
  logout: () => Promise<void>;
};

const CryptoContext = createContext<CryptoContextValue | undefined>(
  undefined
);

const CHANNEL_NAME = "cryptnotes_auth_sync";

export function CryptoProvider({
  children,
}: {
  children: ReactNode;
}) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [masterKey, setMasterKey] = useState<CryptoKey | null>(null);
  const [isRestoring, setIsRestoring] = useState(true);
  const channelRef = useRef<BroadcastChannel | null>(null);

  const restoreSession = useCallback(async () => {
    try {
      const response = await fetch("/api/auth/me", { cache: "no-store" });

      if (!response.ok) return null;

      const data = await response.json();
      const userId: string | undefined = data.user?.userId;

      if (!data.authenticated || !userId) return null;

      const storedKey = await loadMasterKey(userId);

      if (!storedKey) return null;

      return {
        user: {
          id: userId,
          username: data.user.username,
          email: data.user.email,
        },
        masterKey: storedKey,
      };
    } catch (error) {
      console.error("Failed to restore crypto session:", error);
      return null;
    }
  }, []);

  // Save the key and update React state.
  const setSession = useCallback(
    async (nextUser: AuthUser, nextKey: CryptoKey) => {
      await saveMasterKey(nextUser.id, nextKey);

      setUser(nextUser);
      setMasterKey(nextKey);

      channelRef.current?.postMessage({ type: "LOGIN" });
    },
    []
  );

  // Restore authentication and the master key on mount.
  useEffect(() => {
    let active = true;

    restoreSession().then((session) => {
      if (!active) return;

      if (session) {
        setUser(session.user);
        setMasterKey(session.masterKey);
      } else {
        setUser(null);
        setMasterKey(null);
      }

      setIsRestoring(false);
    });

    return () => {
      active = false;
    };
  }, [restoreSession]);

  // Synchronize login and logout across tabs.
  useEffect(() => {
    let active = true;
    const channel = new BroadcastChannel(CHANNEL_NAME);
    channelRef.current = channel;

    channel.onmessage = (event) => {
      if (event.data?.type === "LOGOUT") {
        setUser(null);
        setMasterKey(null);
      } else if (event.data?.type === "LOGIN") {
        restoreSession().then((session) => {
          if (!active) return;

          if (session) {
            setUser(session.user);
            setMasterKey(session.masterKey);
          } else {
            setUser(null);
            setMasterKey(null);
          }
        });
      }
    };

    return () => {
      active = false;
      channel.close();
      channelRef.current = null;
    };
  }, [restoreSession]);

  // Explicit logout.
  const logout = useCallback(async () => {
    const currentUserId = user?.id;

    let logoutError: Error | null = null;

    try {
      const response = await fetch("/api/auth/logout", {
        method: "POST",
      });

      if (!response.ok) {
        logoutError = new Error("Backend logout failed.");
      }
    } catch (error) {
      logoutError =
        error instanceof Error
          ? error
          : new Error("Backend logout failed.");
    } finally {
      if (currentUserId) {
        try {
          await clearMasterKey(currentUserId);
        } catch (error) {
          console.error("Failed to delete local master key:", error);
        }
      }

      setUser(null);
      setMasterKey(null);

      // Notify other tabs only because the user explicitly logged out.
      channelRef.current?.postMessage({ type: "LOGOUT" });
    }

    if (logoutError) {
      throw logoutError;
    }
  }, [user?.id]);

  return (
    <CryptoContext.Provider
      value={{
        user,
        masterKey,
        isUnlocked: masterKey !== null,
        isRestoring,
        setSession,
        logout,
      }}
    >
      {children}
    </CryptoContext.Provider>
  );
}

export function useCrypto() {
  const context = useContext(CryptoContext);

  if (!context) {
    throw new Error("useCrypto must be used inside CryptoProvider");
  }

  return context;
}
