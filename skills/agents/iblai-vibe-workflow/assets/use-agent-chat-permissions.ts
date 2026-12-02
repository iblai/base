"use client";

import { useEffect } from "react";
import { useDispatch } from "react-redux";
import {
  useGetMentorPublicSettingsQuery,
  useGetRbacPermissionsMutation,
} from "@iblai/iblai-js/data-layer";
import {
  markMentorPermissionsLoaded,
  resetMentorPermissionsLoaded,
  updateRbacPermissions,
} from "@iblai/iblai-js/web-utils";

/**
 * The SDK chat keeps its composer disabled until the host reports the agent's
 * own permissions as loaded; the ibl.ai app does it in MentorProvider's
 * onLoadMentorsPermissions, which vibe apps don't mount. Loads the agent's
 * grants the same way, then marks them loaded — a failed load included, as the
 * ibl.ai app does, since the server still refuses a chat the user may not have.
 */
export function useAgentChatPermissions(
  tenantKey: string,
  mentorId: string | undefined,
  username: string | null | undefined,
) {
  const dispatch = useDispatch();
  const [getRbacPermissions] = useGetRbacPermissionsMutation();
  // Same arguments as the chat's own query, so this is a cache read.
  const { data: settings } = useGetMentorPublicSettingsQuery(
    // @ts-expect-error - userId is accepted by the API but missing from the generated types
    { mentor: mentorId ?? "", org: tenantKey, userId: username ?? "" },
    { skip: !tenantKey || !mentorId || !username },
  );
  const mentorDbId = (settings as { mentor_id?: number } | undefined)?.mentor_id;

  useEffect(() => {
    // Signed out: no grant can arrive; anonymous chat follows the agent's
    // public-access rules instead.
    if (!username) {
      dispatch(markMentorPermissionsLoaded());
      return;
    }
    dispatch(resetMentorPermissionsLoaded());
    if (!tenantKey || !mentorDbId) return;
    let current = true;
    getRbacPermissions({
      requestBody: {
        platform_key: tenantKey,
        resources: [`/mentors/${mentorDbId}/`],
      },
    })
      .unwrap()
      .then((permissions) => {
        if (current) dispatch(updateRbacPermissions(permissions ?? {}));
      })
      .catch((error) => console.error("Could not load the agent's permissions", error))
      .finally(() => {
        if (current) dispatch(markMentorPermissionsLoaded());
      });
    return () => {
      current = false;
    };
  }, [tenantKey, mentorDbId, username, getRbacPermissions, dispatch]);
}
