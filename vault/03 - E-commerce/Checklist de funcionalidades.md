---
tags: [ecommerce, checklist]
atualizado: 2026-12-08
---

# Checklist de funcionalidades

Legenda: ✅ pronto · 🟡 funciona, mas com parte simulada · ⬜ falta

## Navegação e descoberta
- ✅ Barra de anúncios · ✅ Header com busca (sugestões + buscas recentes) · ✅ Mega menu
- ✅ Barra inferior no celular · ✅ Breadcrumbs · ✅ 404 · ✅ Transição entre páginas

## Home
- ✅ Hero com as peças do drop penduradas, balançando e trocando de cor
- ✅ Drop 001 · ✅ Categorias (só imagens de produto) · ✅ Baseado no seu gosto
- ✅ Chamada do provador 3D · ✅ Banners com recortes · ✅ Promoção relâmpago (coração e preço riscado/parcelas legíveis no fundo escuro)
- ✅ Teaser do próximo drop (peça coberta com brilho passando; título cabe na meia coluna) · ✅ Newsletter (grava na API) · ✅ Campos de e-mail com altura certa no celular
- ✅ Recortes do Drop 001 limpos: vão entre as pernas da calça transparente, sem halo claro na borda, sem cabide dentro das golas (capuz inteiro), borda da camisa sem escadinha

## Catálogo e produto
- ✅ Filtros/ordenação na URL · ✅ Carregar mais · ✅ Animação de entrada dos cards
- ✅ Troca de cor muda as fotos · ✅ Lupa na galeria · ✅ Tamanho sugerido pelo corpo
- ✅ Galeria com altura limitada à tela no desktop + vistas de detalhe · ✅ 2–4 fotos da mesma sessão (Unsplash, licença gratuita) em 17 produtos · ⬜ Fotos oficiais dos produtos (substituir as do Unsplash)
- ✅ Guia de medidas · 🟡 Frete por CEP (preços fixos) · ✅ SEO + JSON-LD
- ⬜ Avise-me de tamanho esgotado · ⬜ Avaliações escritas pelo cliente no site (API pronta)

## Provador virtual (Monte seu Look)
- ✅ Manequins 3D realistas (Human Base Meshes CC0, acabamento de manequim) · ✅ Altura e peso adaptam o corpo
- ✅ IMC, silhueta e medidas estimadas · ✅ Tamanho sugerido e caimento por tamanho
- ✅ 4 peças × 3–5 cores · ✅ Camadas (calça, camiseta/camisa, moletom)
- ✅ Medidas no manequim · ✅ Baixar imagem do look · ✅ Salvar look · ✅ Levar o look
- ✅ Provador rápido: modelos comprimidos (corpo 6,3 → 1,3 MB; roupa ~1,4 → 0,2 MB), corpo e peças baixam em paralelo, trocar cor/tamanho/peso/peça sem travar a página (nenhuma tarefa > 50 ms nos cliques medidos), desenho 3D só quando algo muda
- ⬜ Mais peças no provador (calçados/acessórios) · ✅ Roupas modeladas como moldes 3D (camiseta, camisa, moletom, calça) vestindo a foto do produto alinhada pelas costuras (costas sem estampa) · ✅ Ajuste em tempo real ao corpo: nunca atravessa a pele, tamanho menor cola e sobe na barriga, camadas não se cruzam · ✅ Caimento com folga mínima seguindo o contorno do corpo, calça na linha da cintura, capuz abaixado com volume (U arredondado nas costas), manga do moletom terminando no pulso, barra e punhos sem contorno claro da foto

## Compra
- ✅ Sacola (gaveta + página) · ✅ Peça se destaca da página e cai numa sacola 3D (Blender) com o logo no aviso (≤3 s) · ✅ Cupons
- ✅ CEP preenche o endereço (ViaCEP) · ✅ CPF e cartão (Luhn) validados
- ✅ Pedido criado na API com preço/estoque conferidos no servidor
- 🟡 PIX (BR Code válido, chave de exemplo) · 🟡 Boleto (exemplo) · 🟡 Cartão (aprovação simulada)
- ⬜ Gateway de pagamento real + webhook · ⬜ E-mail de confirmação

## Conta
- ✅ Cadastro/login reais (scrypt + cookie httpOnly) · ✅ Sacola e favoritos salvos na conta
- ✅ Meus pedidos · ⬜ Endereços salvos · ⬜ Rastreio · ⬜ Recuperar senha

## Qualidade
- ✅ Lint + build · ✅ 5 testes da API · ✅ Responsivo (375px testado) · ✅ Reduced motion
- ✅ Movimento estilo iOS (molas, toque, gaveta arrastável, deslizar para remover da sacola, avisos dispensáveis)
- ⬜ Testes E2E (Playwright) · ⬜ Painel administrativo

Relacionados: [[ADR-003 Backend]] · [[ADR-004 Provador virtual]] · [[Roadmap]]
