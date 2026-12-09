"use client";

import { useEffect } from "react";
import { useDispatch, useSelector } from "react-redux";
import { UpgradePackageModal } from "@iblai/iblai-js/web-containers";
import { setOpenPricingModal, useIsAdmin, useSubscriptionConfig } from "@iblai/iblai-js/web-utils";
import { useGetAccountBillingInfoQuery } from "@iblai/iblai-js/data-layer";
import config from "@/lib/iblai/config";
import { createOrganizationUrl, loginReturnUrl, mainOrg, readUserEmail } from "@/lib/iblai/house-journeys";
import { clearHouseUpgrade, isHouseUpgrade } from "@/lib/iblai/sample-seam";

type State = { subscription?: { openPricingModal?: boolean } };

/**
 * The page's one plan picker, the SDK `UpgradePackageModal` on the
 * `openPricingModal` flag. Opened by the house trial gate (`openHouseUpgrade`):
 * "Upgrade for free" goes straight to the $0 checkout, which returns them into
 * this app (`config.appUrl()`) on a new organization. Opened by anything else —
 * a refusal, the SDK's own gate, an admin out of credits — it shows the
 * platform's plans: in change mode for an admin, with "Add One-Time Credits"
 * when the app passes `onAddCredits`. Mount once in the platform layout.
 */
export function UpgradeModal({
  org,
  app = "mentor",
  onAddCredits,
}: {
  org: string;
  app?: string;
  /** An admin's way to Billing (Admin mode on, then the account dialog's): "Add One-Time Credits", or when their plan can't be read. */
  onAddCredits?: () => void;
}) {
  const dispatch = useDispatch();
  const open = useSelector((state: State) => !!state.subscription?.openPricingModal);
  const isAdmin = useIsAdmin();
  const { openBillingTab } = useSubscriptionConfig();
  const house = open && isHouseUpgrade();
  // An admin's picker waits for their plan, or it would open as Choose Your Plan and then switch.
  const needsPlan = open && !house && isAdmin;
  const {
    data: billing,
    isSuccess: planLoaded,
    isError: planFailed,
    refetch,
  } = useGetAccountBillingInfoQuery({ platform_key: org }, { skip: !needsPlan });
  const openBilling = onAddCredits ?? openBillingTab;
  // Without their plan the picker would offer checkout as if on a trial.
  useEffect(() => {
    if (!needsPlan || !planFailed) return;
    dispatch(setOpenPricingModal(false));
    openBilling();
  }, [needsPlan, planFailed, dispatch, openBilling]);
  if (!open) return null;
  const close = () => {
    clearHouseUpgrade();
    dispatch(setOpenPricingModal(false));
  };
  const common = {
    open: true,
    onClose: close,
    redirectUrl: loginReturnUrl(config.appUrl(), app),
    sourcePlatformKey: org,
    mainPlatformKey: mainOrg(),
    currentUserEmail: readUserEmail(),
  };
  if (house) {
    return (
      <UpgradePackageModal {...common} checkoutUrl={createOrganizationUrl(config.appUrl(), readUserEmail(), app)} />
    );
  }
  if (needsPlan && !planLoaded) return null;
  const currentPlanKey =
    isAdmin && billing && !(billing.free_trial && billing.platform_key === mainOrg())
      ? (billing.plan_key ?? null)
      : null;
  return (
    <UpgradePackageModal
      {...common}
      currentPlanKey={currentPlanKey}
      onPlanChanged={() => void refetch()}
      onAddCredits={
        isAdmin && onAddCredits
          ? () => {
              close();
              onAddCredits();
            }
          : undefined
      }
    />
  );
}
