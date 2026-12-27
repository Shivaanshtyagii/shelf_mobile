import type { ListingPage, MaterialCollege } from "@/features/listings/model";

/** `college` is an id, "all", or empty for the member's own college. */
export type CampusQuery = {
  scope: "CAMPUS_MATERIALS" | "CAMPUS_MARKETPLACE";
  q: string; sort: "NEWEST" | "RELEVANCE" | "PRICE_LOW" | "PRICE_HIGH";
  college: string; branch: string; semester: string; materialType: string;
  category: string; subcategory: string; item: string; condition: string; saleType: string;
};

const noFilters = { college: "", branch: "", semester: "", materialType: "", category: "", subcategory: "", item: "", condition: "", saleType: "" };
export const emptyCampus = (scope: CampusQuery["scope"]): CampusQuery => ({ scope, q: "", sort: "NEWEST", ...noFilters });

const materialKeys = ["branch", "semester", "materialType"] as const;
const itemKeys = ["category", "subcategory", "item", "condition", "saleType"] as const;

export function campusParams(query: CampusQuery, page: number) {
  const parameters = new URLSearchParams({ scope: query.scope, sort: query.sort, page: String(page), size: "20" });
  if (query.q) parameters.set("q", query.q);
  const materials = query.scope === "CAMPUS_MATERIALS";
  if (materials && query.college === "all") parameters.set("allColleges", "true");
  else if (materials && query.college) parameters.set("collegeId", query.college);
  for (const key of materials ? materialKeys : itemKeys) if (query[key]) parameters.set(key, query[key]);
  return parameters.toString();
}

export function samePlace(a: CampusQuery, b: CampusQuery) {
  return a.scope === b.scope && a.college === b.college;
}

/**
 * The college whose materials are on show. `filters` came with the rows, and `colleges` is the last list the server sent,
 * which names a college before its rows arrive. The member's own college is known only from the answer.
 */
export function campusLabel({ scope, college }: CampusQuery, filters: ListingPage["filters"], colleges: MaterialCollege[]) {
  if (scope !== "CAMPUS_MATERIALS") return undefined;
  if (college === "all") return "All colleges";
  const id = college || filters?.selectedCollegeId;
  if (id) return (filters?.colleges ?? colleges).find(row => row.id === id)?.name;
  return filters ? "All colleges" : undefined;
}

export function campusFilterCount(query: CampusQuery) {
  return (query.scope === "CAMPUS_MATERIALS" ? ["college", ...materialKeys] as const : itemKeys).filter(key => query[key]).length;
}

/** What someone picked depends on what sits above it, so changing a parent clears its children. */
export function withCampusFilter(query: CampusQuery, key: keyof typeof noFilters, value: string): CampusQuery {
  const cleared = key === "college" ? { branch: "", semester: "", materialType: "" } : key === "category" ? { subcategory: "", item: "" } : key === "subcategory" ? { item: "" } : {};
  return { ...query, ...cleared, [key]: value };
}
