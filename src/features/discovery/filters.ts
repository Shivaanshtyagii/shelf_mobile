import { exams } from "@/features/listings/exams";
import type { ListingPage } from "@/features/listings/model";
import type { FilterGroup } from "@/ui/filters";
import { emptyQuery, sorts, withFilter, type ExploreQuery } from "./query";

export function exploreGroups(draft: ExploreQuery, applied: ExploreQuery, published: ListingPage["exploreFilters"]): FilterGroup<ExploreQuery>[] {
  // The server lists what is published for the applied exam. For a newly picked one, use the shared catalogue.
  const subjects = draft.exam === applied.exam && published ? published.subjects : Object.keys(exams[draft.exam] ?? {});
  const topics = draft.exam === applied.exam && draft.subject === applied.subject && published ? published.topics : exams[draft.exam]?.[draft.subject] ?? [];
  return [
    { pill: "Sort by", title: "Sort by", options: Object.keys(sorts), labels: sorts, value: draft.sort, initial: emptyQuery.sort, pick: sort => ({ ...draft, sort: sort as ExploreQuery["sort"] }) },
    { pill: "Exam", title: "Exam", options: published?.exams ?? Object.keys(exams), value: draft.exam, pick: exam => withFilter(draft, "exam", exam) },
    { pill: "Subject", title: "Subject", options: subjects, value: draft.subject, pick: subject => withFilter(draft, "subject", subject) },
    // Every topic of every subject would be a wall of chips.
    { pill: "Topic", title: "Topic", options: draft.subject ? topics : [], value: draft.topic, pick: topic => withFilter(draft, "topic", topic) },
  ];
}
