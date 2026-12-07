"use client";

import { BadgePercent, CreditCard, RefreshCcw, Truck } from "lucide-react";
import { useEffect, useState } from "react";
import { site } from "@/data/site";
import { useReducedMotion } from "@/lib/hooks";

const ICONS = [Truck, CreditCard, BadgePercent, RefreshCcw];

export function AnnouncementBar() {
  const [i, setI] = useState(0);
  const [paused, setPaused] = useState(false);
  const reduced = useReducedMotion();
  const msgs = site.announcements;

  useEffect(() => {
    if (paused || reduced) return;
    const t = setInterval(() => setI((v) => (v + 1) % msgs.length), 4000);
    return () => clearInterval(t);
  }, [paused, reduced, msgs.length]);

  return (
    <div className="on-dark bg-ink text-white" onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)}>
      <div className="container-site flex h-9 items-center justify-center text-xs sm:text-[13px]">
        <p key={i} className="animate-fade-in lg:hidden">
          {msgs[i]}
        </p>
        <ul className="hidden w-full items-center justify-between lg:flex">
          {msgs.map((m, k) => {
            const Icon = ICONS[k % ICONS.length];
            return (
              <li key={m} className="flex items-center gap-2">
                <Icon aria-hidden className="size-3.5" />
                {m}
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}
