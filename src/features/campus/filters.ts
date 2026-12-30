import { sorts } from "@/features/discovery/query";
import type { CatalogItem } from "@/features/listings/data";
import { itemConditions, materialTypes, saleTypes, type ListingPage, type MaterialCollege } from "@/features/listings/model";
import type { FilterGroup } from "@/ui/filters";
import { withCampusFilter, type CampusQuery } from "./query";

export function campusGroups(draft: CampusQuery, applied: CampusQuery, { filters, colleges, catalog }: {
  filters: ListingPage["filters"]; colleges: MaterialCollege[]; catalog: CatalogItem[];
}): FilterGroup<CampusQuery>[] {
  const group = (pill: string, key: Parameters<typeof withCampusFilter>[1], options: string[], more: { title?: string; labels?: Partial<Record<string, string>> } = {}): FilterGroup<CampusQuery> =>
    ({ pill, title: pill, options, value: draft[key], pick: value => withCampusFilter(draft, key, value), ...more });
  const sort: FilterGroup<CampusQuery> = { pill: "Sort by", title: "Sort by", options: Object.keys(sorts), labels: sorts, value: draft.sort, initial: "NEWEST", pick: value => ({ ...draft, sort: value as CampusQuery["sort"] }) };
  if (draft.scope === "CAMPUS_MARKETPLACE") {
    const inCategory = catalog.filter(row => row.category === draft.category);
    const items = inCategory.filter(row => row.subcategory === draft.subcategory);
    return [
      sort,
      group("Category", "category", [...new Set(catalog.map(row => row.category))]),
      group("Category", "subcategory", [...new Set(inCategory.map(row => row.subcategory))], { title: "Type" }),
      group("Category", "item", items.map(row => row.code), { title: "Item", labels: Object.fromEntries(items.map(row => [row.code, row.item])) }),
      group("Condition", "condition", Object.keys(itemConditions), { labels: itemConditions }),
      group("Price", "saleType", Object.keys(saleTypes), { labels: saleTypes }),
    ];
  }
  // Branches and semesters belong to the college that is loaded, not to one just picked here.
  const loaded = draft.college === applied.college ? filters : undefined;
  const semesters = (loaded?.semesters ?? []).map(String);
  return [
    sort,
    group("College", "college", ["all", ...colleges.map(row => row.id)], { labels: { all: "All colleges", ...Object.fromEntries(colleges.map(row => [row.id, row.name])) } }),
    group("Branch", "branch", loaded?.branches ?? []),
    group("Semester", "semester", semesters, { labels: Object.fromEntries(semesters.map(value => [value, "Semester " + value])) }),
    group("Kind", "materialType", Object.keys(materialTypes), { labels: materialTypes }),
  ];
}
