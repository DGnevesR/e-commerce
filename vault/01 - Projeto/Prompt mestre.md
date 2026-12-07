---
tags: [prompt, projeto]
atualizado: 2026-12-07
---

# Prompt mestre — Frontend do e-commerce

> [!info] Como usar
> Este é o prompt "oficial" do projeto. Cole no Claude Code (ou peça "leia `vault/01 - Projeto/Prompt mestre.md` e siga") quando for começar ou refazer o frontend. Para tarefas menores, use os modelos de [[Como pedir tarefas]].

## O prompt original (antes)

> Quero criar um site de venda de roupas. Ele deve ter uma HomePage com um catálogo de itens geral, uma barra horizontal com uma classificação, masculina, feminina, esportiva, etc… No header deve ter a logo, uma barra de pesquisa, carrinho, favoritos, perfil. Abaixo recomendações: Categorias, Baseado em seus gostos, Promoções, etc…

**O que faltava:** stack técnica, direção visual, lista de páginas, regras de negócio brasileiras (PIX, parcelamento, frete por CEP), dados de exemplo, critérios de pronto, o que NÃO fazer agora (backend) e como validar o resultado.

---

## O prompt melhorado (depois)

```markdown
# Papel
Você é um(a) engenheiro(a) frontend sênior especializado(a) em e-commerce de moda
e em design de interfaces. Trabalhe com autonomia: tome decisões sensatas sem me
perguntar o óbvio e me diga no final o que você decidiu.

# Contexto
Somos uma dupla (Davi e Agnes) montando uma loja virtual de roupas para o público
brasileiro (pt-BR, R$). Nesta fase faremos SÓ o frontend, com dados mockados.
O backend (API, banco, login real, pagamento real) vem depois — então organize os
dados e tipos para que trocar o mock por uma API seja simples.

# Objetivo
Construir um e-commerce de roupas com cara de marca de verdade, pronto para
apresentar: rápido, responsivo (mobile-first — a maior parte do tráfego de moda é
celular), acessível e com todos os fluxos de compra navegáveis.

# Stack (obrigatória)
- Next.js (App Router) + TypeScript + Tailwind CSS v4, na pasta `frontend/`
- Estado do cliente com Zustand + persistência em localStorage
  (carrinho, favoritos, vistos recentemente, interesses, looks salvos)
- Ícones: lucide-react. Fontes via next/font. Imagens via next/image.
- Sem bibliotecas de componentes prontas (sem MUI/Chakra): componentes próprios.
- Dados mockados em `frontend/src/data/*.ts`, tipados em `frontend/src/lib/types.ts`.

# Direção visual (baseada nas nossas referências — ver vault/02 - Design)
Streetwear editorial monocromático:
- Fundo cinza claro de estúdio, cartões de produto em cinza "estúdio" com a peça
  centralizada (como produto fotografado flutuando), preto quase puro, branco.
- UM acento: vermelho vivo, usado só em promoções/descontos e alertas.
- Tipografia: títulos em sans pesada e EXPANDIDA, caixa alta (estilo "THE NEW ERA");
  texto de interface em sans neutra; detalhes técnicos em monospace
  ("DROP 001", SKU, contadores, código de cupom).
- Botões principais em pílula preta; ícones finos; bordas de 1px; muito respiro.
- Fotos editoriais (hero, banners) em preto e branco; fotos de produto em cor.
- Micro-interações discretas: troca de foto no hover, coração animado, gaveta do
  carrinho deslizando. Respeite `prefers-reduced-motion`.
- Todas as cores e fontes vêm de tokens (`@theme` do Tailwind). Nada de cor solta.
- Evite a "cara de IA": nada de gradiente roxo-azul, emoji como ícone, cartão dentro
  de cartão, números/depoimentos inventados de marketing.

# Estrutura global
1. Barra de anúncios rotativa: frete grátis acima de R$ 299, 10x sem juros,
   5% OFF no PIX, primeira troca grátis em 30 dias.
2. Header fixo: logo | busca com sugestões ao digitar (produtos, categorias,
   buscas recentes) | favoritos (contador) | conta | carrinho (contador → abre gaveta).
3. Barra horizontal de categorias (rolável no celular), com mega menu no desktop:
   Novidades, Masculino, Feminino, Esportivo, Infantil, Calçados, Acessórios,
   Monte seu Look, Promoções (em vermelho).
4. Rodapé completo: institucional, ajuda (trocas, rastreio, FAQ, guia de medidas),
   formas de pagamento, redes sociais, newsletter, CNPJ/endereço de exemplo.
5. No celular: barra de navegação inferior (Início, Buscar, Favoritos, Sacola, Conta).

# Páginas
## Home `/`
Hero em carrossel (2–3 slides, pausa ao passar o mouse) → faixa de benefícios →
"Compre por categoria" (tiles com foto) → "Baseado no seu gosto" (recomendação a
partir de favoritos, vistos e carrinho; sem histórico, mostrar mais vendidos) →
"Promoção relâmpago" com contagem regressiva → banners (Novos drops / Essenciais /
Até 50% OFF) → "Mais vendidos" → teaser de próximo drop ("EM BREVE" + avise-me) →
"Novidades" → lookbook (#nossaloja) → newsletter (10% na primeira compra).

## Catálogo `/categoria/[slug]` e busca `/busca?q=`
Breadcrumb, título, contagem de resultados. Filtros: tipo de peça, tamanho, cor,
faixa de preço, só promoções. Ordenação: relevância, novidades, mais vendidos,
menor preço, maior preço, maior desconto. Chips de filtros ativos com "limpar".
Filtros numa gaveta no celular. Filtros e ordenação refletidos na URL
(compartilhável). "Carregar mais". Estado vazio útil (sugestões).

## Produto `/produto/[slug]`
Galeria (miniaturas no desktop, deslizar no celular), nome, SKU, avaliação,
preço (de/por, % OFF), parcelamento "10x de R$ X sem juros" (parcela mínima R$ 30),
preço no PIX, cores (swatches), tamanhos (esgotados desabilitados, "últimas
unidades"), guia de medidas (modal com tabela), quantidade, adicionar à sacola,
favoritar, calculadora de frete por CEP (mock), acordeões (descrição, composição e
cuidados, trocas e devoluções), "Complete o look", avaliações, vistos recentemente.
Metadados de SEO e JSON-LD de Product.

## Sacola `/carrinho` + gaveta lateral
Itens com foto, cor, tamanho, quantidade, remover, mover para favoritos; barra de
progresso do frete grátis; cupom (BEMVINDO10, DROP15, FRETEGRATIS); frete por CEP;
resumo (subtotal, descontos, frete, total, total no PIX); recomendações.

## Checkout `/checkout` (simulado)
Etapas: identificação → entrega → pagamento, numa página só. Máscaras de CPF, CEP e
telefone. Frete (PAC, SEDEX, retirar na loja). Pagamento: PIX (5% OFF, QR de
exemplo), cartão (parcelas), boleto. Ao finalizar: tela de pedido confirmado com
número do pedido. Nada é enviado a lugar nenhum.

## Monte seu Look `/monte-seu-look` (diferencial)
Inspirado no "Create an outfit": grade de peças com busca à esquerda e um
"provador" à direita com as peças escolhidas empilhadas sobre um pedestal;
um item por camada (parte de cima, de baixo, terceira peça, calçado, acessório);
total do look; salvar look; adicionar o look inteiro à sacola.

## Também
Favoritos `/favoritos`, Conta `/conta` (entrar/criar conta simulados, meus pedidos
vazio), página 404 com cara da marca.

# Dados mockados
~50 produtos em 6 categorias (masculino, feminino, esportivo, infantil, calçados,
acessórios) com: id, slug, nome, categoria, tipo, preço, preço "de", cores
(nome + hex), tamanhos com estoque, imagens, selos (novo, promoção, últimas
unidades), nota, nº de avaliações, vendidos, data de lançamento, descrição,
composição, cuidados, tags. Imagens: fotos do Unsplash como substitutas
(serão trocadas pelas fotos reais da marca).

# Regras de negócio (Brasil)
- Moeda BRL formatada com Intl (pt-BR). Parcelamento em até 10x sem juros,
  parcela mínima R$ 30. PIX com 5% de desconto.
- Frete grátis (PAC) acima de R$ 299. Prazo em dias úteis.
- Tamanhos: PP, P, M, G, GG (roupas); 34–44 (calçados); U (acessórios);
  2–10 anos (infantil).

# Qualidade (critérios de pronto)
- `npm run build` e `npm run lint` sem erros.
- Funciona de 360px a 1920px sem rolagem horizontal; container com largura máxima.
- Acessibilidade: HTML semântico, link "pular para o conteúdo", foco visível em
  tudo, gavetas/modais fecham com Esc, textos alternativos, contraste AA.
- Desempenho: imagens com `sizes` corretos, lazy-loading abaixo da dobra,
  componentes de servidor por padrão e "use client" só onde há interação.
- Sem erros no console. Sem hidratação quebrada (contadores só após montar).
- Código em inglês, textos da interface em português.

# Fora do escopo agora
Backend, autenticação real, pagamento real, painel administrativo, e-mails.

# Como trabalhar
1. Leia o CLAUDE.md e as notas do vault antes de começar.
2. Monte o plano (tokens → layout global → componentes base → páginas).
3. Construa, rode o servidor e confira cada página no navegador (desktop e celular).
4. Ao terminar, atualize o vault (Checklist de funcionalidades, Diário) e
   me diga o que ficou pronto, o que é simulado e o que falta.
```

## Por que ficou melhor
- **Papel + contexto + objetivo** dizem *para quem* e *para quê*, então o Claude decide melhor sozinho.
- **Stack fixa** evita que cada sessão escolha uma tecnologia diferente.
- **Direção visual concreta** (tokens, fontes, acento único) em vez de "bonito e moderno".
- **Páginas e seções em ordem** viram um checklist verificável.
- **Regras brasileiras** (PIX, parcelas, CEP) que o Claude não adivinharia.
- **Critérios de pronto** permitem conferir o resultado de forma objetiva.
- **Fora do escopo** impede que ele comece o backend antes da hora.

Relacionados: [[Visão do projeto]] · [[Design system]] · [[Checklist de funcionalidades]] · [[Regras de negócio]]
