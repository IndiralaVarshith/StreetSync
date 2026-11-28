"use client";

import { useCallback } from "react";
import useSWR from "swr";
import { fetcher } from "@/lib/client";
import { labels, useI18n } from "@/lib/i18n";
import type { PublicDept } from "@/lib/departments";
import type { Report } from "@/lib/types";
import { buildPopup } from "./popup";

/** Returns a function that builds the translated hover card for a report. */
export function usePopupRenderer() {
  const { t, timeAgo, duration } = useI18n();
  const { data } = useSWR<{ departments: PublicDept[] }>("/api/departments", fetcher);
  const depts = data?.departments;
  return useCallback(
    (r: Report) => {
      const L = labels(t);
      return buildPopup(r, {
        cat: L.cat,
        sub: L.sub,
        state: L.state,
        sev: L.sev,
        timeAgo,
        duration,
        t: (k, v) => t(k, v),
        dept: (rep) => {
          const d = depts?.find((x) => x.categories.includes(rep.category));
          return d ? { name: d.name.split(" – ")[0], phone: d.phone } : null;
        },
      });
    },
    [t, timeAgo, duration, depts],
  );
}
