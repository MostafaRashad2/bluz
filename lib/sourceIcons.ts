export type MessageSource = "SPOTIFY" | "YOUTUBE" | "DEEZER" | "LYRICS";

// Single source of truth for the little icon shown next to a track —
// used on the conversation list, in chat bubbles, and the candidate picker.
export const SOURCE_ICON: Record<MessageSource, string> = {
  SPOTIFY: "🟢",
  YOUTUBE: "▶️",
  DEEZER: "🎧",
  LYRICS: "✒️",
};

export const SOURCE_LABEL: Record<MessageSource, string> = {
  SPOTIFY: "Spotify",
  YOUTUBE: "YouTube",
  DEEZER: "Deezer",
  LYRICS: "Lyrics",
};

export function sourceIcon(source: string): string {
  return SOURCE_ICON[source as MessageSource] ?? "🎵";
}

export function sourceLabel(source: string): string {
  return SOURCE_LABEL[source as MessageSource] ?? source;
}

// YouTube embeds are real video, so they need a 16:9 box that scales with
// bubble width. Spotify/Deezer widgets are fixed-height audio players
// regardless of width, so they keep an explicit short height.
export function isVideoEmbed(source: string): boolean {
  return source === "YOUTUBE";
}
