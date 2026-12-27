import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { useSignedIn } from "@/lib/session";

export type CollegeStatus = {
  code: string | null; college: string | null; status: string; reason: string | null;
  suggestedEmail: string | null; studentIdAvailable: boolean;
};
export type Offering = { degree: string; branch: string; alias: string | null };

const collegeKey = ["college-verification"];

export function useCollege() {
  return useQuery({ queryKey: collegeKey, enabled: useSignedIn(), queryFn: ({ signal }) => api<CollegeStatus>("/account/college-verification", { signal }) });
}

/** After a college is chosen, verified or reset, everything that depends on it is out of date. */
export function useRefreshCollege() {
  const client = useQueryClient();
  return () => { for (const queryKey of [collegeKey, ["campus"], ["members"]]) void client.invalidateQueries({ queryKey }); };
}

export function useOfferings(code: string | null | undefined) {
  return useQuery({
    queryKey: ["offerings", code], enabled: Boolean(code), staleTime: Infinity,
    queryFn: ({ signal }) => api<Offering[]>(`/institutions/catalog/${encodeURIComponent(code!)}/offerings`, { signal }),
  });
}
