"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useCurrentUser } from "@/lib/useCurrentUser";

type ConversationSummary = {
  id: string;
  otherUser?: { id: string; displayName: string; avatarUrl: string };
  lastMessage: { title: string; artist: string; source: string } | null;
};

const SOURCE_EMOJI: Record<string, string> = {
  SPOTIFY: "🟢",
  YOUTUBE: "▶️",
  DEEZER: "🎧",
  LYRICS: "✒️",
};

export default function HomePage() {
  const router = useRouter();
  const me = useCurrentUser();
  const [conversations, setConversations] = useState<ConversationSummary[]>([]);
  const [newEmail, setNewEmail] = useState("");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (me === null) router.push("/login");
  }, [me, router]);

  useEffect(() => {
    if (!me) return;
    fetch("/api/conversations")
      .then((res) => res.json())
      .then((data) => setConversations(data.conversations ?? []));
  }, [me]);

  async function startConversation(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const res = await fetch("/api/conversations", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: newEmail }),
    });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error ?? "Could not start conversation");
      return;
    }
    router.push(`/c/${data.id}`);
  }

  if (!me) return null;

  return (
    <main className="flex-1 max-w-lg w-full mx-auto p-6 space-y-6">
      <header className="flex items-center justify-between">
        <h1 className="text-2xl font-bold brand-text">Bluz</h1>
        <Link
          href="/profile"
          className="flex items-center gap-2 text-sm text-[var(--muted)] hover:text-[var(--foreground)] transition-colors"
        >
          {me.avatarUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={me.avatarUrl} alt="" className="w-7 h-7 rounded-full object-cover" />
          ) : (
            <span className="w-7 h-7 rounded-full bg-gradient-to-br from-[var(--accent)] to-[var(--accent-2)] flex items-center justify-center text-xs font-bold text-white">
              {me.displayName[0]?.toUpperCase()}
            </span>
          )}
          {me.displayName}
        </Link>
      </header>

      <form onSubmit={startConversation} className="flex gap-2">
        <input
          className="input-field flex-1"
          placeholder="Start a conversation by email"
          value={newEmail}
          onChange={(e) => setNewEmail(e.target.value)}
          required
        />
        <button className="btn-primary">Go</button>
      </form>
      {error && <p className="text-sm text-[var(--danger)]">{error}</p>}

      <ul className="card divide-y divide-[var(--border)] overflow-hidden">
        {conversations.length === 0 && (
          <li className="p-5 text-sm text-[var(--muted)]">
            No conversations yet — send someone a song.
          </li>
        )}
        {conversations.map((c) => (
          <li key={c.id}>
            <Link
              href={`/c/${c.id}`}
              className="flex items-center gap-3 p-4 hover:bg-[var(--surface-2)] transition-colors"
            >
              {c.otherUser?.avatarUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={c.otherUser.avatarUrl}
                  alt=""
                  className="w-11 h-11 rounded-full object-cover shrink-0"
                />
              ) : (
                <div className="w-11 h-11 rounded-full bg-gradient-to-br from-[var(--accent)] to-[var(--accent-2)] flex items-center justify-center text-sm font-bold text-white shrink-0">
                  {c.otherUser?.displayName?.[0]?.toUpperCase() ?? "?"}
                </div>
              )}
              <div className="flex-1 min-w-0">
                <p className="font-medium">{c.otherUser?.displayName ?? "Unknown"}</p>
                <p className="text-sm text-[var(--muted)] truncate">
                  {c.lastMessage
                    ? `${SOURCE_EMOJI[c.lastMessage.source] ?? "🎵"} ${c.lastMessage.title}${
                        c.lastMessage.artist ? ` — ${c.lastMessage.artist}` : ""
                      }`
                    : "No messages yet"}
                </p>
              </div>
            </Link>
          </li>
        ))}
      </ul>
    </main>
  );
}
