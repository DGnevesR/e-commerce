"use client";

import { X } from "lucide-react";
import { AnimatePresence, motion, type PanInfo } from "motion/react";
import { useEffect, useRef, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useHydrated } from "@/lib/hooks";
import { project, spring } from "@/lib/motion";

interface DrawerProps {
  open: boolean;
  onClose: () => void;
  title: string;
  side?: "left" | "right";
  children: ReactNode;
  footer?: ReactNode;
}

/**
 * Gaveta lateral estilo iOS: entra e sai pelo mesmo lado, segue o dedo 1:1 e fecha
 * se o arrasto (com o impulso projetado) passar da metade. Para o lado errado, resiste.
 * Também fecha com Esc, clique fora ou botão; devolve o foco ao sair.
 */
export function Drawer({ open, onClose, title, side = "right", children, footer }: DrawerProps) {
  const hydrated = useHydrated();
  const panel = useRef<HTMLDivElement>(null);
  const closeRef = useRef(onClose);
  useEffect(() => {
    closeRef.current = onClose;
  });

  useEffect(() => {
    if (!open) return;
    const previous = document.activeElement as HTMLElement | null;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && closeRef.current();
    document.addEventListener("keydown", onKey);
    const html = document.documentElement;
    const overflow = html.style.overflow;
    html.style.overflow = "hidden";
    panel.current?.focus();
    return () => {
      document.removeEventListener("keydown", onKey);
      html.style.overflow = overflow;
      previous?.focus?.();
    };
  }, [open]);

  const dir = side === "right" ? 1 : -1;
  const offscreen = side === "right" ? "100%" : "-100%";

  const onDragEnd = (_: unknown, info: PanInfo) => {
    const width = panel.current?.offsetWidth ?? 400;
    const landing = (info.offset.x + project(info.velocity.x)) * dir;
    if (landing > width / 2) onClose();
  };

  // Portal no <body>: dentro do cabeçalho translúcido (backdrop-filter) um `fixed`
  // ficaria preso à altura do cabeçalho em vez de cobrir a tela.
  if (!hydrated) return null;
  return createPortal(
    <AnimatePresence>
      {open ? (
        <div key="drawer" className="fixed inset-0 z-50">
          <motion.div
            className="absolute inset-0 bg-ink/40"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={spring.ui}
            onClick={onClose}
          />
          <motion.div
            ref={panel}
            role="dialog"
            aria-modal="true"
            aria-label={title}
            tabIndex={-1}
            initial={{ x: offscreen }}
            animate={{ x: 0 }}
            exit={{ x: offscreen }}
            transition={spring.sheet}
            drag="x"
            dragDirectionLock
            dragConstraints={{ left: 0, right: 0 }}
            // Para o lado de fechar segue o dedo; para o outro, elástico (rubber-band).
            dragElastic={side === "right" ? { left: 0.08, right: 1 } : { left: 1, right: 0.08 }}
            dragTransition={{ bounceStiffness: 500, bounceDamping: 40 }}
            onDragEnd={onDragEnd}
            style={{ touchAction: "pan-y" }}
            className={`absolute top-0 flex h-full w-full flex-col bg-paper shadow-2xl outline-none ${side === "right" ? "right-0 max-w-md" : "left-0 max-w-sm"}`}
          >
            <div className="flex items-center justify-between border-b border-line px-5 py-4">
              <h2 className="display text-xl">{title}</h2>
              <button type="button" onClick={onClose} aria-label="Fechar" className="press -mr-2 rounded-full p-2 hover:bg-studio">
                <X className="size-5" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto overscroll-contain">{children}</div>
            {footer ? <div className="border-t border-line bg-paper p-5">{footer}</div> : null}
          </motion.div>
        </div>
      ) : null}
    </AnimatePresence>,
    document.body,
  );
}
