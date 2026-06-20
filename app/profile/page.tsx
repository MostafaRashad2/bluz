"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useCurrentUser } from "@/lib/useCurrentUser";

export default function ProfilePage() {
  const router = useRouter();
  const me = useCurrentUser();
  const [bio, setBio] = useState("");
  const [avatarUrl, setAvatarUrl] = useState("");
  const [saved, setSaved] = useState(false);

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
          {avatarUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={avatarUrl}
              alt=""
              className="w-16 h-16 rounded-full object-cover border border-[var(--border)]"
            />
          ) : (
            <div className="w-16 h-16 rounded-full bg-gradient-to-br from-[var(--accent)] to-[var(--accent-2)] flex items-center justify-center text-lg font-bold">
              {me.displayName[0]?.toUpperCase()}
            </div>
          )}
          <div>
            <p className="font-medium">{me.displayName}</p>
            <p className="text-sm text-[var(--muted)]">{me.email}</p>
          </div>
        </div>

        <div className="space-y-3">
          <input
            className="input-field"
            placeholder="Avatar image URL"
            value={avatarUrl}
            onChange={(e) => setAvatarUrl(e.target.value)}
          />
          <textarea
            className="input-field"
            placeholder="Bio — what's your taste in music?"
            value={bio}
            maxLength={280}
            rows={4}
            onChange={(e) => setBio(e.target.value)}
          />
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
