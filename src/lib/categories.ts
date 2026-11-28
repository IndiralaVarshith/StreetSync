// Shared between server and client.

export type Category = "flood" | "streetlight" | "power" | "garbage" | "animal";

export interface CategoryInfo {
  key: Category;
  label: string;
  short: string;
  emoji: string;
  color: string;
  subtypes: { key: string; label: string }[];
  /** Hours without any confirmation before a report is treated as stale (null = never). */
  staleAfterHours: number | null;
  /** Whether resolving requires an "after" photo as proof. */
  resolveNeedsPhoto: boolean;
  /** Target time for the responsible department to fix it (service level). */
  slaHours: number;
}

export const CATEGORIES: CategoryInfo[] = [
  {
    key: "flood",
    label: "Waterlogging & road hazard",
    short: "Road hazard",
    emoji: "🌊",
    color: "#0ea5e9",
    subtypes: [
      { key: "waterlogging", label: "Waterlogged road" },
      { key: "open_manhole", label: "Open manhole / drain" },
      { key: "pothole", label: "Dangerous pothole" },
      { key: "fallen_tree", label: "Fallen tree / branch" },
      { key: "road_cave_in", label: "Road cave-in" },
    ],
    staleAfterHours: 12,
    resolveNeedsPhoto: false,
    slaHours: 24,
  },
  {
    key: "streetlight",
    label: "Streetlight & dark spot",
    short: "Dark spot",
    emoji: "💡",
    color: "#f59e0b",
    subtypes: [
      { key: "light_broken", label: "Streetlight not working" },
      { key: "light_flicker", label: "Flickering light" },
      { key: "dark_stretch", label: "Unlit stretch / dark spot" },
      { key: "light_daytime", label: "Light on during daytime" },
    ],
    staleAfterHours: null,
    resolveNeedsPhoto: false,
    slaHours: 72,
  },
  {
    key: "power",
    label: "Power cut",
    short: "Power cut",
    emoji: "⚡",
    color: "#ef4444",
    subtypes: [
      { key: "outage", label: "No power" },
      { key: "low_voltage", label: "Low voltage / fluctuation" },
      { key: "transformer", label: "Transformer issue / sparking" },
      { key: "wire_down", label: "Fallen live wire" },
    ],
    staleAfterHours: 12,
    resolveNeedsPhoto: false,
    slaHours: 6,
  },
  {
    key: "garbage",
    label: "Garbage & debris (malba)",
    short: "Garbage",
    emoji: "🗑️",
    color: "#65a30d",
    subtypes: [
      { key: "overflowing_bin", label: "Overflowing bin" },
      { key: "illegal_dumping", label: "Illegal dumping spot" },
      { key: "construction_debris", label: "Construction debris (malba)" },
      { key: "burning", label: "Garbage burning" },
      { key: "dead_animal", label: "Dead animal carcass" },
    ],
    staleAfterHours: null,
    resolveNeedsPhoto: true,
    slaHours: 48,
  },
  {
    key: "animal",
    label: "Stray animal response",
    short: "Animal",
    emoji: "🐕",
    color: "#a855f7",
    subtypes: [
      { key: "injured", label: "Injured / sick animal" },
      { key: "aggressive_pack", label: "Aggressive pack" },
      { key: "bite_incident", label: "Bite incident" },
      { key: "needs_sterilization", label: "Needs sterilization (ABC)" },
      { key: "trapped", label: "Trapped animal" },
    ],
    staleAfterHours: 48,
    resolveNeedsPhoto: false,
    slaHours: 12,
  },
];

export const CATEGORY_MAP = Object.fromEntries(CATEGORIES.map((c) => [c.key, c])) as Record<Category, CategoryInfo>;

export function subtypeLabel(category: Category, subtype: string) {
  return CATEGORY_MAP[category]?.subtypes.find((s) => s.key === subtype)?.label ?? subtype;
}

export const HELPER_SKILLS: { key: string; label: string; group: "home" | "repair" | "responder" }[] = [
  { key: "maid", label: "Maid / house help", group: "home" },
  { key: "cook", label: "Cook", group: "home" },
  { key: "nanny", label: "Nanny / babysitter", group: "home" },
  { key: "elder_care", label: "Elder care", group: "home" },
  { key: "driver", label: "Driver", group: "home" },
  { key: "plumber", label: "Plumber", group: "repair" },
  { key: "electrician", label: "Electrician", group: "repair" },
  { key: "carpenter", label: "Carpenter", group: "repair" },
  { key: "ac_repair", label: "AC / appliance repair", group: "repair" },
  { key: "painter", label: "Painter", group: "repair" },
  { key: "animal_rescue", label: "Animal rescue volunteer", group: "responder" },
  { key: "vet", label: "Veterinarian", group: "responder" },
  { key: "ngo", label: "Animal NGO / ambulance", group: "responder" },
];

export const SKILL_LABEL = Object.fromEntries(HELPER_SKILLS.map((s) => [s.key, s.label])) as Record<string, string>;

export const RESPONDER_SKILLS = HELPER_SKILLS.filter((s) => s.group === "responder").map((s) => s.key);

export type DerivedState = "active" | "stale" | "disputed" | "in_progress" | "resolved";

/** Works out how a report should be shown, based on age and neighbour confirmations. */
export function deriveState(r: {
  category: Category;
  status: string;
  confirms: number;
  denies: number;
  lastActivityAt: number;
  sourceUrl?: string;
}, now = Date.now()): DerivedState {
  if (r.status === "resolved") return "resolved";
  if (r.denies >= 2 && r.denies > r.confirms + 1) return "disputed";
  const ttl = CATEGORY_MAP[r.category]?.staleAfterHours;
  // Problems from a public source stay on the map until neighbours say they're gone or they're fixed.
  if (ttl && !r.sourceUrl && now - r.lastActivityAt > ttl * 3600_000) return "stale";
  if (r.status === "in_progress") return "in_progress";
  return "active";
}

export const STATE_LABEL: Record<DerivedState, string> = {
  active: "Active",
  stale: "Unconfirmed lately",
  disputed: "Disputed",
  in_progress: "Being fixed",
  resolved: "Resolved",
};
