import { useEffect, useState } from "react";

const TABS = ["orders", "ready-for-po", "pending-po", "emergency"];
const tabFrom = (search: string) => {
  const tab = new URLSearchParams(search).get("tab");
  return tab && TABS.includes(tab) ? tab : null;
};

/**
 * The open tab on the Purchase Orders page. ?tab= picks it (links from notifications,
 * "Waiting for you" and My work), including while the page is already open.
 */
export function useOrdersTab(search: string, canCreate: boolean) {
  const [activeTab, setActiveTab] = useState(() => tabFrom(search) ?? (canCreate ? "ready-for-po" : "orders"));

  useEffect(() => {
    const tab = tabFrom(search);
    if (tab) setActiveTab(tab);
  }, [search]);

  return [activeTab, setActiveTab] as const;
}
