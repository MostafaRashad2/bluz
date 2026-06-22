"use client";

import { useEffect, useRef, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { useCurrentUser } from "@/lib/useCurrentUser";
import { ALLOWED_REACTIONS } from "@/lib/reactions";
import { sourceIcon, isVideoEmbed } from "@/lib/sourceIcons";

type Reaction = { emoji: string; userId: string; userName: string };

type Message = {
  id: string;
  senderId: string;
  senderName: string;
  source: "SPOTIFY" | "YOUTUBE" | "DEEZER" | "LYRICS";
  sourceUrl: string;
  title: string;
  artist: string;
  coverUrl: string;
  embedUrl: string;
  lyricsText: string;
  createdAt: string;
  reactions: Reaction[];
};

type Candidate = {
  source: "SPOTIFY" | "YOUTUBE" | "DEEZER";
  sourceUrl: string;
  title: string;
  artist: string;
  coverUrl: string;
  embedUrl: string;
  durationSeconds?: number;
};

function formatDuration(seconds?: number): string | null {
  if (!seconds || seconds <= 0) return null;
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = Math.floor(seconds % 60);
  const mm = h > 0 ? String(m).padStart(2, "0") : String(m);
  const ss = String(s).padStart(2, "0");
  return h > 0 ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}

export default function ConversationPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const me = useCurrentUser();

  const [messages, setMessages] = useState<Message[]>([]);
  const [mode, setMode] = useState<"link" | "search" | "lyrics">("link");
  const [input, setInput] = useState("");
  const [lyricsTitle, setLyricsTitle] = useState("");
  const [candidates, setCandidates] = useState<Candidate[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [pickerFor, setPickerFor] = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (me === null) router.push("/login");
  }, [me, router]);

  useEffect(() => {
    if (!me) return;
    fetch(`/api/conversations/${id}/messages`)
      .then((res) => res.json())
      .then((data) => setMessages(data.messages ?? []));
  }, [id, me]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  async function sendCandidate(c: Candidate) {
    setBusy(true);
    const res = await fetch(`/api/conversations/${id}/messages`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(c),
    });
    setBusy(false);
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      setError(data.error ?? "Failed to send");
      return;
    }
    const data = await res.json();
    setMessages((prev) => [
      ...prev,
      {
        id: data.id,
        senderId: me!.id,
        senderName: me!.displayName,
        ...c,
        lyricsText: "",
        createdAt: new Date().toISOString(),
        reactions: [],
      },
    ]);
    setCandidates([]);
    setInput("");
  }

  async function handleResolve(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!input.trim()) return;
    setBusy(true);
    const isUrl = /^https?:\/\//i.test(input.trim());
    const res = await fetch("/api/music/resolve", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(isUrl ? { url: input.trim() } : { query: input.trim() }),
    });
    setBusy(false);
    const data = await res.json();
    if (!res.ok) {
      setError(data.error ?? "Could not resolve that");
      return;
    }
    if (isUrl && data.results.length === 1) {
      sendCandidate(data.results[0]);
    } else {
      setCandidates(data.results);
    }
  }

  async function handleSendLyrics(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!lyricsTitle.trim() || !input.trim()) return;
    setBusy(true);
    const res = await fetch(`/api/conversations/${id}/messages`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ source: "LYRICS", title: lyricsTitle.trim(), lyricsText: input.trim() }),
    });
    setBusy(false);
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      setError(data.error ?? "Failed to send");
      return;
    }
    const data = await res.json();
    setMessages((prev) => [
      ...prev,
      {
        id: data.id,
        senderId: me!.id,
        senderName: me!.displayName,
        source: "LYRICS",
        sourceUrl: "",
        title: lyricsTitle.trim(),
        artist: "",
        coverUrl: "",
        embedUrl: "",
        lyricsText: input.trim(),
        createdAt: new Date().toISOString(),
        reactions: [],
      },
    ]);
    setInput("");
    setLyricsTitle("");
  }

  async function toggleReaction(messageId: string, emoji: string) {
    setPickerFor(null);
    const res = await fetch(`/api/messages/${messageId}/reactions`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ emoji }),
    });
    if (!res.ok) return;
    const data = await res.json();
    setMessages((prev) =>
      prev.map((m) => (m.id === messageId ? { ...m, reactions: data.reactions } : m))
    );
  }

  if (!me) return null;

  return (
    <main className="flex-1 flex flex-col max-w-lg w-full mx-auto">
      <header className="glass sticky top-0 z-10 flex items-center gap-3 p-4 border-b border-[var(--border)]">
        <Link href="/" className="text-sm text-[var(--muted)] hover:text-[var(--foreground)]">
          ← Back
        </Link>
      </header>

      <div className="flex-1 overflow-y-auto p-4">
        {messages.map((m, i) => {
          const prev = messages[i - 1];
          const next = messages[i + 1];
          const groupedWithPrev = !!prev && prev.senderId === m.senderId;
          const groupedWithNext = !!next && next.senderId === m.senderId;
          return (
            <div key={m.id} className={groupedWithPrev ? "mt-1" : "mt-4"}>
              <MessageBubble
                message={m}
                isMine={m.senderId === me.id}
                myUserId={me.id}
                showLabel={!groupedWithPrev}
                showTail={!groupedWithNext}
                pickerOpen={pickerFor === m.id}
                onTogglePicker={() => setPickerFor(pickerFor === m.id ? null : m.id)}
                onReact={(emoji) => toggleReaction(m.id, emoji)}
              />
            </div>
          );
        })}
        <div ref={bottomRef} />
      </div>

      {candidates.length > 0 && (
        <div className="card mx-4 mb-2 p-3 space-y-1 max-h-64 overflow-y-auto">
          <p className="text-xs text-[var(--muted)] px-1">Pick one to send</p>
          {candidates.map((c, i) => (
            <button
              key={i}
              disabled={busy}
              onClick={() => sendCandidate(c)}
              className="flex items-center gap-3 w-full text-left p-2 rounded-xl hover:bg-[var(--surface-2)] transition-colors"
            >
              <div className="relative shrink-0">
                {c.coverUrl && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={c.coverUrl} alt="" className="w-10 h-10 rounded-lg object-cover" />
                )}
                <span className="absolute -bottom-1 -right-1 text-xs bg-[var(--surface)] rounded-full leading-none p-0.5">
                  {sourceIcon(c.source)}
                </span>
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium truncate">{c.title}</p>
                <p className="text-xs text-[var(--muted)] truncate">{c.artist}</p>
              </div>
              {formatDuration(c.durationSeconds) && (
                <span className="text-xs text-[var(--muted)] shrink-0">
                  {formatDuration(c.durationSeconds)}
                </span>
              )}
            </button>
          ))}
          <button
            onClick={() => setCandidates([])}
            className="text-xs text-[var(--muted)] underline px-1"
          >
            Cancel
          </button>
        </div>
      )}

      <div className="glass border-t border-[var(--border)] p-3 space-y-3">
        <div className="flex gap-1.5">
          <button
            type="button"
            data-active={mode === "link"}
            className="pill-tab"
            onClick={() => {
              setMode("link");
              setCandidates([]);
            }}
          >
            Link
          </button>
          <button
            type="button"
            data-active={mode === "search"}
            className="pill-tab"
            onClick={() => {
              setMode("search");
              setCandidates([]);
            }}
          >
            Search
          </button>
          <button
            type="button"
            data-active={mode === "lyrics"}
            className="pill-tab"
            onClick={() => {
              setMode("lyrics");
              setCandidates([]);
            }}
          >
            Lyrics
          </button>
        </div>

        {error && <p className="text-sm text-[var(--danger)]">{error}</p>}

        {mode === "lyrics" ? (
          <form onSubmit={handleSendLyrics} className="space-y-2">
            <input
              className="input-field"
              placeholder="Song title"
              value={lyricsTitle}
              onChange={(e) => setLyricsTitle(e.target.value)}
            />
            <div className="flex gap-2">
              <textarea
                className="input-field flex-1 resize-none"
                placeholder="Paste a lyric..."
                rows={2}
                value={input}
                onChange={(e) => setInput(e.target.value)}
              />
              <button disabled={busy} className="btn-primary self-end">
                Send
              </button>
            </div>
          </form>
        ) : (
          <form onSubmit={handleResolve} className="flex gap-2">
            <input
              className="input-field flex-1"
              placeholder={
                mode === "link"
                  ? "Paste a Spotify, YouTube, or Deezer link"
                  : "Search for a song or artist"
              }
              value={input}
              onChange={(e) => {
                const value = e.target.value;
                setInput(value);
                if (!value.trim() && candidates.length > 0) setCandidates([]);
              }}
            />
            <button disabled={busy} className="btn-primary">
              {mode === "link" ? "Send" : "Search"}
            </button>
          </form>
        )}
      </div>
    </main>
  );
}

function MessageBubble({
  message,
  isMine,
  myUserId,
  showTail,
  pickerOpen,
  onTogglePicker,
  onReact,
}: {
  message: Message;
  isMine: boolean;
  myUserId: string;
  showTail: boolean;
  showLabel: boolean;
  pickerOpen: boolean;
  onTogglePicker: () => void;
  onReact: (emoji: string) => void;
}) {
  const grouped = groupReactions(message.reactions);
  const [showLyrics, setShowLyrics] = useState(false);
  const [lyrics, setLyrics] = useState<string | null>(null);
  const [lyricsLoading, setLyricsLoading] = useState(false);
  const [lyricsError, setLyricsError] = useState<string | null>(null);

  async function toggleLyrics() {
    if (showLyrics) {
      setShowLyrics(false);
      return;
    }
    setShowLyrics(true);
    if (lyrics !== null || lyricsLoading) return;
    setLyricsLoading(true);
    setLyricsError(null);
    const params = new URLSearchParams({ title: message.title, artist: message.artist });
    const res = await fetch(`/api/music/lyrics?${params}`);
    const data = await res.json();
    setLyricsLoading(false);
    if (!res.ok) {
      setLyricsError(data.error ?? "No lyrics found");
      return;
    }
    setLyrics(data.lyrics);
  }

  const tailClass = isMine
    ? showTail
      ? "rounded-br-3xl"
      : "rounded-br-md"
    : showTail
      ? "rounded-bl-3xl"
      : "rounded-bl-md";

  return (
    <div className={`flex flex-col ${isMine ? "items-end" : "items-start"} group`}>
      <div className="flex items-end gap-1.5">
        {!isMine && (
          <button
            onClick={onTogglePicker}
            className="opacity-0 group-hover:opacity-100 transition-opacity text-sm px-1.5 py-1 rounded-full hover:bg-[var(--surface-2)]"
            aria-label="React"
          >
            🙂
          </button>
        )}
        <div
          className={`max-w-[78%] rounded-3xl ${tailClass} p-3.5 ${
            isMine
              ? "bg-gradient-to-br from-[var(--accent)] to-[var(--accent-2)] text-white"
              : "card"
          }`}
        >
          {message.source === "LYRICS" ? (
            <div>
              <p className="text-xs opacity-75 mb-1 flex items-center gap-1">
                <span>{sourceIcon(message.source)}</span> {message.title}
              </p>
              <p className="whitespace-pre-wrap text-sm italic leading-relaxed">
                {message.lyricsText}
              </p>
            </div>
          ) : (
            <div className="space-y-2">
              <div className="flex items-center gap-2.5">
                <div className="relative shrink-0">
                  {message.coverUrl && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={message.coverUrl}
                      alt=""
                      className="w-11 h-11 rounded-xl object-cover shadow-sm"
                    />
                  )}
                  <span className="absolute -bottom-1 -right-1 text-xs bg-[var(--surface)] rounded-full leading-none p-0.5">
                    {sourceIcon(message.source)}
                  </span>
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold truncate">{message.title}</p>
                  {message.artist && (
                    <p className="text-xs opacity-75 truncate">{message.artist}</p>
                  )}
                </div>
                <button
                  onClick={toggleLyrics}
                  className="text-xs shrink-0 px-2 py-1 rounded-full bg-black/15 hover:bg-black/25 transition-colors"
                >
                  {showLyrics ? "Hide lyrics" : "Lyrics"}
                </button>
              </div>
              {message.embedUrl &&
                (isVideoEmbed(message.source) ? (
                  <div className="relative w-full aspect-video rounded-xl overflow-hidden">
                    <iframe
                      src={message.embedUrl}
                      className="absolute inset-0 w-full h-full"
                      style={{ border: 0 }}
                      allow="encrypted-media; autoplay; clipboard-write; fullscreen"
                      loading="lazy"
                    />
                  </div>
                ) : (
                  <iframe
                    src={message.embedUrl}
                    width="100%"
                    height={80}
                    style={{ border: 0, borderRadius: 14 }}
                    allow="encrypted-media; autoplay; clipboard-write; fullscreen"
                    loading="lazy"
                  />
                ))}
              {showLyrics && (
                <div className="bg-black/15 rounded-xl p-3 max-h-48 overflow-y-auto">
                  {lyricsLoading && <p className="text-xs opacity-75">Loading lyrics...</p>}
                  {lyricsError && <p className="text-xs opacity-75">{lyricsError}</p>}
                  {lyrics && (
                    <p className="whitespace-pre-wrap text-xs leading-relaxed opacity-90">
                      {lyrics}
                    </p>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
        {isMine && (
          <button
            onClick={onTogglePicker}
            className="opacity-0 group-hover:opacity-100 transition-opacity text-sm px-1.5 py-1 rounded-full hover:bg-[var(--surface-2)]"
            aria-label="React"
          >
            🙂
          </button>
        )}
      </div>

      {pickerOpen && (
        <div className="card mt-1.5 px-2 py-1.5 flex gap-1">
          {ALLOWED_REACTIONS.map((emoji) => (
            <button
              key={emoji}
              onClick={() => onReact(emoji)}
              className="text-base p-1 rounded-lg hover:bg-[var(--surface-2)] hover:scale-110 transition-transform"
            >
              {emoji}
            </button>
          ))}
        </div>
      )}

      {grouped.length > 0 && (
        <div className="flex gap-1 mt-1.5 flex-wrap">
          {grouped.map(({ emoji, count, mine }) => (
            <button
              key={emoji}
              onClick={() => onReact(emoji)}
              className="text-xs px-2 py-0.5 rounded-full border flex items-center gap-1 transition-colors"
              style={{
                borderColor: mine ? "var(--accent)" : "var(--border)",
                background: mine ? "var(--accent-soft)" : "var(--surface-2)",
              }}
            >
              <span>{emoji}</span>
              <span className="text-[var(--muted)]">{count}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );

  function groupReactions(reactions: Reaction[]) {
    const map = new Map<string, { count: number; mine: boolean }>();
    for (const r of reactions) {
      const entry = map.get(r.emoji) ?? { count: 0, mine: false };
      entry.count += 1;
      if (r.userId === myUserId) entry.mine = true;
      map.set(r.emoji, entry);
    }
    return Array.from(map.entries()).map(([emoji, v]) => ({ emoji, ...v }));
  }
}
