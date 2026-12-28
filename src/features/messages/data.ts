import { useMutation, useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";
import { File } from "expo-file-system";
import { useIsFocused } from "expo-router";
import { useEffect } from "react";
import { api } from "@/lib/api";
import { ApiError, isUncertain, message } from "@/lib/errors";
import { useSignedIn } from "@/lib/session";
import { uploadForm, type Attachment } from "@/lib/uploads";
import { showToast } from "@/ui/feedback";
import { appendOlder, readThrough, refreshHistory, type Entry, type History } from "./entries";

export type Person = { id: string; display_name: string; username: string; photo_asset_id?: string | null };

export const historyKey = (peer?: string) => ["messages", peer ? "thread" : "inbox", peer ?? ""];
const historyPath = (peer?: string) => peer ? "/messages/" + peer : "/messages";
const identityIn = (peer?: string) => (entry: Entry) => peer ? entry.id : entry.peer;

/** Asks for the newest page and joins it to what is already loaded. */
export async function loadHistory(client: QueryClient, peer: string | undefined, signal: AbortSignal): Promise<History> {
  const recent = await api<Entry[]>(historyPath(peer), { signal });
  const ids = peer ? [] : recent.flatMap(entry => entry.delivery_id ? [entry.delivery_id] : []);
  // Only moves the sender's tick. If it fails, the same ids come back with the next poll and are sent again.
  if (ids.length) void api("/messages/delivered", { method: "POST", body: { ids } }).catch(() => {});
  // Read after the request, so pages loaded meanwhile stay.
  return refreshHistory(recent, client.getQueryData<History>(historyKey(peer)), identityIn(peer));
}

/** Adds the page before the oldest loaded row. */
export async function loadOlder(client: QueryClient, peer?: string) {
  const entries = client.getQueryData<History>(historyKey(peer))?.entries ?? [];
  const last = entries.at(-1)?.id;
  if (last === undefined) return;
  const page = await api<Entry[]>(`${historyPath(peer)}?${peer ? "before=" + last : "offset=" + entries.length}`);
  client.setQueryData<History>(historyKey(peer), data => data && appendOlder(data, page, last, identityIn(peer)));
}

// Messages are polled as on the website: every 30 seconds while someone is there, less often after a failure,
// and not at all in the background, offline or two minutes after the last touch. The database can then sleep.
let lastTouch = Date.now();
const idle = () => Date.now() - lastTouch >= 2 * 60_000;

/** `peer` is one conversation. Without it, this is the inbox. */
export function useHistory(peer?: string) {
  const client = useQueryClient();
  const focused = useIsFocused();

  const query = useQuery({
    queryKey: historyKey(peer), enabled: useSignedIn(), staleTime: 0, retry: false,
    queryFn: ({ signal }) => loadHistory(client, peer, signal),
    refetchInterval: ({ state }) => !focused || idle() ? false : state.error ? 2 * 60_000 : 30_000,
  });
  // Coming to the screen counts as being there, however long ago the last touch on it was.
  useEffect(() => { if (focused) lastTouch = Date.now(); }, [focused]);
  const older = useMutation({
    mutationFn: () => loadOlder(client, peer),
    onError: error => showToast(message(error)),
  });
  function touched() {
    const wasIdle = idle();
    lastTouch = Date.now();
    if (wasIdle) void query.refetch();
  }
  return { ...query, older, touched, focused };
}

export function useUnread() {
  return useQuery({ queryKey: ["messages", "unread"], enabled: useSignedIn(), queryFn: ({ signal }) => api<number>("/messages/unread", { signal }) });
}

/** Marks a conversation read up to its newest message, while it is on screen and nothing unread is still to be loaded. */
export function useMarkRead(peer: string, history: History | undefined, visible: boolean) {
  const client = useQueryClient();
  const through = history && readThrough(history);
  const { mutate } = useMutation({
    mutationFn: (id: number) => api(`/messages/${peer}/read?through=${id}`, { method: "POST" }),
    onSuccess: (_answer, id) => {
      client.setQueryData<History>(historyKey(peer), data => data && {
        ...data, entries: data.entries.map(entry => !entry.outgoing && entry.id <= id ? { ...entry, unread: false } : entry),
      });
      for (const kind of ["inbox", "unread"]) void client.invalidateQueries({ queryKey: ["messages", kind] });
    },
    onError: error => showToast(message(error)),
  });
  useEffect(() => { if (visible && through) mutate(through); }, [visible, through, mutate]);
}

export function useSendMessage(peer: string) {
  const client = useQueryClient();
  return useMutation({
    // `file.assetId` is filled in after the upload, so another try doesn't send the file twice.
    mutationFn: async ({ body, file }: { body: string; file?: Attachment & { assetId?: string } }) => {
      if (file) file.assetId ??= await uploadForm(new File(file.uri), file, {});
      try {
        await api("/messages/" + peer, { method: "POST", body: { body, attachment: file?.assetId, filename: file?.name } });
      } catch (error) {
        if (isUncertain(error)) throw new ApiError(504, "The connection dropped. Check whether your message arrived before you send it again.", "MAYBE_SENT");
        throw error;
      }
    },
    onSettled: () => void client.invalidateQueries({ queryKey: ["messages"] }),
  });
}

export function usePeople(term: string) {
  return useQuery({
    queryKey: ["messages", "people", term], enabled: term.length >= 2,
    queryFn: ({ signal }) => api<Person[]>("/messages/people?q=" + encodeURIComponent(term), { signal }),
  });
}

/** Needed only for a conversation with no messages yet. */
export function usePerson(id: string, enabled: boolean) {
  return useQuery({ queryKey: ["messages", "person", id], enabled, queryFn: ({ signal }) => api<{ displayName: string; photoAssetId?: string | null }>("/messages/people/" + id, { signal }) });
}
