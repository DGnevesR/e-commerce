"use client";

import { X } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useRef, type ReactNode } from "react";
import { spring } from "@/lib/motion";

/**
 * Modal com <dialog> nativo (foco preso e Esc de graça) e entrada/saída com mola:
 * o fundo escurece e o cartão sobe levemente. Ao fechar, a animação termina antes do
 * <dialog> sair da tela.
 */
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
    if (open && d && !d.open) d.showModal();
  }, [open]);

  return (
    <dialog
      ref={ref}
      aria-label={title}
      // Esc: em vez de sumir na hora, avisa o pai e deixa a saída animar.
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      className="m-0 h-dvh max-h-none w-screen max-w-none bg-transparent p-0 text-ink backdrop:bg-transparent"
    >
      <AnimatePresence onExitComplete={() => ref.current?.close()}>
        {open ? (
          <div key="modal" className="grid h-full place-items-center p-4">
            <motion.div
              className="absolute inset-0 bg-ink/50"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={onClose}
            />
            <motion.div
              initial={{ opacity: 0, y: 24, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 24, scale: 0.97 }}
              transition={spring.ui}
              className="relative max-h-[85dvh] w-[min(92vw,44rem)] overflow-y-auto rounded-3xl bg-paper shadow-2xl"
            >
              <div className="flex items-center justify-between border-b border-line px-6 py-4">
                <h2 className="display text-xl">{title}</h2>
                <button type="button" onClick={onClose} aria-label="Fechar" className="press -mr-2 rounded-full p-2 hover:bg-studio">
                  <X className="size-5" />
                </button>
              </div>
              <div className="p-6">{children}</div>
            </motion.div>
          </div>
        ) : null}
      </AnimatePresence>
    </dialog>
  );
}
