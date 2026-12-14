// Which companies "Ready for PO" shows. The selected company unless the user has chosen
// otherwise, remembered per account on this device.
export type ReadyForPoScope = "current" | "all";

const key = (userId: string) => `civcon:readyForPoScope:${userId}`;

export function readScope(userId: string | undefined): ReadyForPoScope {
  if (!userId) return "current";
  try {
    return localStorage.getItem(key(userId)) === "all" ? "all" : "current";
  } catch {
    return "current"; // storage may be unavailable (private mode)
  }
}

export function rememberScope(userId: string | undefined, scope: ReadyForPoScope): void {
  if (!userId) return;
  try {
    localStorage.setItem(key(userId), scope);
  } catch {
    // Storage may be unavailable; the choice just isn't remembered.
  }
}
