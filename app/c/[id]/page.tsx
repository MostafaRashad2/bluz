"use client";

import { useEffect, useRef, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { useCurrentUser } from "@/lib/useCurrentUser";
import { ALLOWED_REACTIONS } from "@/lib/reactions";
import { sourceIcon, sourceLabel, isVideoEmbed } from "@/lib/sourceIcons";
import Avatar from "@/app/components/Avatar";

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
  seen: boolean;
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

type OtherUser = { id: string; displayName: string; avatarUrl: string } | undefined;

function formatDuration(seconds?: number): string | null {
  if (!seconds || seconds <= 0) return null;
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = Math.floor(seconds % 60);
  const mm = h > 0 ? String(m).padStart(2, "0") : String(m);
  const ss = String(s).padStart(2, "0");
  return h > 0 ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}

function formatClockTime(iso: string): string {
  return new Date(iso).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
}

function dayLabel(iso: string): string {
  const date = new Date(iso);
  const today = new Date();
  const yesterday = new Date();
  yesterday.setDate(today.getDate() - 1);
  const sameDay = (a: Date, b: Date) =>
    a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
  if (sameDay(date, today)) return "Today";
  if (sameDay(date, yesterday)) return "Yesterday";
  return date.toLocaleDateString([], { weekday: "long" });
}

export default function ConversationPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const me = useCurrentUser();

  const [messages, setMessages] = useState<Message[]>([]);
  const [otherUser, setOtherUser] = useState<OtherUser>(undefined);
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
    fetch("/api/conversations")
      .then((res) => res.json())
      .then((data) => {
        const conv = (data.conversations ?? []).find((c: { id: string }) => c.id === id);
        setOtherUser(conv?.otherUser);
      });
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
        seen: false,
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
        seen: false,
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

  const lastMineId = [...messages].reverse().find((m) => m.senderId === me.id)?.id;

  return (
    <main className="flex-1 flex flex-col max-w-lg w-full mx-auto">
      <header className="glass sticky top-0 z-10 flex items-center gap-3 p-4 border-b border-[var(--border)]">
        <Link
          href="/"
          aria-label="Back to chats"
          className="flex items-center justify-center w-10 h-10 -ml-1.5 -my-1.5 rounded-full text-xl text-[var(--muted)] hover:text-[var(--foreground)] hover:bg-[var(--surface-2)] transition-colors"
        >
          ‹
        </Link>
        <Avatar src={otherUser?.avatarUrl} name={otherUser?.displayName ?? "?"} size={40} />
        <p className="text-sm font-semibold">{otherUser?.displayName ?? "..."}</p>
      </header>

      <div className="flex-1 overflow-y-auto p-4">
        {messages.map((m, i) => {
          const prevMsg = messages[i - 1];
          const groupedWithPrev = !!prevMsg && prevMsg.senderId === m.senderId;
          const newDay = !prevMsg || dayLabel(prevMsg.createdAt) !== dayLabel(m.createdAt);
          return (
            <div key={m.id}>
              {newDay && (
                <div className="flex justify-center my-4">
                  <span className="text-xs text-[var(--muted)] bg-[var(--surface)] border border-[var(--border)] px-3 py-1 rounded-full">
                    {dayLabel(m.createdAt)}
                  </span>
                </div>
              )}
              <div className={groupedWithPrev && !newDay ? "mt-1.5" : "mt-4"}>
                <MessageBubble
                  message={m}
                  isMine={m.senderId === me.id}
                  myUserId={me.id}
                  showSeenCaption={m.id === lastMineId}
                  pickerOpen={pickerFor === m.id}
                  onTogglePicker={() => setPickerFor(pickerFor === m.id ? null : m.id)}
                  onReact={(emoji) => toggleReaction(m.id, emoji)}
                />
              </div>
            </div>
          );
        })}
        <div ref={bottomRef} />
      </div>

      {candidates.length > 0 && (
        <div className="glass mx-3.5 mb-2 rounded-[18px] overflow-hidden">
          <p className="text-[11px] uppercase tracking-wide font-semibold text-[var(--muted)] px-3.5 pt-3 pb-1">
            Pick one to send
          </p>
          <div className="max-h-64 overflow-y-auto pb-2">
            {candidates.map((c, i) => (
              <button
                key={i}
                disabled={busy}
                onClick={() => sendCandidate(c)}
                className="flex items-center gap-3 w-full text-left px-3.5 py-2 hover:bg-[var(--surface-2)] transition-colors"
              >
                <div className="relative shrink-0">
                  {c.coverUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={c.coverUrl} alt="" className="w-10 h-10 rounded-lg object-cover" />
                  ) : (
                    <div className="w-10 h-10 rounded-lg song-card-art-fallback" />
                  )}
                  <span className="absolute -bottom-1.5 -right-1.5 w-4 h-4 rounded-full bg-[var(--surface)] border border-[var(--border)] flex items-center justify-center text-[9px]">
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
          </div>
          <button
            onClick={() => setCandidates([])}
            className="text-xs text-[var(--muted)] underline px-3.5 pb-3"
          >
            Cancel
          </button>
        </div>
      )}

      <div className="glass border-t border-[var(--border)] p-3 space-y-2.5">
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
            <div className="flex items-end gap-2.5">
              <textarea
                className="input-field flex-1 resize-none rounded-[999px/14px]"
                placeholder="Paste a lyric..."
                rows={1}
                value={input}
                onChange={(e) => setInput(e.target.value)}
              />
              <button
                disabled={busy}
                className="w-11 h-11 shrink-0 rounded-full bg-gradient-to-br from-[var(--accent)] to-[var(--accent-2)] flex items-center justify-center shadow-[0_8px_20px_-8px_rgba(236,72,153,0.7)] disabled:opacity-50"
                aria-label="Send"
              >
                <ArrowIcon />
              </button>
            </div>
          </form>
        ) : (
          <form onSubmit={handleResolve} className="flex items-center gap-2.5">
            <div className="flex-1 flex items-center gap-2.5 bg-[var(--surface-2)] border border-[var(--border)] rounded-full px-3.5 py-2.5 focus-within:border-[var(--accent)] transition-colors">
              <SearchIcon />
              <input
                className="flex-1 bg-transparent outline-none text-[13.5px] placeholder:text-[var(--muted)]"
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
              {mode === "link" && !input && <ClipboardIcon />}
            </div>
            <button
              disabled={busy}
              className="w-11 h-11 shrink-0 rounded-full bg-gradient-to-br from-[var(--accent)] to-[var(--accent-2)] flex items-center justify-center shadow-[0_8px_20px_-8px_rgba(236,72,153,0.7)] disabled:opacity-50"
              aria-label={mode === "link" ? "Send" : "Search"}
            >
              {mode === "link" ? <ArrowIcon /> : <SearchIcon stroke="#fff" />}
            </button>
          </form>
        )}
      </div>
    </main>
  );
}

function SearchIcon({ stroke = "var(--muted)" }: { stroke?: string }) {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke={stroke} strokeWidth="2" strokeLinecap="round">
      <circle cx="11" cy="11" r="7" />
      <line x1="21" y1="21" x2="16.5" y2="16.5" />
    </svg>
  );
}

function ClipboardIcon() {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="var(--muted)"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <rect x="6" y="4" width="12" height="16" rx="2.2" />
      <rect x="9" y="2" width="6" height="4" rx="1.2" />
    </svg>
  );
}

function ArrowIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M5 12h13" />
      <path d="M12.5 6l6 6-6 6" />
    </svg>
  );
}

function MessageBubble({
  message,
  isMine,
  myUserId,
  showSeenCaption,
  pickerOpen,
  onTogglePicker,
  onReact,
}: {
  message: Message;
  isMine: boolean;
  myUserId: string;
  showSeenCaption: boolean;
  pickerOpen: boolean;
  onTogglePicker: () => void;
  onReact: (emoji: string) => void;
}) {
  const grouped = groupReactions(message.reactions);
  const [playing, setPlaying] = useState(false);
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

  if (message.source === "LYRICS") {
    return (
      <div className={`flex flex-col ${isMine ? "items-end" : "items-start"} group`}>
        <div
          className={`max-w-[78%] rounded-2xl p-3.5 ${
            isMine
              ? "bg-gradient-to-br from-[var(--accent)] to-[var(--accent-2)] text-white"
              : "card"
          }`}
        >
          <p className="text-xs opacity-75 mb-1 flex items-center gap-1">
            <span>{sourceIcon(message.source)}</span> {message.title}
          </p>
          <p className="whitespace-pre-wrap text-sm italic leading-relaxed">{message.lyricsText}</p>
        </div>
        <ReactionRow
          grouped={grouped}
          isMine={isMine}
          pickerOpen={pickerOpen}
          onTogglePicker={onTogglePicker}
          onReact={onReact}
        />
        {isMine && showSeenCaption && (
          <span className="text-[11px] text-[var(--muted)] mt-1.5 pr-0.5">
            {message.seen ? "Seen" : "Sent"} · {formatClockTime(message.createdAt)}
          </span>
        )}
      </div>
    );
  }

  return (
    <div className={`flex flex-col ${isMine ? "items-end" : "items-start"} group`}>
      <div className="song-card" data-outgoing={isMine}>
        {playing && message.embedUrl ? (
          isVideoEmbed(message.source) ? (
            // Real video needs its native 16:9 box — forcing it into the
            // square art frame clips YouTube's own controls (incl. the
            // fullscreen button) against our overflow:hidden card edge.
            <div className="relative w-full aspect-video">
              <iframe
                src={message.embedUrl}
                className="absolute inset-0 w-full h-full"
                style={{ border: 0 }}
                allow="encrypted-media; autoplay; clipboard-write; fullscreen"
                allowFullScreen
                loading="lazy"
              />
            </div>
          ) : (
            <div className="flex items-center bg-[var(--surface-2)]">
              <iframe
                src={message.embedUrl}
                width="100%"
                height={80}
                style={{ border: 0 }}
                allow="encrypted-media; autoplay; clipboard-write; fullscreen"
                allowFullScreen
                loading="lazy"
              />
            </div>
          )
        ) : (
          <div
            className={`song-card-art ${!message.coverUrl ? "song-card-art-fallback" : ""}`}
            style={message.coverUrl ? { backgroundImage: `url(${message.coverUrl})` } : undefined}
          >
            <button
              className="song-card-play"
              onClick={() => setPlaying(true)}
              aria-label="Play"
              disabled={!message.embedUrl}
            >
              <span className="song-card-play-circle">
                <span className="song-card-play-triangle" />
              </span>
            </button>
            <div className="song-card-overlay">
              <span className="song-card-badge">
                {sourceIcon(message.source)} {sourceLabel(message.source)}
              </span>
              <div className="flex flex-col gap-0.5">
                <div className="text-[16px] font-bold text-white leading-tight">{message.title}</div>
                {message.artist && (
                  <div className="text-[12.5px] text-white/60">{message.artist}</div>
                )}
              </div>
            </div>
          </div>
        )}
      </div>

      <div className="flex items-center gap-2 mt-2">
        <ReactionRow
          grouped={grouped}
          isMine={isMine}
          pickerOpen={pickerOpen}
          onTogglePicker={onTogglePicker}
          onReact={onReact}
        />
        <button
          onClick={toggleLyrics}
          className="text-[11px] text-[var(--muted)] hover:text-[var(--foreground)] underline"
        >
          {showLyrics ? "Hide lyrics" : "Lyrics"}
        </button>
      </div>

      {showLyrics && (
        <div className="song-card mt-2 p-3 max-h-48 overflow-y-auto" style={{ width: 208 }}>
          {lyricsLoading && <p className="text-xs text-[var(--muted)]">Loading lyrics...</p>}
          {lyricsError && <p className="text-xs text-[var(--muted)]">{lyricsError}</p>}
          {lyrics && (
            <p className="whitespace-pre-wrap text-xs leading-relaxed text-[var(--foreground)]">{lyrics}</p>
          )}
        </div>
      )}

      {isMine && showSeenCaption && (
        <span className="text-[11px] text-[var(--muted)] mt-1.5 pr-0.5">
          {message.seen ? "Seen" : "Sent"} · {formatClockTime(message.createdAt)}
        </span>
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

function ReactionRow({
  grouped,
  isMine,
  pickerOpen,
  onTogglePicker,
  onReact,
}: {
  grouped: { emoji: string; count: number; mine: boolean }[];
  isMine: boolean;
  pickerOpen: boolean;
  onTogglePicker: () => void;
  onReact: (emoji: string) => void;
}) {
  return (
    <div className="relative">
      <div className="reaction-shelf">
        {grouped.map(({ emoji, count, mine }) => (
          <button key={emoji} onClick={() => onReact(emoji)} className="reaction-pill" data-mine={mine}>
            <span>{emoji}</span>
            <span className="text-[var(--muted)] text-[11px] font-semibold">{count}</span>
          </button>
        ))}
        <button onClick={onTogglePicker} className="reaction-add" aria-label="Add reaction">
          +
        </button>
      </div>
      {pickerOpen && (
        <div
          className={`card absolute z-10 bottom-full mb-1.5 ${isMine ? "right-0" : "left-0"} px-2 py-1.5 flex gap-1`}
        >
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
    </div>
  );
}
