"use client";

import { X } from "lucide-react";
import { useEffect, useRef, type ReactNode } from "react";

/** Modal com <dialog> nativo: foco preso, Esc e fundo escuro de graça. */
export function Modal({
  open,
  onClose,
  title,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      onClick={(e) => e.target === ref.current && onClose()}
      aria-label={title}
      className="m-auto max-h-[85dvh] w-[min(92vw,44rem)] rounded-3xl bg-paper p-0 text-ink backdrop:bg-ink/50"
    >
      <div className="flex items-center justify-between border-b border-line px-6 py-4">
        <h2 className="display text-xl">{title}</h2>
        <button type="button" onClick={onClose} aria-label="Fechar" className="-mr-2 rounded-full p-2 hover:bg-studio">
          <X className="size-5" />
        </button>
      </div>
      <div className="p-6">{children}</div>
    </dialog>
  );
}
