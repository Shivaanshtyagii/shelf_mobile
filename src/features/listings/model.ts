// Mirrors frontend/src/features/listings/model.ts and ListingPageResponse in the backend.
export type Scope = "EXPLORE" | "CAMPUS_MATERIALS" | "CAMPUS_MARKETPLACE";

export const materialTypes = {
  NOTES: "Study notes", PYQ: "Previous year questions (PYQs)", LAB_MANUAL: "Lab manuals",
  CHEATSHEET: "Cheatsheets", HANDWRITTEN: "Handwritten notes", MID_SEM: "Mid-sem papers", END_SEM: "End-sem papers", OTHER: "Other",
} as const;

export const itemConditions = {
  NEW: "Brand new / sealed", LIKE_NEW: "Like new", GOOD: "Gently used", FAIR: "Well used",
  NEEDS_REPAIR: "Needs minor repair", FOR_PARTS: "For parts / scrap",
} as const;

export const saleTypes = { FIXED_PRICE: "Fixed price", NEGOTIABLE: "Negotiable", GIVEAWAY: "Free / giveaway" } as const;

export const scopeLabels: Record<Scope, string> = {
  EXPLORE: "Explore", CAMPUS_MATERIALS: "Campus materials", CAMPUS_MARKETPLACE: "Campus marketplace",
};

export type Metrics = { likes: number; liked: boolean; downloads: number; rating: number | null; reviews: number; pages: number | null };

export type Card = {
  id: string; scope: Scope; title: string; description: string; subject: string; priceMinor: number;
  publishedAt: string | null;
  ownerId?: string;
  examName?: string | null;
  topics?: string[] | null;
  branch?: string | null;
  semester?: number | null;
  materialType?: keyof typeof materialTypes | null;
  customMaterialType?: string | null;
  metrics?: Metrics | null;
  itemCondition?: keyof typeof itemConditions | null;
  saleType?: keyof typeof saleTypes | null;
  marketplaceItemCode?: string | null;
  brandModel?: string | null;
  pickupLocation?: string | null;
  pickupPlaceId?: string | null;
  extraPhotoCount?: number;
};

export type ListingStatus = "DRAFT" | "PENDING" | "APPROVED" | "REJECTED" | "ARCHIVED";
export type Listing = Card & {
  ownerId: string; revision: number;
  assetId?: string | null; status?: ListingStatus; scanInProgress?: boolean;
};

export type MaterialCollege = { id: string; name: string; aliases?: string | null };
export type ListingPage = {
  items: Card[]; page: number; hasNext: boolean; totalPages: number;
  filters?: { branches: string[]; semesters: number[]; colleges: MaterialCollege[]; selectedCollegeId: string | null } | null;
  exploreFilters?: { exams: string[]; subjects: string[]; topics: string[] } | null;
};
