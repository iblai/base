# An embedded OS agent: the credits hand-off

Step 5 of `/iblai-vibe-credit-exhaustion` in full.

> **Not live yet.** The OS sends the `credits.exhausted` frame only from
> iblai/os#677, which is still open: OS `main` posts nothing for a 402. Until
> that release the attribute is accepted and the embed keeps its own modals;
> wire it now and the hand-off starts when the OS ships.

When the agent on the page is the OS itself in an iframe (`<agent-ai>` from
`@iblai/agent-ai` — the OS's own chat, sidebar and settings, signed in as
your user), a 402 would open the picker inside the widget. The
`handlecreditexhaustion` attribute hands it to the page instead:

1. On load (and whenever the attribute changes) the element tells the agent
   `{ type: 'MENTOR:HANDLE_CREDIT_EXHAUSTION', data: true }`.
2. On a 402 the agent still shows its toast, but instead of a modal it posts
   `{ type: 'credits.exhausted', audience: 'admin' | 'trial' | 'user', error, message, pricing_table }`
   to the parent.
3. The element re-dispatches that frame as the `creditsexhausted` DOM event
   (`detail` is the frame; it bubbles and is composed) — the one the handler
   from Step 2 listens for — which feeds it to the host's `handle402Error`:
   same routing, at page size.

Copy `assets/embedded-agent.tsx` to `components/embedded-agent.tsx`:

```tsx
// components/embedded-agent.tsx — the element, with the hand-off on
"use client";

import { createElement, useEffect, useState } from "react";
import config from "@/lib/iblai/config";
import { resolveAppTenant } from "@/lib/iblai/tenant";

export function EmbeddedAgent({ agentId }: { agentId: string }) {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let active = true;
    // Registers <agent-ai>; a browser-only module, never at import time.
    void import("@iblai/agent-ai").then(() => {
      if (active) setReady(true);
    });
    return () => {
      active = false;
    };
  }, []);
  if (!ready) return null;
  return createElement("agent-ai", {
    authurl: config.authUrl(),
    lmsurl: config.legacyLmsUrl(),
    tenant: resolveAppTenant(),
    mentor: agentId,
    authRelyOnHost: true,       // signed in as this app's user
    handleCreditExhaustion: true, // the 402's next step opens here, not in the widget (from the OS release with iblai/os#677)
    theme: "light",
    style: { display: "block", width: "100%", height: "100%" },
  });
}
```

`authRelyOnHost` makes the embed use the session this app's SSO stored and
never redirect to the login page on its own. Self-hosting the OS? Add
`mentorurl` with its origin. The raw `postMessage` reaches `window` too, for
a host without a handle on the element. The wire contract is in
`/iblai-api-agent-embed` (references, §5).
