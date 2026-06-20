export type MusicSource = "SPOTIFY" | "YOUTUBE" | "DEEZER";

export type ResolvedTrack = {
  source: MusicSource;
  sourceUrl: string;
  title: string;
  artist: string;
  coverUrl: string;
  embedUrl: string;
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

export async function searchYouTube(query: string): Promise<ResolvedTrack[]> {
  const apiKey = process.env.YOUTUBE_API_KEY;
  if (!apiKey) throw new Error("YouTube search is not configured (missing YOUTUBE_API_KEY)");

  const params = new URLSearchParams({
    part: "snippet",
    type: "video",
    videoCategoryId: "10", // Music
    maxResults: "8",
    q: query,
    key: apiKey,
  });
  const res = await fetch(`https://www.googleapis.com/youtube/v3/search?${params}`);
  if (!res.ok) throw new Error(`YouTube search failed: ${res.status}`);
  const data = await res.json();

  return (data.items ?? []).map((item: any) => ({
    source: "YOUTUBE" as const,
    sourceUrl: `https://www.youtube.com/watch?v=${item.id.videoId}`,
    title: item.snippet.title,
    artist: item.snippet.channelTitle,
    coverUrl: item.snippet.thumbnails?.high?.url ?? item.snippet.thumbnails?.default?.url ?? "",
    embedUrl: `https://www.youtube.com/embed/${item.id.videoId}`,
  }));
}
