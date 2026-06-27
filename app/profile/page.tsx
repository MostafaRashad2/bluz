"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useCurrentUser } from "@/lib/useCurrentUser";

export default function ProfilePage() {
  const router = useRouter();
  const me = useCurrentUser();
  const [bio, setBio] = useState("");
  const [avatarUrl, setAvatarUrl] = useState("");
  const [saved, setSaved] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [avatarFailed, setAvatarFailed] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  async function handleAvatarUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setUploadError("Only image files are allowed.");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setUploadError("File must be under 5 MB.");
      return;
    }
    setUploadError(null);
    setUploading(true);
    try {
      const form = new FormData();
      form.append("avatar", file);
      const res = await fetch("/api/user/avatar", { method: "POST", body: form });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Upload failed.");
      setAvatarFailed(false);
      setAvatarUrl(data.avatarUrl);
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : "Upload failed.");
    } finally {
      setUploading(false);
    }
  }

  useEffect(() => {
    if (me) {
      setBio(me.bio);
      setAvatarUrl(me.avatarUrl);
    }
    if (me === null) router.push("/login");
  }, [me, router]);

  if (!me) return null;

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaved(false);
    const res = await fetch("/api/me", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ bio, avatarUrl }),
    });
    if (res.ok) setSaved(true);
  }

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/login");
  }

  return (
    <main className="flex-1 flex items-center justify-center p-6">
      <form onSubmit={handleSave} className="card glass w-full max-w-sm p-8 space-y-5">
        <h1 className="text-xl font-bold">Your profile</h1>

        <div className="flex items-center gap-4">
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={uploading}
            className="relative w-16 h-16 rounded-full overflow-hidden shrink-0 focus:outline-none focus:ring-2 focus:ring-[var(--accent)] focus:ring-offset-2 focus:ring-offset-[var(--surface)]"
            title="Upload photo"
          >
            {avatarUrl && !avatarFailed ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={avatarUrl}
                alt=""
                onError={() => setAvatarFailed(true)}
                className="w-full h-full object-cover"
              />
            ) : (
              <div className="w-full h-full bg-gradient-to-br from-[var(--accent)] to-[var(--accent-2)] flex items-center justify-center text-lg font-bold">
                {me.displayName[0]?.toUpperCase()}
              </div>
            )}
            <div className="absolute inset-0 bg-black/50 flex items-center justify-center opacity-0 hover:opacity-100 transition-opacity text-xs text-white font-medium">
              {uploading ? "…" : "Edit"}
            </div>
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={handleAvatarUpload}
            disabled={uploading}
          />
          <div>
            <p className="font-medium">{me.displayName}</p>
            <div className="flex items-center gap-1.5">
              <p className="text-sm text-[var(--muted)]">{me.email}</p>
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="var(--muted)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <rect x="5" y="11" width="14" height="10" rx="2" />
                <path d="M8 11V7a4 4 0 0 1 8 0v4" />
              </svg>
            </div>
            {uploadError && <p className="text-xs text-[var(--danger)] mt-0.5">{uploadError}</p>}
          </div>
        </div>

        <div className="space-y-1.5">
          <textarea
            className="input-field"
            placeholder="Bio — what's your taste in music?"
            value={bio}
            maxLength={280}
            rows={4}
            onChange={(e) => setBio(e.target.value)}
          />
          <p className="text-right text-[11px] text-[var(--muted)]">{bio.length} / 280</p>
        </div>

        {saved && <p className="text-sm text-[var(--success)]">Saved.</p>}

        <div className="flex gap-2">
          <button type="submit" className="btn-primary flex-1">
            Save
          </button>
          <button type="button" onClick={() => router.push("/")} className="btn-ghost flex-1">
            Go to messages
          </button>
        </div>

        <button
          type="button"
          onClick={handleLogout}
          className="w-full text-sm text-[var(--danger)] hover:underline"
        >
          Log out
        </button>
      </form>
    </main>
  );
}
