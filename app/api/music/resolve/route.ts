import { NextRequest } from "next/server";
import { z } from "zod";
import { getSessionUserId } from "@/lib/session";
import { resolveFromUrl, searchYouTube } from "@/lib/music";

const schema = z.union([
  z.object({ url: z.string().url() }),
  z.object({ query: z.string().min(1) }),
]);

export async function POST(request: NextRequest) {
  const userId = await getSessionUserId();
  if (!userId) return Response.json({ error: "Unauthorized" }, { status: 401 });

  const body = await request.json();
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return Response.json({ error: "Provide a music link or a search query" }, { status: 400 });
  }

  try {
    if ("url" in parsed.data) {
      const track = await resolveFromUrl(parsed.data.url);
      return Response.json({ results: [track] });
    }
    const results = await searchYouTube(parsed.data.query);
    return Response.json({ results });
  } catch (err) {
    return Response.json(
      { error: err instanceof Error ? err.message : "Failed to resolve track" },
      { status: 422 }
    );
  }
}
