export const examGroups = ["JEE", "NEET", "CAT", "GATE", "UPSC", "SSC"] as const;

export const sorts = {
  RELEVANCE: "Relevance", NEWEST: "Newest", PRICE_LOW: "Price, low to high", PRICE_HIGH: "Price, high to low",
} as const;

export type ExploreQuery = {
  q: string; examGroup: string; exam: string; subject: string; topic: string; sort: keyof typeof sorts;
};

export const emptyQuery: ExploreQuery = { q: "", examGroup: "", exam: "", subject: "", topic: "", sort: "RELEVANCE" };

export const pageSize = 20;

export function exploreParams(query: ExploreQuery, page: number) {
  const parameters = new URLSearchParams({ page: String(page), size: String(pageSize) });
  for (const [key, value] of Object.entries(query)) if (value) parameters.set(key, value);
  return parameters.toString();
}

type FilterKey = "exam" | "subject" | "topic";

/** Filters picked in the sheet. Search text and exam group have their own controls on screen. */
export function appliedFilters(query: ExploreQuery): { key: FilterKey; label: string }[] {
  return (["exam", "subject", "topic"] as const).filter(key => query[key]).map(key => ({ key, label: query[key] }));
}

/** Subjects belong to an exam and topics to a subject, so changing one clears what sits below it. */
export function withFilter(query: ExploreQuery, key: FilterKey, value: string): ExploreQuery {
  if (key === "exam") return { ...query, exam: value, subject: "", topic: "" };
  if (key === "subject") return { ...query, subject: value, topic: "" };
  return { ...query, topic: value };
}

export function isFiltered(query: ExploreQuery) {
  return Boolean(query.q || query.examGroup || query.exam || query.subject || query.topic);
}
