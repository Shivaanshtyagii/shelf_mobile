import type { ClientSignal } from "@/lib/moderation";
import type { itemConditions, Listing, materialTypes, saleTypes, Scope } from "./model";

/** Everything the listing form holds. Text stays as typed until it is sent. */
export type Draft = {
  scope: Scope;
  title: string;
  description: string;
  materialType: keyof typeof materialTypes | "";
  customMaterialType: string;
  examName: string;
  subject: string;
  topics: string[];
  branch: string;
  semester: string;
  selling: boolean;
  price: string;
  saleType: keyof typeof saleTypes;
  itemCondition: keyof typeof itemConditions | "";
  marketplaceItemCode: string;
  brandModel: string;
  pickupLocation: string;
  /** Google's id for the chosen place. Typing over the address clears it. */
  pickupPlaceId: string | null;
};

export const maxTopics = 10;
export const isSemesterPaper = (type: string) => type === "MID_SEM" || type === "END_SEM";

export function draftFrom(listing?: Listing): Draft {
  const price = listing?.priceMinor ? String(listing.priceMinor / 100) : "";
  return {
    scope: listing?.scope ?? "EXPLORE", title: listing?.title ?? "", description: listing?.description ?? "",
    materialType: listing?.materialType ?? "", customMaterialType: listing?.customMaterialType ?? "",
    examName: listing?.examName ?? "", subject: listing?.scope === "CAMPUS_MARKETPLACE" ? "" : listing?.subject ?? "", topics: listing?.topics ?? [],
    branch: listing?.branch ?? "", semester: listing?.semester ? String(listing.semester) : "",
    selling: price !== "", price, saleType: listing?.saleType ?? (price ? "FIXED_PRICE" : "GIVEAWAY"),
    itemCondition: listing?.itemCondition ?? "", marketplaceItemCode: listing?.marketplaceItemCode ?? "",
    brandModel: listing?.brandModel ?? "", pickupLocation: listing?.pickupLocation ?? "", pickupPlaceId: listing?.pickupPlaceId ?? null,
  };
}

const wholeNumber = (text: string) => /^\d+$/.test(text.trim()) ? Number(text) : NaN;

/** Items on the marketplace say so with their sale type, notes with a switch. */
export function isPaid(draft: Draft) {
  return draft.scope === "CAMPUS_MARKETPLACE" ? draft.saleType !== "GIVEAWAY" : draft.selling;
}

/** In paise. Reads the digits directly, because 1.15 * 100 is not 115 in floating point. */
export function priceMinor(draft: Draft) {
  if (!isPaid(draft)) return 0;
  const parts = draft.price.replace(/[,\s₹]/g, "").match(/^(\d{1,6})(?:\.(\d{1,2}))?$/);
  return parts ? Number(parts[1]) * 100 + Number((parts[2] ?? "").padEnd(2, "0")) : NaN;
}

/** The first thing to fix, in the order the form shows it. Mirrors ListingService. */
export function draftProblem(draft: Draft, { publish, attached }: { publish: boolean; attached: boolean }): string | undefined {
  const physical = draft.scope === "CAMPUS_MARKETPLACE";
  const campus = draft.scope === "CAMPUS_MATERIALS";
  const minor = priceMinor(draft);
  if (!draft.title.trim()) return "Add a title.";
  if (!physical) {
    if (!draft.materialType || (!campus && isSemesterPaper(draft.materialType))) return "Choose a material type.";
    if (draft.materialType === "OTHER" && !draft.customMaterialType.trim()) return "Say what kind of material this is.";
    if (!campus && !draft.examName) return "Choose an exam.";
    if (!draft.subject.trim()) return "Add a subject.";
    if (!campus && !draft.topics.length) return "Add at least one topic.";
    if (campus && !draft.branch.trim()) return "Add the branch.";
    const semester = wholeNumber(draft.semester);
    if (campus && !(semester >= 1 && semester <= 99)) return "Add the semester as a number.";
  }
  if (!(minor >= 0 && minor <= 10_000_000)) return "Enter a price from ₹0.01 to ₹1,00,000.";
  if (isPaid(draft) && minor === 0) return "Enter a price from ₹0.01 to ₹1,00,000.";
  if (physical && publish && !draft.pickupLocation.trim()) return "Add a pickup location.";
  if (!draft.description.trim()) return "Add a description.";
  if (!attached && (publish || campus)) return physical ? "Add at least one photo." : "Attach the notes as a PDF.";
}

/** The body for POST /listings and PUT /listings/{id}. */
export function draftRequest(draft: Draft, { original, assetId, extraPhotoIds, signals, publish }: {
  original?: Listing; assetId: string | null; extraPhotoIds?: string[]; signals?: ClientSignal[]; publish: boolean;
}) {
  const physical = draft.scope === "CAMPUS_MARKETPLACE";
  const campus = draft.scope === "CAMPUS_MATERIALS";
  const explore = draft.scope === "EXPLORE";
  const location = draft.pickupLocation.trim();
  return {
    scope: draft.scope, title: draft.title.trim(), description: draft.description.trim(),
    subject: physical ? undefined : draft.subject.trim(), priceMinor: priceMinor(draft),
    examName: explore ? draft.examName : null, topics: explore ? draft.topics : null,
    branch: campus ? draft.branch.trim() : undefined, semester: campus ? Number(draft.semester) : null,
    materialType: physical ? null : draft.materialType,
    customMaterialType: !physical && draft.materialType === "OTHER" ? draft.customMaterialType.trim() : null,
    itemCondition: physical ? draft.itemCondition || null : null,
    marketplaceItemCode: physical ? draft.marketplaceItemCode || null : null,
    brandModel: physical ? draft.brandModel.trim() || null : null,
    saleType: physical ? draft.saleType : null,
    pickupLocation: physical ? location || null : null,
    pickupPlaceId: physical && location ? draft.pickupPlaceId : null,
    assetId, extraPhotoIds, clientModerationSignals: signals ?? [],
    revision: original?.revision ?? 0, publish,
  };
}

/** Adds a topic once, whatever its capitals, using the catalogue's spelling when it has one. */
export function addTopic(topics: string[], text: string, known: string[]) {
  const wanted = text.trim().slice(0, 100);
  if (!wanted || topics.length >= maxTopics || topics.some(topic => topic.toLowerCase() === wanted.toLowerCase())) return topics;
  return [...topics, known.find(topic => topic.toLowerCase() === wanted.toLowerCase()) ?? wanted];
}
