import Link from "next/link";
import { ButtonLink } from "@/components/ui/bits";
import { collections } from "@/data/categories";

export default function NotFound() {
  return (
    <div className="container-site flex min-h-[60vh] flex-col items-center justify-center py-20 text-center">
      <p className="font-mono text-sm text-ink-soft">Erro 404</p>
      <h1 className="display mt-3 text-[clamp(4rem,16vw,11rem)]">Esgotou</h1>
      <p className="mt-4 max-w-md text-lg text-ink-soft">Essa página não existe ou saiu de linha. Que tal outra peça?</p>
      <div className="mt-8 flex flex-wrap justify-center gap-3">
        <ButtonLink href="/">Voltar ao início</ButtonLink>
        <ButtonLink href="/busca" variant="secondary">
          Buscar
        </ButtonLink>
      </div>
      <ul className="mt-10 flex flex-wrap justify-center gap-2">
        {collections.map((c) => (
          <li key={c.slug}>
            <Link href={`/categoria/${c.slug}`} className="inline-flex h-9 items-center rounded-full border border-line bg-white px-4 text-sm hover:border-ink">
              {c.name}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
