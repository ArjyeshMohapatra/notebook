"use client";

import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  AlignLeft,
  Bold,
  BookMarked,
  Check,
  Code,
  FileText,
  FolderInput,
  Home,
  Italic,
  Link2,
  List,
  ListOrdered,
  Loader2,
  Lock,
  LogOut,
  Pencil,
  Pin,
  Plus,
  Search,
  Star,
  Trash2,
  Underline,
  X,
} from "lucide-react";
import { useCrypto } from "@/libs/crypto-context";
import { decryptText, encryptText } from "@/libs/crypto-client";

type ApiNotebook = {
  id: string;
  userId: string;
  parentId: string | null;
  nameCiphertext: string;
  nameNonce: string;
  descriptionCiphertext: string | null;
  descriptionNonce: string | null;
  color: string | null;
  icon: string | null;
  isPinned: boolean;
  position: number;
  encryptionVersion: number;
  createdAt: string;
  updatedAt: string;
};

type DecryptedNotebook = {
  id: string;
  parentId: string | null;
  name: string;
  description: string | null;
  isPinned: boolean;
  position: number;
  updatedAt: string;
};

type ApiNote = {
  id: string;
  userId: string;
  notebookId: string | null;
  titleCiphertext: string;
  titleNonce: string;
  isFavorite: boolean;
  isPinned: boolean;
  isArchived: boolean;
  position: number;
  deletedAt: string | null;
  encryptionVersion: number;
  createdAt: string;
  updatedAt: string;
};

type DecryptedNote = {
  id: string;
  notebookId: string | null;
  title: string;
  isFavorite: boolean;
  isPinned: boolean;
  isArchived: boolean;
  position: number;
  updatedAt: string;
};

type NavView = "all" | "notebooks" | "favorites";

function sortNotebooks(list: DecryptedNotebook[]): DecryptedNotebook[] {
  return [...list].sort((a, b) => {
    if (a.isPinned !== b.isPinned) return a.isPinned ? -1 : 1;
    return a.position - b.position;
  });
}

function sortNotes(list: DecryptedNote[]): DecryptedNote[] {
  return [...list].sort((a, b) => {
    if (a.isPinned !== b.isPinned) return a.isPinned ? -1 : 1;
    return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();
  });
}

function formatRelativeTime(iso: string): string {
  const diffSec = Math.max(
    0,
    Math.floor((Date.now() - new Date(iso).getTime()) / 1000)
  );
  if (diffSec < 60) return "now";
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 30) return `${diffDay}d`;
  const diffMo = Math.floor(diffDay / 30);
  if (diffMo < 12) return `${diffMo}mo`;
  return `${Math.floor(diffMo / 12)}yr`;
}

async function decryptNotebookRow(
  row: ApiNotebook,
  masterKey: CryptoKey
): Promise<DecryptedNotebook> {
  let name = "Untitled Notebook";
  let description: string | null = null;

  try {
    name = await decryptText(
      { ciphertext: row.nameCiphertext, nonce: row.nameNonce },
      masterKey
    );
  } catch {
    name = "[Unable to decrypt]";
  }

  if (row.descriptionCiphertext && row.descriptionNonce) {
    try {
      description = await decryptText(
        {
          ciphertext: row.descriptionCiphertext,
          nonce: row.descriptionNonce,
        },
        masterKey
      );
    } catch {
      description = null;
    }
  }

  return {
    id: row.id,
    parentId: row.parentId,
    name,
    description,
    isPinned: row.isPinned,
    position: row.position,
    updatedAt: row.updatedAt,
  };
}

async function decryptNoteRow(
  row: ApiNote,
  masterKey: CryptoKey
): Promise<DecryptedNote> {
  let title = "Untitled Note";

  try {
    title = await decryptText(
      { ciphertext: row.titleCiphertext, nonce: row.titleNonce },
      masterKey
    );
  } catch {
    title = "[Unable to decrypt]";
  }

  return {
    id: row.id,
    notebookId: row.notebookId,
    title,
    isFavorite: row.isFavorite,
    isPinned: row.isPinned,
    isArchived: row.isArchived,
    position: row.position,
    updatedAt: row.updatedAt,
  };
}

export default function NotesPage() {
  const router = useRouter();
  const { user, masterKey, isUnlocked, isRestoring, logout } = useCrypto();

  const [navView, setNavView] = useState<NavView>("all");
  const [searchQuery, setSearchQuery] = useState("");

  const [notebooks, setNotebooks] = useState<DecryptedNotebook[]>([]);
  const [selectedNotebookId, setSelectedNotebookId] = useState<string | null>(
    null
  );
  const [notes, setNotes] = useState<DecryptedNote[]>([]);
  const [selectedNoteId, setSelectedNoteId] = useState<string | null>(null);

  const [loadingWorkspace, setLoadingWorkspace] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Notebook create / rename state
  const [showNewNotebook, setShowNewNotebook] = useState(false);
  const [newNotebookName, setNewNotebookName] = useState("");
  const [newNotebookDesc, setNewNotebookDesc] = useState("");
  const [creatingNotebook, setCreatingNotebook] = useState(false);

  const [editingNotebookId, setEditingNotebookId] = useState<string | null>(
    null
  );
  const [editingNotebookName, setEditingNotebookName] = useState("");

  // Note create / rename state
  const [creatingNote, setCreatingNote] = useState(false);
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [editingNoteTitle, setEditingNoteTitle] = useState("");

  // Active editor title state
  const [canvasTitle, setCanvasTitle] = useState("");
  const [savingTitle, setSavingTitle] = useState(false);

  // Fetch all notebooks and all non-deleted notes
  const loadWorkspace = useCallback(async (key: CryptoKey) => {
    const [nbRes, notesRes] = await Promise.all([
      fetch("/api/notebooks", { cache: "no-store" }),
      fetch("/api/notes", { cache: "no-store" }),
    ]);

    if (!nbRes.ok || !notesRes.ok) {
      throw new Error("Failed to load workspace data.");
    }

    const nbData = (await nbRes.json()) as { notebooks: ApiNotebook[] };
    const notesData = (await notesRes.json()) as { notes: ApiNote[] };

    const [decryptedNotebooks, decryptedNotes] = await Promise.all([
      Promise.all(nbData.notebooks.map((row) => decryptNotebookRow(row, key))),
      Promise.all(notesData.notes.map((row) => decryptNoteRow(row, key))),
    ]);

    return {
      notebooks: sortNotebooks(decryptedNotebooks),
      notes: sortNotes(decryptedNotes),
    };
  }, []);

  useEffect(() => {
    if (!masterKey) return;
    let active = true;

    Promise.resolve()
      .then(() => {
        if (active) setLoadingWorkspace(true);
        return loadWorkspace(masterKey);
      })
      .then((result) => {
        if (!active) return;
        setNotebooks(result.notebooks);
        setNotes(result.notes);
      })
      .catch((err) => {
        if (!active) return;
        setError(
          err instanceof Error ? err.message : "Failed to load workspace."
        );
      })
      .finally(() => {
        if (active) setLoadingWorkspace(false);
      });

    return () => {
      active = false;
    };
  }, [masterKey, loadWorkspace]);

  const selectedNotebook =
    notebooks.find((nb) => nb.id === selectedNotebookId) ?? null;
  const selectedNote = notes.find((n) => n.id === selectedNoteId) ?? null;

  const noteCountByNotebook = useMemo(() => {
    const map = new Map<string, number>();
    for (const note of notes) {
      if (note.notebookId) {
        map.set(note.notebookId, (map.get(note.notebookId) ?? 0) + 1);
      }
    }
    return map;
  }, [notes]);

  const filteredNotes = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return notes.filter((n) => {
      if (navView === "favorites" && !n.isFavorite) return false;
      if (navView === "notebooks" && selectedNotebookId) {
        if (n.notebookId !== selectedNotebookId) return false;
      }
      if (q && !n.title.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [notes, navView, selectedNotebookId, searchQuery]);

  const pinnedNotes = useMemo(
    () => filteredNotes.filter((n) => n.isPinned),
    [filteredNotes]
  );
  const regularNotes = useMemo(
    () => filteredNotes.filter((n) => !n.isPinned),
    [filteredNotes]
  );

  const filteredNotebooks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return notebooks;
    return notebooks.filter((nb) => nb.name.toLowerCase().includes(q));
  }, [notebooks, searchQuery]);

  function selectNote(note: DecryptedNote | null) {
    setSelectedNoteId(note?.id ?? null);
    setCanvasTitle(note?.title ?? "");
  }

  // Create notebook
  async function handleCreateNotebook(e: FormEvent) {
    e.preventDefault();
    if (!masterKey) return;
    const trimmedName = newNotebookName.trim();
    const trimmedDesc = newNotebookDesc.trim();
    if (!trimmedName) return;

    setCreatingNotebook(true);
    setError(null);

    try {
      const encName = await encryptText(trimmedName, masterKey);
      const encDesc = trimmedDesc
        ? await encryptText(trimmedDesc, masterKey)
        : null;

      const res = await fetch("/api/notebooks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          nameCiphertext: encName.ciphertext,
          nameNonce: encName.nonce,
          descriptionCiphertext: encDesc?.ciphertext ?? null,
          descriptionNonce: encDesc?.nonce ?? null,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Failed to create notebook.");
        return;
      }

      const decrypted = await decryptNotebookRow(data.notebook, masterKey);
      setNotebooks((prev) => sortNotebooks([...prev, decrypted]));
      setNewNotebookName("");
      setNewNotebookDesc("");
      setShowNewNotebook(false);
    } catch {
      setError("Failed to create notebook.");
    } finally {
      setCreatingNotebook(false);
    }
  }

  // Rename notebook
  async function handleRenameNotebook(notebookId: string) {
    if (!masterKey) return;
    const trimmed = editingNotebookName.trim();
    if (!trimmed) {
      setEditingNotebookId(null);
      return;
    }

    setError(null);
    try {
      const encName = await encryptText(trimmed, masterKey);
      const res = await fetch(`/api/notebooks/${notebookId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          nameCiphertext: encName.ciphertext,
          nameNonce: encName.nonce,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Failed to rename notebook.");
        return;
      }

      const decrypted = await decryptNotebookRow(data.notebook, masterKey);
      setNotebooks((prev) =>
        sortNotebooks(
          prev.map((nb) => (nb.id === notebookId ? decrypted : nb))
        )
      );
      setEditingNotebookId(null);
    } catch {
      setError("Failed to rename notebook.");
    }
  }

  // Toggle pin notebook
  async function handleTogglePinNotebook(nb: DecryptedNotebook) {
    setError(null);
    try {
      const res = await fetch(`/api/notebooks/${nb.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isPinned: !nb.isPinned }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Failed to update notebook.");
        return;
      }
      setNotebooks((prev) =>
        sortNotebooks(
          prev.map((item) =>
            item.id === nb.id ? { ...item, isPinned: !nb.isPinned } : item
          )
        )
      );
    } catch {
      setError("Failed to update notebook.");
    }
  }

  // Delete notebook (handles 409 Conflict)
  async function handleDeleteNotebook(nb: DecryptedNotebook) {
    setError(null);
    try {
      const res = await fetch(`/api/notebooks/${nb.id}`, {
        method: "DELETE",
      });
      const data = await res.json();

      if (res.status === 409) {
        setError(
          data.error ||
            "Cannot delete notebook while it still contains notes or sub-notebooks."
        );
        return;
      }

      if (!res.ok) {
        setError(data.error || "Failed to delete notebook.");
        return;
      }

      setNotebooks((prev) => prev.filter((item) => item.id !== nb.id));
      if (selectedNotebookId === nb.id) {
        setSelectedNotebookId(null);
      }
    } catch {
      setError("Failed to delete notebook.");
    }
  }

  // Create note (works with or without a notebook!)
  async function handleCreateNote() {
    if (!masterKey) return;

    setCreatingNote(true);
    setError(null);

    try {
      const encTitle = await encryptText("Untitled Note", masterKey);
      const targetNotebookId =
        navView === "notebooks" ? selectedNotebookId : null;

      const res = await fetch("/api/notes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          notebookId: targetNotebookId,
          titleCiphertext: encTitle.ciphertext,
          titleNonce: encTitle.nonce,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Failed to create note.");
        return;
      }

      const decrypted = await decryptNoteRow(data.note, masterKey);
      setNotes((prev) => sortNotes([decrypted, ...prev]));
      selectNote(decrypted);
    } catch {
      setError("Failed to create note.");
    } finally {
      setCreatingNote(false);
    }
  }

  // Rename note
  async function handleRenameNote(noteId: string, nextTitle: string) {
    if (!masterKey) return;
    const trimmed = nextTitle.trim();
    if (!trimmed) {
      setEditingNoteId(null);
      return;
    }

    setSavingTitle(true);
    setError(null);

    try {
      const encTitle = await encryptText(trimmed, masterKey);
      const res = await fetch(`/api/notes/${noteId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          titleCiphertext: encTitle.ciphertext,
          titleNonce: encTitle.nonce,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Failed to rename note.");
        return;
      }

      const decrypted = await decryptNoteRow(data.note, masterKey);
      setNotes((prev) =>
        sortNotes(prev.map((n) => (n.id === noteId ? decrypted : n)))
      );
      if (selectedNoteId === noteId) {
        setCanvasTitle(decrypted.title);
      }
      setEditingNoteId(null);
    } catch {
      setError("Failed to rename note.");
    } finally {
      setSavingTitle(false);
    }
  }

  // Move note to a notebook (or remove from notebook with null)
  async function handleMoveNote(noteId: string, notebookId: string | null) {
    setError(null);
    try {
      const res = await fetch(`/api/notes/${noteId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ notebookId }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Failed to move note.");
        return;
      }
      setNotes((prev) =>
        prev.map((n) => (n.id === noteId ? { ...n, notebookId } : n))
      );
    } catch {
      setError("Failed to move note.");
    }
  }

  // Toggle pin / favorite note
  async function handlePatchNoteFlags(
    note: DecryptedNote,
    patch: { isPinned?: boolean; isFavorite?: boolean }
  ) {
    setError(null);
    try {
      const res = await fetch(`/api/notes/${note.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(patch),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Failed to update note.");
        return;
      }
      setNotes((prev) =>
        sortNotes(
          prev.map((n) => (n.id === note.id ? { ...n, ...patch } : n))
        )
      );
    } catch {
      setError("Failed to update note.");
    }
  }

  // Soft-delete note (PATCH with deletedAt)
  async function handleSoftDeleteNote(note: DecryptedNote) {
    setError(null);
    try {
      const res = await fetch(`/api/notes/${note.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ deletedAt: new Date().toISOString() }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Failed to delete note.");
        return;
      }
      setNotes((prev) => prev.filter((n) => n.id !== note.id));
      if (selectedNoteId === note.id) {
        selectNote(null);
      }
    } catch {
      setError("Failed to delete note.");
    }
  }

  async function handleLogout() {
    try {
      await logout();
    } finally {
      router.replace("/auth/login");
    }
  }

  // Auth states
  if (isRestoring) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#35384a] text-[#d8dce9]">
        <div className="flex items-center gap-2.5 text-sm">
          <Loader2 className="h-4 w-4 animate-spin" />
          Unlocking workspace...
        </div>
      </main>
    );
  }

  if (!isUnlocked || !user || !masterKey) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#44485d] p-6 text-[#f4f5f9]">
        <div className="w-full max-w-sm space-y-4 rounded-xl border border-white/10 bg-[#35384a] p-8 text-center shadow-xl shadow-black/20">
          <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-lg border border-white/15 bg-[#2b2e3d]">
            <Lock className="h-4 w-4 text-[#c4c8d9]" />
          </div>
          <div className="space-y-1">
            <h1 className="text-lg font-semibold text-white">You are logged out</h1>
            <p className="text-sm text-[#b7bccf]">
              Log in to unlock your local encryption key.
            </p>
          </div>
          <button
            onClick={() => router.replace("/auth/login")}
            className="w-full rounded-lg bg-[#eef0f7] px-4 py-2.5 text-sm font-medium text-[#262936] transition hover:bg-white cursor-pointer"
          >
            Go to Login
          </button>
        </div>
      </main>
    );
  }

  function renderNoteRow(note: DecryptedNote) {
    const isSelected = note.id === selectedNoteId;
    const isEditing = editingNoteId === note.id;

    return (
      <li
        key={note.id}
        className={`group flex items-center gap-1.5 px-3 py-2 text-[13px] transition ${
          isSelected
            ? "bg-[#4a4f66] text-white"
            : "text-[#d5d9e7] hover:bg-white/[0.04] hover:text-white"
        }`}
      >
        {isEditing ? (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleRenameNote(note.id, editingNoteTitle);
            }}
            className="flex flex-1 items-center gap-1"
          >
            <input
              type="text"
              value={editingNoteTitle}
              onChange={(e) => setEditingNoteTitle(e.target.value)}
              autoFocus
              onKeyDown={(e) => {
                if (e.key === "Escape") setEditingNoteId(null);
              }}
              className="min-w-0 flex-1 rounded border border-[#a5b0e3] bg-[#2b2e3d] px-1.5 py-0.5 text-xs text-white outline-none"
            />
            <button
              type="submit"
              aria-label="Save note title"
              className="p-0.5 text-emerald-300 hover:text-emerald-200 cursor-pointer"
            >
              <Check className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setEditingNoteId(null)}
              aria-label="Cancel rename"
              className="p-0.5 text-[#9ca3bc] hover:text-white cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </form>
        ) : (
          <>
            <button
              type="button"
              onClick={() => selectNote(note)}
              className="flex min-w-0 flex-1 items-center justify-between gap-2 text-left cursor-pointer"
            >
              <span className="truncate font-normal">{note.title}</span>
              <span className="flex shrink-0 items-center gap-1.5 group-hover:hidden">
                {note.isFavorite && (
                  <Star className="h-3 w-3 text-[#a5b0e3]" />
                )}
                <span className="text-[11px] text-[#8f96b0]">
                  {formatRelativeTime(note.updatedAt)}
                </span>
              </span>
            </button>

            <div className="hidden shrink-0 items-center gap-0.5 group-hover:flex">
              <button
                type="button"
                onClick={() =>
                  handlePatchNoteFlags(note, { isPinned: !note.isPinned })
                }
                title={note.isPinned ? "Unpin" : "Pin"}
                className={`rounded p-1 hover:bg-white/10 cursor-pointer ${
                  note.isPinned ? "text-[#a5b0e3]" : "text-[#9ca3bc] hover:text-white"
                }`}
              >
                <Pin className="h-3 w-3" />
              </button>
              <button
                type="button"
                onClick={() =>
                  handlePatchNoteFlags(note, { isFavorite: !note.isFavorite })
                }
                title={note.isFavorite ? "Unfavorite" : "Favorite"}
                className={`rounded p-1 hover:bg-white/10 cursor-pointer ${
                  note.isFavorite
                    ? "text-[#a5b0e3]"
                    : "text-[#9ca3bc] hover:text-white"
                }`}
              >
                <Star
                  className={`h-3 w-3 ${
                    note.isFavorite ? "fill-[#a5b0e3]" : ""
                  }`}
                />
              </button>
              <button
                type="button"
                onClick={() => {
                  setEditingNoteId(note.id);
                  setEditingNoteTitle(note.title);
                }}
                title="Rename"
                className="rounded p-1 text-[#9ca3bc] hover:bg-white/10 hover:text-white cursor-pointer"
              >
                <Pencil className="h-3 w-3" />
              </button>
              <button
                type="button"
                onClick={() => handleSoftDeleteNote(note)}
                title="Delete"
                className="rounded p-1 text-[#9ca3bc] hover:bg-red-500/20 hover:text-red-300 cursor-pointer"
              >
                <Trash2 className="h-3 w-3" />
              </button>
            </div>
          </>
        )}
      </li>
    );
  }

  return (
    <div className="flex h-screen w-full overflow-hidden bg-[#35384a] text-[#f4f5f9] font-sans">
      {/* 1. Slim Icon Rail */}
      <nav
        aria-label="Workspace navigation"
        className="flex w-12 shrink-0 flex-col items-center justify-between border-r border-white/10 bg-[#2c2f3e] py-2.5"
      >
        <div className="flex flex-col items-center gap-1">
          <div
            title="CryptNotes"
            className="mb-2 flex h-8 w-8 items-center justify-center rounded-md text-[#a5b0e3]"
          >
            <Lock className="h-4 w-4" strokeWidth={2} />
          </div>

          <button
            type="button"
            title="All Notes"
            onClick={() => {
              setNavView("all");
              setSelectedNotebookId(null);
            }}
            className={`flex h-9 w-9 items-center justify-center rounded-md transition cursor-pointer ${
              navView === "all"
                ? "bg-[#44485d] text-white"
                : "text-[#9ca3bc] hover:bg-white/5 hover:text-white"
            }`}
          >
            <Home className="h-[18px] w-[18px]" strokeWidth={1.75} />
          </button>

          <button
            type="button"
            title="Notebooks"
            onClick={() => setNavView("notebooks")}
            className={`flex h-9 w-9 items-center justify-center rounded-md transition cursor-pointer ${
              navView === "notebooks"
                ? "bg-[#44485d] text-white"
                : "text-[#9ca3bc] hover:bg-white/5 hover:text-white"
            }`}
          >
            <BookMarked className="h-[18px] w-[18px]" strokeWidth={1.75} />
          </button>

          <button
            type="button"
            title="Favorites"
            onClick={() => {
              setNavView("favorites");
              setSelectedNotebookId(null);
            }}
            className={`flex h-9 w-9 items-center justify-center rounded-md transition cursor-pointer ${
              navView === "favorites"
                ? "bg-[#44485d] text-white"
                : "text-[#9ca3bc] hover:bg-white/5 hover:text-white"
            }`}
          >
            <Star className="h-[18px] w-[18px]" strokeWidth={1.75} />
          </button>
        </div>

        <div className="flex flex-col items-center gap-2">
          <div className="group relative">
            <button
              type="button"
              title={user.username}
              aria-label={user.username}
              className="flex h-8 w-8 items-center justify-center rounded-full border border-white/15 bg-[#44485d] text-xs font-semibold uppercase text-white transition hover:border-[#a5b0e3] hover:bg-[#4f546c] cursor-default"
            >
              {user.username.charAt(0)}
            </button>
            <span
              role="tooltip"
              className="pointer-events-none invisible absolute left-11 top-1/2 z-50 -translate-y-1/2 whitespace-nowrap rounded-md border border-white/10 bg-[#1f2230] px-2.5 py-1 text-xs font-medium text-white opacity-0 shadow-lg transition group-hover:visible group-hover:opacity-100"
            >
              {user.username}
            </span>
          </div>

          <button
            type="button"
            title="Logout"
            aria-label="Logout"
            onClick={handleLogout}
            className="flex h-9 w-9 items-center justify-center rounded-md text-[#9ca3bc] transition hover:bg-red-500/15 hover:text-red-300 cursor-pointer"
          >
            <LogOut className="h-[18px] w-[18px]" strokeWidth={1.75} />
          </button>
        </div>
      </nav>

      {/* 2. List Sidebar (Notes or Notebooks) */}
      <aside className="flex w-64 shrink-0 flex-col border-r border-white/10 bg-[#3a3d50]">
        {/* Search header */}
        <div className="flex h-11 shrink-0 items-center border-b border-white/10 px-2.5">
          <div className="flex w-full items-center gap-2 rounded-md border border-white/10 bg-[#2f3242] px-2.5 py-1.5">
            <Search className="h-3.5 w-3.5 shrink-0 text-[#8f96b0]" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={
                navView === "notebooks" && !selectedNotebookId
                  ? "Search notebooks"
                  : "Search in Notes"
              }
              className="min-w-0 flex-1 bg-transparent text-xs text-white placeholder:text-[#8f96b0] outline-none"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                className="text-[#8f96b0] hover:text-white cursor-pointer"
              >
                <X className="h-3 w-3" />
              </button>
            )}
          </div>
        </div>

        {/* List content */}
        <div className="min-h-0 flex-1 overflow-y-auto">
          {loadingWorkspace ? (
            <div className="flex items-center gap-2 px-3 py-4 text-xs text-[#9ca3bc]">
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              Decrypting...
            </div>
          ) : navView === "notebooks" && !selectedNotebookId ? (
            /* Notebooks Directory */
            <div>
              <div className="flex items-center justify-between px-3 py-2 text-[11px] font-semibold uppercase tracking-wider text-[#a5b0e3]">
                <span>Notebooks</span>
                <button
                  type="button"
                  onClick={() => setShowNewNotebook((prev) => !prev)}
                  title="New notebook"
                  className="rounded p-0.5 text-[#b7bccf] hover:bg-white/10 hover:text-white cursor-pointer"
                >
                  {showNewNotebook ? (
                    <X className="h-3.5 w-3.5" />
                  ) : (
                    <Plus className="h-3.5 w-3.5" />
                  )}
                </button>
              </div>

              {showNewNotebook && (
                <form
                  onSubmit={handleCreateNotebook}
                  className="mx-2.5 mb-2 space-y-2 rounded-md border border-white/10 bg-[#2f3242] p-2.5"
                >
                  <input
                    type="text"
                    value={newNotebookName}
                    onChange={(e) => setNewNotebookName(e.target.value)}
                    placeholder="Notebook name"
                    required
                    autoFocus
                    className="w-full rounded border border-white/10 bg-[#252836] px-2 py-1 text-xs text-white placeholder:text-[#7f859e] outline-none focus:border-[#a5b0e3]"
                  />
                  <input
                    type="text"
                    value={newNotebookDesc}
                    onChange={(e) => setNewNotebookDesc(e.target.value)}
                    placeholder="Description (optional)"
                    className="w-full rounded border border-white/10 bg-[#252836] px-2 py-1 text-xs text-white placeholder:text-[#7f859e] outline-none focus:border-[#a5b0e3]"
                  />
                  <button
                    type="submit"
                    disabled={creatingNotebook}
                    className="w-full rounded bg-[#a5b0e3] py-1 text-xs font-medium text-[#1e202e] transition hover:bg-[#b8c1ec] disabled:opacity-60 cursor-pointer"
                  >
                    {creatingNotebook ? "Creating..." : "Create"}
                  </button>
                </form>
              )}

              {filteredNotebooks.length === 0 ? (
                <p className="px-3 py-4 text-xs text-[#8f96b0]">
                  No notebooks yet.
                </p>
              ) : (
                <ul>
                  {filteredNotebooks.map((nb) => {
                    const isEditing = editingNotebookId === nb.id;
                    const count = noteCountByNotebook.get(nb.id) ?? 0;

                    return (
                      <li
                        key={nb.id}
                        className="group flex items-center gap-1.5 px-3 py-2 text-[13px] text-[#d5d9e7] hover:bg-white/[0.04] hover:text-white"
                      >
                        {isEditing ? (
                          <form
                            onSubmit={(e) => {
                              e.preventDefault();
                              handleRenameNotebook(nb.id);
                            }}
                            className="flex flex-1 items-center gap-1"
                          >
                            <input
                              type="text"
                              value={editingNotebookName}
                              onChange={(e) =>
                                setEditingNotebookName(e.target.value)
                              }
                              autoFocus
                              onKeyDown={(e) => {
                                if (e.key === "Escape")
                                  setEditingNotebookId(null);
                              }}
                              className="min-w-0 flex-1 rounded border border-[#a5b0e3] bg-[#2b2e3d] px-1.5 py-0.5 text-xs text-white outline-none"
                            />
                            <button
                              type="submit"
                              className="p-0.5 text-emerald-300 cursor-pointer"
                            >
                              <Check className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingNotebookId(null)}
                              className="p-0.5 text-[#9ca3bc] cursor-pointer"
                            >
                              <X className="h-3.5 w-3.5" />
                            </button>
                          </form>
                        ) : (
                          <>
                            <button
                              type="button"
                              onClick={() => setSelectedNotebookId(nb.id)}
                              title={nb.description ?? nb.name}
                              className="flex min-w-0 flex-1 items-center justify-between gap-2 text-left cursor-pointer"
                            >
                              <span className="flex min-w-0 items-center gap-2">
                                <BookMarked className="h-3.5 w-3.5 shrink-0 text-[#9ca3bc]" />
                                <span className="truncate">{nb.name}</span>
                              </span>
                              <span className="shrink-0 text-[11px] text-[#8f96b0] group-hover:hidden">
                                {count}
                              </span>
                            </button>
                            <div className="hidden shrink-0 items-center gap-0.5 group-hover:flex">
                              <button
                                type="button"
                                onClick={() => handleTogglePinNotebook(nb)}
                                title={nb.isPinned ? "Unpin" : "Pin"}
                                className={`rounded p-1 hover:bg-white/10 cursor-pointer ${
                                  nb.isPinned
                                    ? "text-[#a5b0e3]"
                                    : "text-[#9ca3bc] hover:text-white"
                                }`}
                              >
                                <Pin className="h-3 w-3" />
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingNotebookId(nb.id);
                                  setEditingNotebookName(nb.name);
                                }}
                                title="Rename"
                                className="rounded p-1 text-[#9ca3bc] hover:bg-white/10 hover:text-white cursor-pointer"
                              >
                                <Pencil className="h-3 w-3" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteNotebook(nb)}
                                title="Delete"
                                className="rounded p-1 text-[#9ca3bc] hover:bg-red-500/20 hover:text-red-300 cursor-pointer"
                              >
                                <Trash2 className="h-3 w-3" />
                              </button>
                            </div>
                          </>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          ) : (
            /* Notes List */
            <div>
              {navView === "notebooks" && selectedNotebook && (
                <button
                  type="button"
                  onClick={() => setSelectedNotebookId(null)}
                  className="flex w-full items-center gap-1.5 border-b border-white/10 px-3 py-2 text-xs text-[#a5b0e3] hover:bg-white/[0.03] cursor-pointer"
                >
                  ← All Notebooks
                </button>
              )}

              {pinnedNotes.length > 0 && (
                <div>
                  <div className="px-3 pb-1 pt-2.5 text-[10px] font-semibold uppercase tracking-wider text-[#a5b0e3]">
                    Pinned
                  </div>
                  <ul>{pinnedNotes.map(renderNoteRow)}</ul>
                </div>
              )}

              <div>
                <div className="px-3 pb-1 pt-2.5 text-[10px] font-semibold uppercase tracking-wider text-[#a5b0e3]">
                  {navView === "favorites"
                    ? "Favorites"
                    : selectedNotebook
                      ? selectedNotebook.name
                      : "Notes"}
                </div>
                {regularNotes.length === 0 && pinnedNotes.length === 0 ? (
                  <p className="px-3 py-4 text-xs text-[#8f96b0]">
                    No notes yet. Click + to create one.
                  </p>
                ) : (
                  <ul>{regularNotes.map(renderNoteRow)}</ul>
                )}
              </div>
            </div>
          )}
        </div>
      </aside>

      {/* 3. Full-Height Editor Workspace */}
      <main className="flex min-w-0 flex-1 flex-col bg-[#35384a]">
        {/* Top Tab Bar */}
        <header className="flex h-11 shrink-0 items-center justify-between border-b border-white/10 bg-[#2c2f3e] px-2.5">
          <div className="flex min-w-0 items-center gap-2">
            <button
              type="button"
              onClick={handleCreateNote}
              disabled={creatingNote}
              title="New note"
              aria-label="New note"
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#a5b0e3] text-[#1f2230] transition hover:bg-[#bbc4ee] disabled:opacity-60 cursor-pointer"
            >
              {creatingNote ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Plus className="h-4 w-4" strokeWidth={2.2} />
              )}
            </button>

            {selectedNote && (
              <div className="flex h-8 max-w-[260px] items-center gap-2 rounded-t-md border border-b-0 border-white/10 bg-[#35384a] px-3 text-xs text-[#eef0f7]">
                <FileText className="h-3.5 w-3.5 shrink-0 text-[#a5b0e3]" />
                <span className="truncate">{selectedNote.title}</span>
                <button
                  type="button"
                  onClick={() => selectNote(null)}
                  aria-label="Close note tab"
                  className="text-[#8f96b0] hover:text-white cursor-pointer"
                >
                  <X className="h-3 w-3" />
                </button>
              </div>
            )}
          </div>

          {selectedNote && (
            <div className="flex shrink-0 items-center gap-1">
              <button
                type="button"
                onClick={() =>
                  handlePatchNoteFlags(selectedNote, {
                    isPinned: !selectedNote.isPinned,
                  })
                }
                title={selectedNote.isPinned ? "Unpin note" : "Pin note"}
                className={`rounded p-1.5 transition cursor-pointer ${
                  selectedNote.isPinned
                    ? "bg-white/10 text-[#a5b0e3]"
                    : "text-[#9ca3bc] hover:bg-white/5 hover:text-white"
                }`}
              >
                <Pin className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() =>
                  handlePatchNoteFlags(selectedNote, {
                    isFavorite: !selectedNote.isFavorite,
                  })
                }
                title={
                  selectedNote.isFavorite
                    ? "Remove from favorites"
                    : "Add to favorites"
                }
                className={`rounded p-1.5 transition cursor-pointer ${
                  selectedNote.isFavorite
                    ? "bg-white/10 text-[#a5b0e3]"
                    : "text-[#9ca3bc] hover:bg-white/5 hover:text-white"
                }`}
              >
                <Star
                  className={`h-3.5 w-3.5 ${
                    selectedNote.isFavorite ? "fill-[#a5b0e3]" : ""
                  }`}
                />
              </button>
              <button
                type="button"
                onClick={() => handleSoftDeleteNote(selectedNote)}
                title="Delete note"
                className="rounded p-1.5 text-[#9ca3bc] transition hover:bg-red-500/15 hover:text-red-300 cursor-pointer"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          )}
        </header>

        {/* Quiet Formatting Toolbar (Step 3 TipTap hooks in here) */}
        <div className="flex h-9 shrink-0 items-center gap-1 border-b border-white/10 bg-[#35384a] px-4 text-[#7f859e]">
          <Bold className="mx-1.5 h-3.5 w-3.5" />
          <Italic className="mx-1.5 h-3.5 w-3.5" />
          <Underline className="mx-1.5 h-3.5 w-3.5" />
          <span className="mx-1.5 h-4 w-px bg-white/10" />
          <List className="mx-1.5 h-3.5 w-3.5" />
          <ListOrdered className="mx-1.5 h-3.5 w-3.5" />
          <AlignLeft className="mx-1.5 h-3.5 w-3.5" />
          <span className="mx-1.5 h-4 w-px bg-white/10" />
          <Link2 className="mx-1.5 h-3.5 w-3.5" />
          <Code className="mx-1.5 h-3.5 w-3.5" />
          <span className="ml-auto text-[11px] text-[#7f859e]">
            Editor connects in Step 3
          </span>
        </div>

        {/* Error banner */}
        {error && (
          <div
            role="alert"
            className="mx-6 mt-3 flex items-center justify-between gap-2 rounded-md border border-red-400/30 bg-red-500/15 px-3 py-2 text-xs text-red-200"
          >
            <span className="flex items-center gap-2">
              <AlertCircle className="h-3.5 w-3.5 shrink-0" />
              {error}
            </span>
            <button
              type="button"
              onClick={() => setError(null)}
              className="text-red-200/80 hover:text-white cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {/* Document Writing Area */}
        <div className="min-h-0 flex-1 overflow-y-auto px-8 py-8 md:px-14">
          {selectedNote ? (
            <div className="mx-auto max-w-3xl space-y-5">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  handleRenameNote(selectedNote.id, canvasTitle);
                }}
              >
                <input
                  type="text"
                  value={canvasTitle}
                  onChange={(e) => setCanvasTitle(e.target.value)}
                  onBlur={() => {
                    if (
                      canvasTitle.trim() &&
                      canvasTitle.trim() !== selectedNote.title
                    ) {
                      handleRenameNote(selectedNote.id, canvasTitle);
                    }
                  }}
                  placeholder="Note title"
                  className="w-full bg-transparent text-[28px] font-semibold tracking-tight text-white placeholder:text-[#7f859e] outline-none"
                />
              </form>

              {/* Inline Notebook Assignment */}
              <div className="flex items-center gap-3 text-xs text-[#9ca3bc]">
                <label className="inline-flex items-center gap-1.5">
                  <FolderInput className="h-3.5 w-3.5" />
                  <select
                    value={selectedNote.notebookId ?? ""}
                    onChange={(e) =>
                      handleMoveNote(
                        selectedNote.id,
                        e.target.value ? e.target.value : null
                      )
                    }
                    className="rounded border border-white/10 bg-[#2c2f3e] px-2 py-1 text-xs text-[#d5d9e7] outline-none focus:border-[#a5b0e3]"
                  >
                    <option value="">No notebook</option>
                    {notebooks.map((nb) => (
                      <option key={nb.id} value={nb.id}>
                        {nb.name}
                      </option>
                    ))}
                  </select>
                </label>
                {savingTitle && (
                  <span className="text-[#a5b0e3]">Saving...</span>
                )}
              </div>

              <div className="pt-2 text-sm leading-relaxed text-[#7f859e]">
                Start typing here once TipTap / Excalidraw is wired up in Step
                3...
              </div>
            </div>
          ) : (
            <div className="flex h-full flex-col items-start justify-center mx-auto max-w-md space-y-3">
              <p className="text-sm text-[#9ca3bc]">
                Select a note from the list, or click the{" "}
                <span className="font-medium text-[#eef0f7]">+</span> button in
                the top bar to start writing immediately.
              </p>
              <button
                type="button"
                onClick={handleCreateNote}
                disabled={creatingNote}
                className="inline-flex items-center gap-2 rounded-md bg-[#a5b0e3] px-3.5 py-2 text-xs font-medium text-[#1f2230] transition hover:bg-[#bbc4ee] disabled:opacity-60 cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                New Note
              </button>
            </div>
          )}
        </div>

        {/* Bottom Status Bar */}
        <footer className="flex h-7 shrink-0 items-center justify-between border-t border-white/10 bg-[#2c2f3e] px-3 text-[11px] text-[#8f96b0]">
          <div className="flex items-center gap-2.5" />
          <div className="flex items-center gap-3">
            {selectedNote && (
              <>
                <span>
                  {notebooks.find((n) => n.id === selectedNote.notebookId)
                    ?.name ?? "No notebook"}
                </span>
                <span>
                  {new Date(selectedNote.updatedAt).toLocaleString()}
                </span>
              </>
            )}
          </div>
        </footer>
      </main>
    </div>
  );
}
