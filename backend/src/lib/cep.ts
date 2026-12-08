/** Consulta de CEP no ViaCEP (serviço público, sem chave). Resultados ficam em cache na memória. */
export interface CepAddress {
  cep: string;
  street: string;
  district: string;
  city: string;
  uf: string;
}

export type CepLookup = { status: "ok"; address: CepAddress } | { status: "notfound" } | { status: "unavailable" };

const cache = new Map<string, CepLookup>();

export async function lookupCep(digits: string): Promise<CepLookup> {
  const hit = cache.get(digits);
  if (hit) return hit;
  try {
    const res = await fetch(`https://viacep.com.br/ws/${digits}/json/`, { signal: AbortSignal.timeout(4000) });
    if (res.status === 400) return remember(digits, { status: "notfound" });
    if (!res.ok) return { status: "unavailable" };
    const d = (await res.json()) as { erro?: boolean | string; logradouro?: string; bairro?: string; localidade?: string; uf?: string };
    if (d.erro) return remember(digits, { status: "notfound" });
    return remember(digits, {
      status: "ok",
      address: { cep: digits, street: d.logradouro ?? "", district: d.bairro ?? "", city: d.localidade ?? "", uf: d.uf ?? "" },
    });
  } catch {
    return { status: "unavailable" }; // falha de rede não entra no cache
  }
}

function remember(digits: string, r: CepLookup) {
  cache.set(digits, r);
  return r;
}
