// Shared by the UI and the same-origin chat relay. A cast carries only a
// target. The sender's wizard determines the visual on every client.
export const attacks = [
  "Void Comet",
  "Lightning Bolt",
  "Tidal Surge",
  "Ice Lance",
  "Crystal Shard",
  "Fireball",
];
export const elements = ["Void", "Storm", "Tide", "Frost", "Crystal", "Fire"];
export const hues = [
  "#b89cff",
  "#ffd376",
  "#71f3e7",
  "#b3ddff",
  "#ffc14a",
  "#ff7950",
];
export const reactions = ["🔥", "✨", "❤️", "😂", "👏", "😮"];
export const phrases = ["Good luck!", "Nice duel!", "You dare challenge me?"];
export const cooldown = 8000;
export const textLimit = 140;
export type Action =
  | { kind: "text" | "emoji"; text: string }
  | { kind: "cast"; to: number };
export type Event = Action & { id: number; from: number; at: number };
export type Feed = { events: Event[]; now: number; nextCast: number };
export function readAction(input: unknown, from: number): Action | null {
  if (!input || typeof input !== "object") return null;
  const { kind, text, to } = input as Record<string, unknown>;
  if (
    kind === "cast" &&
    typeof to === "number" &&
    Number.isInteger(to) &&
    to >= 0 &&
    to < 6 &&
    to !== from
  )
    return { kind, to };
  if (typeof text !== "string" || text.length > textLimit) return null;
  if (kind === "emoji" && reactions.includes(text)) return { kind, text };
  const clean = text
    .replace(
      /[\u0000-\u001f\u007f-\u009f\u200b\u202a-\u202e\u2066-\u2069]/g,
      " ",
    )
    .trim();
  if (kind === "text" && clean) return { kind, text: clean };
  return null;
}
export function invitation(room: string, player: string, nonce: string) {
  return [
    "Wizard Island · Join match chat",
    "This message authorizes chat only.",
    "Match " + room,
    "Player " + player,
    "One-time code " + nonce,
  ].join("\n");
}
