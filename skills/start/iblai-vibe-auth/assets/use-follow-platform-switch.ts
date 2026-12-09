"use client";

import { useEffect, useState } from "react";

/**
 * Another tab finished signing in to another organization: follow it home,
 * unless this tab holds work — then hold, and follow once `busy` clears.
 */
export function useFollowPlatformSwitch(
  routeOrg: string,
  busy: boolean,
  home: (org: string) => string,
) {
  const [switchedTo, setSwitchedTo] = useState<string | null>(null);
  useEffect(() => {
    if (!routeOrg) return;
    const onStorage = (event: StorageEvent) => {
      if (event.key !== "dm_token" || !event.newValue) return;
      const org = localStorage.getItem("tenant");
      if (org && org !== routeOrg) setSwitchedTo(org);
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, [routeOrg]);
  useEffect(() => {
    if (switchedTo && !busy) window.location.assign(home(switchedTo));
  }, [switchedTo, busy, home]);
  // Non-null while held: show "You switched to {name} in another tab."
  // with a Go button (`window.location.assign(home(switchedTo))`).
  return switchedTo;
}
