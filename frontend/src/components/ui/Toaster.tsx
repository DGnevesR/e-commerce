"use client";

import { X } from "lucide-react";
import Link from "next/link";
import { useUi } from "@/lib/store";

export function Toaster() {
  const toasts = useUi((s) => s.toasts);
  const dismiss = useUi((s) => s.dismiss);
  return (
    <div
      role="status"
      aria-live="polite"
      className="pointer-events-none fixed inset-x-0 bottom-20 z-[60] flex flex-col items-center gap-2 px-4 lg:bottom-6"
    >
      {toasts.map((t) => (
        <div
          key={t.id}
          className="on-dark pointer-events-auto flex w-full max-w-sm animate-fade-in items-start gap-3 rounded-2xl bg-ink px-4 py-3 text-white shadow-lg"
        >
          <div className="flex-1">
            <p className="font-semibold">{t.title}</p>
            {t.description ? <p className="text-sm text-white/75">{t.description}</p> : null}
            {t.href ? (
              <Link href={t.href} className="mt-1 inline-block text-sm underline underline-offset-4">
                {t.hrefLabel ?? "Ver"}
              </Link>
            ) : null}
          </div>
          <button type="button" onClick={() => dismiss(t.id)} aria-label="Fechar aviso" className="p-1 text-white/70 hover:text-white">
            <X className="size-4" />
          </button>
        </div>
      ))}
    </div>
  );
}
