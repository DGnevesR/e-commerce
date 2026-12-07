import type { Metadata } from "next";
import type { ReactNode } from "react";
import { Breadcrumbs, SizeTable } from "@/components/ui/bits";
import { rules, site } from "@/data/site";
import { brl } from "@/lib/pricing";

export const metadata: Metadata = { title: "Central de ajuda", description: "Trocas, entregas, pagamentos, guia de medidas e contato." };

const SECTIONS = [
  ["trocas", "Trocas e devoluções"],
  ["entregas", "Entregas e rastreio"],
  ["pagamentos", "Pagamentos"],
  ["medidas", "Guia de medidas"],
  ["contato", "Fale conosco"],
  ["sobre", "Sobre a marca"],
  ["privacidade", "Privacidade"],
  ["termos", "Termos de uso"],
];

function Block({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section id={id} aria-labelledby={`h-${id}`} className="scroll-mt-40 border-t border-line py-10">
      <h2 id={`h-${id}`} className="display mb-5 text-2xl sm:text-3xl">
        {title}
      </h2>
      <div className="max-w-2xl space-y-3 leading-relaxed text-ink-soft [&_strong]:text-ink">{children}</div>
    </section>
  );
}

export default function HelpPage() {
  return (
    <div className="container-site">
      <Breadcrumbs items={[{ label: "Início", href: "/" }, { label: "Central de ajuda" }]} />
      <h1 className="display mb-10 text-5xl sm:text-7xl">Central de ajuda</h1>
      <div className="lg:grid lg:grid-cols-[240px_minmax(0,1fr)] lg:gap-12">
        <nav aria-label="Seções" className="mb-8 lg:mb-0">
          <ul className="no-scrollbar flex gap-2 overflow-x-auto lg:sticky lg:top-36 lg:flex-col lg:gap-1">
            {SECTIONS.map(([id, label]) => (
              <li key={id} className="shrink-0">
                <a href={`#${id}`} className="block rounded-full border border-line px-4 py-2 text-sm hover:border-ink lg:rounded-xl lg:border-0 lg:px-3 lg:hover:bg-studio">
                  {label}
                </a>
              </li>
            ))}
          </ul>
        </nav>
        <div>
          <Block id="trocas" title="Trocas e devoluções">
            <p>
              A <strong>primeira troca é grátis</strong> em até 30 dias após o recebimento. Você também pode <strong>devolver em até 7 dias</strong> (direito de arrependimento, art. 49 do CDC) e receber o valor de volta.
            </p>
            <p>A peça deve estar sem sinais de uso, sem lavagem e com a etiqueta.</p>
          </Block>
          <Block id="entregas" title="Entregas e rastreio">
            <p>
              <strong>Frete grátis (PAC)</strong> em compras acima de {brl(rules.freeShippingFrom)}. Também oferecemos SEDEX e retirada na loja. O prazo aparece no carrinho assim que você informa o CEP.
            </p>
            <p>O código de rastreio é enviado por e-mail quando o pedido sai do nosso centro de distribuição.</p>
          </Block>
          <Block id="pagamentos" title="Pagamentos">
            <p>
              <strong>PIX</strong> com {rules.pixDiscount * 100}% de desconto e aprovação na hora. <strong>Cartão de crédito</strong> em até {rules.maxInstallments}x sem juros (parcela mínima de {brl(rules.minInstallment)}). <strong>Boleto</strong> à vista, com vencimento em 3 dias úteis.
            </p>
          </Block>
          <Block id="medidas" title="Guia de medidas">
            <p>Meça sobre o corpo, com a fita justa mas sem apertar. Entre dois tamanhos, prefira o maior para um caimento mais solto.</p>
            <div className="space-y-8 pt-4 text-ink">
              <SizeTable kind="roupa" />
              <SizeTable kind="calcado" />
              <SizeTable kind="infantil" />
            </div>
          </Block>
          <Block id="contato" title="Fale conosco">
            <p>
              Atendimento {site.hours}. E-mail: <strong>{site.email}</strong>.
            </p>
          </Block>
          <Block id="sobre" title="Sobre a marca">
            <p>Texto institucional em elaboração.</p>
          </Block>
          <Block id="privacidade" title="Privacidade">
            <p>Política de privacidade (LGPD) em elaboração. Hoje, carrinho, favoritos e login de demonstração ficam salvos apenas no seu navegador.</p>
          </Block>
          <Block id="termos" title="Termos de uso">
            <p>Termos de uso em elaboração.</p>
          </Block>
        </div>
      </div>
    </div>
  );
}
