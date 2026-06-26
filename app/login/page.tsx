"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    const res = await fetch("/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password }),
    });
    setLoading(false);
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      setError(data.error ?? "Something went wrong");
      return;
    }
    router.push("/");
  }

  return (
    <main className="flex-1 flex items-center justify-center p-6">
      <form onSubmit={handleSubmit} className="card glass w-full max-w-sm p-8 space-y-5">
        <div className="space-y-1">
          <h1 className="text-2xl font-bold brand-text">Bluz</h1>
          <p className="text-sm text-[var(--muted)]">Welcome back.</p>
        </div>

        <div className="space-y-3">
          <input
            className="input-field"
            type="email"
            placeholder="Email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />
          <input
            className="input-field"
            type="password"
            placeholder="Password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
          />
        </div>

        {error && <p className="text-sm text-[var(--danger)]">{error}</p>}

        <button type="submit" disabled={loading} className="btn-primary w-full">
          {loading ? "Logging in..." : "Log in"}
        </button>

        <p className="text-sm text-right">
          <Link href="/forgot-password" className="text-[var(--muted)] hover:text-[var(--foreground)] transition-colors">
            Forgot password?
          </Link>
        </p>

        <p className="text-sm text-[var(--muted)]">
          No account yet?{" "}
          <Link href="/signup" className="text-[var(--foreground)] underline">
            Sign up
          </Link>
        </p>
      </form>
    </main>
  );
}
