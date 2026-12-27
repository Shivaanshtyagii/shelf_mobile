import { createContext, use, useState, type Dispatch, type SetStateAction } from "react";
import { emptyQuery, type ExploreQuery } from "./query";

const Context = createContext<[ExploreQuery, Dispatch<SetStateAction<ExploreQuery>>] | null>(null);

/** The filter sheet is its own route, so the feed and the sheet share the query from above both. */
export function ExploreQueryProvider({ children }: { children: React.ReactNode }) {
  return <Context value={useState(emptyQuery)}>{children}</Context>;
}

export function useExploreQuery() {
  const value = use(Context);
  if (!value) throw new Error("useExploreQuery needs ExploreQueryProvider.");
  return value;
}
