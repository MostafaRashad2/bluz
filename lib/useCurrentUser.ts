"use client";

import { useEffect, useState } from "react";

export type Me = {
  id: string;
  email: string;
  displayName: string;
  bio: string;
  avatarUrl: string;
};

export function useCurrentUser() {
  const [me, setMe] = useState<Me | null | undefined>(undefined); // undefined = loading

  useEffect(() => {
    fetch("/api/me")
      .then((res) => (res.ok ? res.json() : null))
      .then(setMe)
      .catch(() => setMe(null));
  }, []);

  return me;
}
