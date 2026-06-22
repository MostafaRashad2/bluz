export type MusicSource = "SPOTIFY" | "YOUTUBE" | "DEEZER";

export type ResolvedTrack = {
  source: MusicSource;
  sourceUrl: string;
  title: string;
  artist: string;
  coverUrl: string;
  embedUrl: string;
  durationSeconds?: number;
};

export function detectSource(url: string): MusicSource | null {
  try {
    const host = new URL(url).hostname.replace(/^www\./, "");
    if (host === "open.spotify.com") return "SPOTIFY";
    if (host === "youtube.com" || host === "youtu.be" || host === "music.youtube.com")
      return "YOUTUBE";
    if (host === "deezer.com" || host === "deezer.page.link") return "DEEZER";
    return null;
  } catch {
    return null;
  }
}

// All three of Spotify, YouTube and Deezer expose a public, keyless oEmbed
// endpoint that returns title/thumbnail/embeddable markup for a shared link.
async function fetchOEmbed(oembedUrl: string) {
  const res = await fetch(oembedUrl, { headers: { Accept: "application/json" } });
  if (!res.ok) throw new Error(`oEmbed request failed: ${res.status}`);
  return res.json();
}

export async function resolveFromUrl(url: string): Promise<ResolvedTrack> {
  const source = detectSource(url);
  if (!source) throw new Error("Unsupported or unrecognized music link");

  if (source === "SPOTIFY") {
    const data = await fetchOEmbed(
      `https://open.spotify.com/oembed?url=${encodeURIComponent(url)}`
    );
    const [title, artist] = splitTitle(data.title);
    return {
      source,
      sourceUrl: url,
      title,
      artist,
      coverUrl: data.thumbnail_url ?? "",
      embedUrl: toSpotifyEmbedUrl(url),
    };
  }

  if (source === "YOUTUBE") {
    const data = await fetchOEmbed(
      `https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(url)}`
    );
    return {
      source,
      sourceUrl: url,
      title: data.title ?? "Untitled",
      artist: data.author_name ?? "",
      coverUrl: data.thumbnail_url ?? "",
      embedUrl: toYouTubeEmbedUrl(url),
    };
  }

  const data = await fetchOEmbed(
    `https://www.deezer.com/oembed?format=json&url=${encodeURIComponent(url)}`
  );
  const [title, artist] = splitTitle(data.title);
  return {
    source: "DEEZER",
    sourceUrl: url,
    title,
    artist,
    coverUrl: data.thumbnail_url ?? "",
    embedUrl: data.html ? extractIframeSrc(data.html) ?? url : url,
  };
}

function splitTitle(raw: string | undefined): [string, string] {
  if (!raw) return ["Untitled", ""];
  const parts = raw.split(/\s+(?:by|·|-)\s+/i);
  if (parts.length >= 2) return [parts[0].trim(), parts.slice(1).join(" ").trim()];
  return [raw.trim(), ""];
}

function extractIframeSrc(html: string): string | null {
  const match = html.match(/src="([^"]+)"/);
  return match ? match[1] : null;
}

function toYouTubeEmbedUrl(url: string): string {
  const u = new URL(url);
  let videoId = u.searchParams.get("v");
  if (!videoId && u.hostname.includes("youtu.be")) {
    videoId = u.pathname.slice(1);
  }
  return videoId ? `https://www.youtube.com/embed/${videoId}` : url;
}

function toSpotifyEmbedUrl(url: string): string {
  const u = new URL(url);
  const parts = u.pathname.split("/").filter(Boolean); // [type, id]
  if (parts.length >= 2) {
    return `https://open.spotify.com/embed/${parts[0]}/${parts[1]}`;
  }
  return url;
}

const YOUTUBE_MUSIC_CATEGORY_ID = "10";

// search.list's videoCategoryId param is a known no-op (long-standing API
// quirk) — it doesn't actually filter results. videos.list does return an
// accurate category, so we search broadly, then re-check each candidate
// against videos.list in a single cheap batched call (1 quota unit total,
// vs. 100 for the search itself) and drop anything that isn't really music.
export async function searchYouTube(query: string): Promise<ResolvedTrack[]> {
  const apiKey = process.env.YOUTUBE_API_KEY;
  if (!apiKey) throw new Error("YouTube search is not configured (missing YOUTUBE_API_KEY)");

  const searchParams = new URLSearchParams({
    part: "snippet",
    type: "video",
    videoCategoryId: YOUTUBE_MUSIC_CATEGORY_ID,
    maxResults: "12",
    q: query,
    key: apiKey,
  });
  const searchRes = await fetch(`https://www.googleapis.com/youtube/v3/search?${searchParams}`);
  if (!searchRes.ok) throw new Error(`YouTube search failed: ${searchRes.status}`);
  const searchData = await searchRes.json();

  const videoIds: string[] = (searchData.items ?? [])
    .map((item: any) => item.id?.videoId)
    .filter(Boolean);
  if (videoIds.length === 0) return [];

  const detailsParams = new URLSearchParams({
    part: "snippet,contentDetails",
    id: videoIds.join(","),
    key: apiKey,
  });
  const detailsRes = await fetch(`https://www.googleapis.com/youtube/v3/videos?${detailsParams}`);
  if (!detailsRes.ok) throw new Error(`YouTube video lookup failed: ${detailsRes.status}`);
  const detailsData = await detailsRes.json();

  return (detailsData.items ?? [])
    .filter(
      (item: any) =>
        item.snippet?.categoryId === YOUTUBE_MUSIC_CATEGORY_ID &&
        item.snippet?.liveBroadcastContent !== "live"
    )
    .slice(0, 8)
    .map((item: any) => ({
      source: "YOUTUBE" as const,
      sourceUrl: `https://www.youtube.com/watch?v=${item.id}`,
      title: item.snippet.title,
      artist: item.snippet.channelTitle,
      coverUrl: item.snippet.thumbnails?.high?.url ?? item.snippet.thumbnails?.default?.url ?? "",
      embedUrl: `https://www.youtube.com/embed/${item.id}`,
      durationSeconds: parseIso8601Duration(item.contentDetails?.duration),
    }));
}

function parseIso8601Duration(duration: string | undefined): number | undefined {
  if (!duration) return undefined;
  const match = duration.match(/^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/);
  if (!match) return undefined;
  const [, h, m, s] = match;
  return (Number(h) || 0) * 3600 + (Number(m) || 0) * 60 + (Number(s) || 0);
}
