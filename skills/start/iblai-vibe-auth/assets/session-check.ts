// The platform answers a dead session 403 on most reads, not 401
// (iblai-platform#3111): after a 403, ask a read that answers it 401 and sign
// in again only on that 401. Remove once the platform answers 401.

const CHECK_TIMEOUT_MS = 10_000;

let asking: Promise<boolean> | null = null;

/** One ask for the refusals that arrive together; true when it called `signIn`. */
export function signInIfSessionEnded(dmUrl: string, signIn: () => void): Promise<boolean> {
  asking ??= ask(dmUrl, signIn).finally(() => {
    asking = null;
  });
  return asking;
}

async function ask(dmUrl: string, signIn: () => void): Promise<boolean> {
  const platform = storedPlatform();
  const username = storedUsername();
  if (!platform || !username) return false;
  const token = window.localStorage.getItem("dm_token");
  const status = await fetch(
    `${dmUrl}/api/ai-mentor/orgs/${encodeURIComponent(platform)}/users/${encodeURIComponent(username)}/recently-accessed-mentors/`,
    {
      credentials: "omit",
      headers: token ? { Authorization: `Token ${token}` } : {},
      signal: AbortSignal.timeout(CHECK_TIMEOUT_MS),
    },
  ).then(
    (response) => response.status,
    () => 0,
  );
  if (status !== 401) return false;
  signIn();
  return true;
}

/** `current_tenant` (the SDK's JSON or a bare key), else `tenant`. */
function storedPlatform(): string {
  const raw = window.localStorage.getItem("current_tenant");
  if (raw) {
    try {
      const parsed: unknown = JSON.parse(raw);
      if (typeof parsed === "string") return parsed;
      if (parsed && typeof parsed === "object" && "key" in parsed && typeof parsed.key === "string") {
        return parsed.key;
      }
    } catch {
      return raw;
    }
  }
  return window.localStorage.getItem("tenant") ?? "";
}

function storedUsername(): string {
  try {
    const name: unknown = JSON.parse(window.localStorage.getItem("userData") ?? "{}")?.user_nicename;
    return typeof name === "string" ? name : "";
  } catch {
    return "";
  }
}
