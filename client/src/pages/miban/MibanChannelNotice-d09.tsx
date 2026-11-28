import React from "react";
import { MIBAN_D09_CHANNEL_NOTICE } from "@shared/miban-architecture-d09-channels";

/** Shared storefront disclosure, not another mall page or an authorization UI. */
export function MibanChannelNoticeD09() {
  return <p role="note" aria-label="展示频道经营边界" className="mx-auto w-[calc(100%-2rem)] max-w-[480px] py-2 text-[11px] leading-5 text-muted-foreground">
    {MIBAN_D09_CHANNEL_NOTICE}
  </p>;
}
