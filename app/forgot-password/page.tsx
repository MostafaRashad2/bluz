"use client";

import { useState } from "react";
import Link from "next/link";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [status, setStatus] = useState<"idle" | "loading" | "sent">("idle");
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setStatus("loading");
    setError(null);
    try {
      await fetch("/api/auth/forgot-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
      setStatus("sent"); // always show sent — don't reveal whether email exists
    } catch {
      setError("Something went wrong. Try again.");
      setStatus("idle");
    }
  }

  return (
    <main className="flex-1 flex items-center justify-center p-6">
      <div className="card glass w-full max-w-sm p-8 space-y-5">
        <div className="space-y-1">
          <Link href="/" className="inline-block text-2xl font-bold brand-text">Bluz</Link>
          <p className="text-sm text-[var(--muted)]">Reset your password.</p>
        </div>

        {status === "sent" ? (
          <div className="space-y-4">
            <p className="text-sm text-[var(--foreground)]">
              If that email has an account, a reset link is on its way. Check
              your inbox (and spam).
            </p>
            <Link href="/login" className="btn-primary w-full block text-center">
              Back to login
            </Link>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <input
              className="input-field"
              type="email"
              placeholder="Email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              autoComplete="email"
            />

            {error && <p className="text-sm text-[var(--danger)]">{error}</p>}

            <button
              type="submit"
              disabled={status === "loading"}
              className="btn-primary w-full"
            >
              {status === "loading" ? "Sending…" : "Send reset link"}
            </button>

            <p className="text-sm text-[var(--muted)]">
              <Link href="/login" className="text-[var(--foreground)] underline">
                Back to login
              </Link>
            </p>
          </form>
        )}
      </div>
    </main>
  );
}
