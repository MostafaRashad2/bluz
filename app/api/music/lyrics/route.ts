import { NextRequest } from "next/server";
import { getSessionUserId } from "@/lib/session";

export async function GET(request: NextRequest) {
  const userId = await getSessionUserId();
  if (!userId) return Response.json({ error: "Unauthorized" }, { status: 401 });

  const title = request.nextUrl.searchParams.get("title")?.trim();
  const artist = request.nextUrl.searchParams.get("artist")?.trim();
  if (!title) return Response.json({ error: "Missing title" }, { status: 400 });

  const url = `https://api.lyrics.ovh/v1/${encodeURIComponent(artist || "")}/${encodeURIComponent(title)}`;

  // lyrics.ovh is a free, unofficial service that intermittently 502s under
  // load — a couple of quick retries smooths over most of that flakiness.
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const res = await fetch(url);
      if (res.status === 404) {
        return Response.json({ error: "No lyrics found for this track" }, { status: 404 });
      }
      if (!res.ok) continue;
      const data = await res.json();
      if (!data.lyrics) {
        return Response.json({ error: "No lyrics found for this track" }, { status: 404 });
      }
      return Response.json({ lyrics: data.lyrics as string });
    } catch {
      // retry
    }
  }

  return Response.json({ error: "Lyrics lookup failed, try again" }, { status: 502 });
}
