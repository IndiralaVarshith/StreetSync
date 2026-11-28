import type { Category, DerivedState } from "./categories";

export interface Report {
  id: string;
  category: Category;
  subtype: string;
  title: string;
  description: string;
  lat: number;
  lng: number;
  address: string;
  locality: string;
  severity: number;
  status: "open" | "in_progress" | "resolved";
  hidden: boolean;
  state: DerivedState;
  photoId: string | null;
  afterPhotoId: string | null;
  /** Set when the problem comes from a public source (news / official list), not a resident. */
  sourceName: string;
  sourceUrl: string;
  feeder: string | null;
  userId: string;
  upvotes: number;
  confirms: number;
  denies: number;
  flags: number;
  restoredVotes: number;
  createdAt: number;
  lastActivityAt: number;
  resolvedAt: number | null;
  distance?: number;
  reporterName?: string;
}

export interface Helper {
  id: string;
  name: string;
  skills: string[];
  area: string;
  lat: number | null;
  lng: number | null;
  phone: string | null;
  whatsapp: boolean;
  languages: string;
  experienceYears: number;
  about: string;
  availability: "available" | "busy" | "unavailable";
  endorsements: number;
  addedBy: string;
  hidden: boolean;
  createdAt: number;
  updatedAt: number;
}
