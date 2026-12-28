import { useQuery } from "@tanstack/react-query";
import { View } from "react-native";
import { MembersOnly } from "@/features/account/members-only";
import { useMember } from "@/features/account/session";
import { statusLabel, type Appeal, type Report } from "@/features/moderation/data";
import { api } from "@/lib/api";
import { relative } from "@/lib/format";
import { useSignedIn } from "@/lib/session";
import { Divider } from "@/ui/controls";
import { Loading, Page } from "@/ui/page";
import { Text } from "@/ui/text";
import { space } from "@/ui/theme";
import { usePickups } from "./data";
import { PickupList } from "./pickup-list";

/** Pickups in progress, and what happened to reports. */
export function Activity() {
  return <MembersOnly title="Your activity" reason="Sign in to see your pickups and reports."><ActivityList /></MembersOnly>;
}

function ActivityList() {
  const viewer = useMember();
  const pickups = usePickups();
  const reports = useQuery({ queryKey: ["reports"], enabled: useSignedIn(), queryFn: ({ signal }) => api<{ reports: Report[]; appeals: Appeal[] }>("/moderation/mine", { signal }) });
  const sent = reports.data && [
    ...reports.data.reports.map(row => ({ kind: "Report", title: row.listingTitle, ...row })), ...reports.data.appeals.map(row => ({ kind: "Appeal", title: undefined, ...row })),
  ];
  return (
    <Page title="Activity">
      <View>
        <Text variant="heading" accessibilityRole="header">Pickups</Text>
        <Loading query={pickups} title="Your pickups didn’t load" />
        {pickups.data?.length === 0 && <Text variant="meta">Requests to buy, sell or give away items on campus show up here.</Text>}
        {pickups.data && viewer.data && <PickupList pickups={pickups.data} viewer={viewer.data.id} />}
      </View>
      <View>
        <Text variant="heading" accessibilityRole="header">Reports and appeals</Text>
        <Loading query={reports} title="Your reports didn’t load" />
        {sent?.length === 0 && <Text variant="meta">You have no reports or appeals.</Text>}
        {sent?.map(({ kind, title, id, reason, status, response, createdAt }, index) => (
          <View key={id}>
            {index > 0 && <Divider />}
            <View style={{ paddingVertical: space.md }}>
              <Text variant="label">{kind}, {statusLabel(status).toLowerCase()}</Text>
              {title && <Text variant="item">{title}</Text>}
              <Text>{reason}</Text>
              {response && <Text variant="meta">Answer: {response}</Text>}
              {createdAt && <Text variant="meta">Sent {relative(createdAt).replace(/^(\d.*)$/, "$1 ago").toLowerCase()}</Text>}
            </View>
          </View>
        ))}
      </View>
    </Page>
  );
}
