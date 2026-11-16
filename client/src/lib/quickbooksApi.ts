// Calls to the QuickBooks API routes. When the server is still running the version from
// before the QuickBooks update, it answers these URLs with the app's own web page, which
// would otherwise surface as a baffling "Unexpected token <" JSON error.
import { apiRequest, formatApiError } from "@/lib/queryClient";

export const STALE_SERVER =
  "The server sent back a web page instead of data. It is most likely still running the version from before the QuickBooks update: restart or re-publish the app, then try again.";

export async function qbApi<T>(method: string, url: string, body?: unknown): Promise<T> {
  const res = await apiRequest(method, url, body);
  if (!(res.headers.get("content-type") ?? "").includes("application/json")) {
    throw new Error(STALE_SERVER);
  }
  return res.json();
}

export function qbErrorMessage(error: unknown): string {
  if (error instanceof Error && error.message === STALE_SERVER) return STALE_SERVER;
  return formatApiError(error, "QuickBooks could not be reached.");
}
