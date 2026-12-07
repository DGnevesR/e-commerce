import { Star } from "lucide-react";
import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";
import { sizeGuide, type SizeGuideKind } from "@/data/size-guide";

/* Botões e pequenos elementos compartilhados (sem estado). */

const base =
  "inline-flex items-center justify-center gap-2 rounded-full px-6 font-semibold transition-[background-color,color,border-color,transform] duration-200 active:scale-[0.98] disabled:opacity-40";

export const btn = {
  primary: `${base} h-12 bg-ink text-white hover:bg-ink/85`,
  secondary: `${base} h-12 border border-ink bg-transparent text-ink hover:bg-ink hover:text-white`,
  light: `${base} h-12 bg-white text-ink hover:bg-studio`,
  ghostLight: `${base} h-12 border border-white/70 text-white hover:bg-white hover:text-ink`,
  small: `${base} h-9 px-4 text-sm bg-ink text-white hover:bg-ink/85`,
};

export function ButtonLink({ variant = "primary", className = "", ...props }: ComponentProps<typeof Link> & { variant?: keyof typeof btn }) {
  return <Link {...props} className={`${btn[variant]} ${className}`} />;
}

export function SectionTitle({ title, kicker, action }: { title: string; kicker?: string; action?: ReactNode }) {
  return (
    <div className="mb-6 flex items-end justify-between gap-4">
      <div>
        {kicker ? <p className="mb-2 font-mono text-xs text-ink-soft">{kicker}</p> : null}
        <h2 className="display text-3xl sm:text-4xl">{title}</h2>
      </div>
      {action}
    </div>
  );
}

export function Stars({ rating, size = "size-4" }: { rating: number; size?: string }) {
  return (
    <span className="inline-flex" aria-label={`Nota ${rating.toFixed(1)} de 5`} role="img">
      {[1, 2, 3, 4, 5].map((i) => (
        <Star key={i} aria-hidden className={`${size} ${i <= Math.round(rating) ? "fill-ink text-ink" : "text-line"}`} />
      ))}
    </span>
  );
}

export function Breadcrumbs({ items }: { items: { label: string; href?: string }[] }) {
  return (
    <nav aria-label="Você está em" className="py-4 text-sm text-ink-soft">
      <ol className="flex flex-wrap items-center gap-1.5">
        {items.map((it, i) => (
          <li key={it.label} className="flex items-center gap-1.5">
            {i > 0 ? <span aria-hidden>/</span> : null}
            {it.href ? (
              <Link href={it.href} className="hover:text-ink hover:underline">
                {it.label}
              </Link>
            ) : (
              <span aria-current="page" className="text-ink">
                {it.label}
              </span>
            )}
          </li>
        ))}
      </ol>
    </nav>
  );
}

export function SizeTable({ kind }: { kind: SizeGuideKind }) {
  const g = sizeGuide[kind];
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left text-sm">
        <caption className="mb-3 text-left font-semibold">{g.title}</caption>
        <thead>
          <tr className="border-b border-ink">
            {g.head.map((h) => (
              <th key={h} scope="col" className="py-2 pr-4 font-semibold">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {g.rows.map((r) => (
            <tr key={r[0]} className="border-b border-line">
              {r.map((c, i) => (
                <td key={i} className={`py-2 pr-4 ${i === 0 ? "font-mono font-semibold" : ""}`}>
                  {c}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function EmptyState({ icon, title, text, action }: { icon: ReactNode; title: string; text: string; action?: ReactNode }) {
  return (
    <div className="mx-auto flex max-w-md flex-col items-center py-20 text-center">
      <div className="mb-5 grid size-16 place-items-center rounded-full bg-studio">{icon}</div>
      <h2 className="display text-2xl">{title}</h2>
      <p className="mt-2 text-ink-soft">{text}</p>
      {action ? <div className="mt-6">{action}</div> : null}
    </div>
  );
}
