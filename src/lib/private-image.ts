import { skipToken, useQuery } from "@tanstack/react-query";
import { privateFile } from "./note-files";
import { useSignedIn } from "./session";

/**
 * A picture only members may see, as a file on this phone. The API answers with a signed link that lasts two minutes,
 * so the file is kept instead of the link. `name` identifies one version of the picture, so a new one is fetched by itself.
 */
export function usePrivateImage(picture?: { path: string; name: string }) {
  const signedIn = useSignedIn();
  const { data, refetch } = useQuery({
    queryKey: ["private-image", picture?.name], staleTime: Infinity, retry: 1, refetchOnReconnect: true,
    queryFn: signedIn && picture ? () => privateFile(picture.path, picture.name) : skipToken,
  });
  // The system may empty the cache at any time. Ask again when the file turns out to be gone.
  return { uri: signedIn && picture ? data : undefined, onError: () => void refetch() };
}
