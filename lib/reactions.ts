// Restricted reaction set: only these emoji are accepted, anywhere a
// reaction is submitted. Keeps the "music-only words, emoji-only reactions"
// rule enforceable server-side, not just in the UI.
export const ALLOWED_REACTIONS = ["❤️", "🔥", "😍", "😂", "😢", "😮", "👍", "🎵"] as const;

export type AllowedReaction = (typeof ALLOWED_REACTIONS)[number];

export function isAllowedReaction(value: string): value is AllowedReaction {
  return (ALLOWED_REACTIONS as readonly string[]).includes(value);
}
