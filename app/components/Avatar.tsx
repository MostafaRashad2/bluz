"use client";

import { useState } from "react";

// Centralizes the "image-or-gradient-initial" fallback so a broken/blank
// avatar URL (404, corrupt file, a stray 1x1 test image, etc.) never
// silently renders as empty space — it always degrades to the initial.
export default function Avatar({
  src,
  name,
  size = 40,
  className = "",
}: {
  src?: string;
  name: string;
  size?: number;
  className?: string;
}) {
  const [failed, setFailed] = useState(false);
  const showImage = !!src && !failed;

  if (showImage) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={src}
        alt=""
        onError={() => setFailed(true)}
        style={{ width: size, height: size }}
        className={`rounded-full object-cover shrink-0 ${className}`}
      />
    );
  }

  return (
    <div
      style={{ width: size, height: size }}
      className={`rounded-full bg-gradient-to-br from-[var(--accent)] to-[var(--accent-2)] flex items-center justify-center font-bold text-white shrink-0 ${className}`}
    >
      <span style={{ fontSize: size * 0.4 }}>{name[0]?.toUpperCase() ?? "?"}</span>
    </div>
  );
}
