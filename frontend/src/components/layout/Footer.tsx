import { Lock } from "lucide-react";
import Link from "next/link";
import { collections } from "@/data/categories";
import { site } from "@/data/site";

const HELP = [
  ["/ajuda#trocas", "Trocas e devoluções"],
  ["/ajuda#entregas", "Entregas e rastreio"],
  ["/ajuda#pagamentos", "Formas de pagamento"],
  ["/ajuda#medidas", "Guia de medidas"],
  ["/ajuda#contato", "Fale conosco"],
];
const COMPANY = [
  ["/ajuda#sobre", "Sobre a marca"],
  ["/ajuda#privacidade", "Política de privacidade"],
  ["/ajuda#termos", "Termos de uso"],
  ["/monte-seu-look", "Monte seu look"],
];

export function Footer() {
  return (
    <footer className="on-dark mt-24 bg-ink text-white">
      <div className="container-site grid gap-12 py-16 md:grid-cols-2 lg:grid-cols-12">
        <div className="lg:col-span-4">
          <p className="display text-5xl">{site.name}</p>
          <p className="mt-4 max-w-xs text-white/70">{site.tagline}. Peças pensadas para repetir, combinar e durar.</p>
          <ul className="mt-6 flex gap-4 text-sm">
            {site.social.map((s) => (
              <li key={s.name}>
                <a href={s.href} target="_blank" rel="noopener noreferrer" className="underline-offset-4 hover:underline">
                  {s.name}
                </a>
              </li>
            ))}
          </ul>
        </div>
        <FooterCol title="Loja" links={collections.map((c) => [`/categoria/${c.slug}`, c.name])} className="lg:col-span-2" />
        <FooterCol title="Ajuda" links={HELP} className="lg:col-span-3" />
        <FooterCol title="Institucional" links={COMPANY} className="lg:col-span-3" />
      </div>

      <div className="container-site flex flex-col gap-6 border-t border-white/15 py-8 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <p className="mb-3 text-sm text-white/60">Formas de pagamento</p>
          <ul className="flex flex-wrap gap-2">
            {site.payments.map((p) => (
              <li key={p} className="rounded-md border border-white/25 px-2.5 py-1 font-mono text-xs">
                {p}
              </li>
            ))}
          </ul>
        </div>
        <p className="flex items-center gap-2 text-sm text-white/70">
          <Lock aria-hidden className="size-4" /> Compra segura com criptografia SSL
        </p>
        <div className="text-sm text-white/70">
          <p>Atendimento: {site.hours}</p>
          <p>{site.email}</p>
        </div>
      </div>

      <div className="container-site border-t border-white/15 py-6 text-xs text-white/50">
        <p>
          © 2026 {site.legal}. {site.address}.
        </p>
        <p className="mt-1">Fotos: Unsplash (imagens substitutas até as fotos oficiais).</p>
      </div>
    </footer>
  );
}

function FooterCol({ title, links, className = "" }: { title: string; links: string[][]; className?: string }) {
  return (
    <div className={className}>
      <h2 className="mb-4 font-semibold">{title}</h2>
      <ul className="space-y-2.5 text-sm text-white/70">
        {links.map(([href, label]) => (
          <li key={href}>
            <Link href={href} className="hover:text-white">
              {label}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
