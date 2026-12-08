// Prévia da máscara de roupas (para calibrar os recortes).
// Uso: node garments/inspect.mjs <saida.png> [passo]
import { fileURLToPath } from "node:url";
import { blurredRGB, foregroundByGrowth, saveMaskPreview } from "./lib.mjs";

const [out, step = "7"] = process.argv.slice(2);
const img = await blurredRGB(fileURLToPath(new URL("./source/rack.webp", import.meta.url)));
// Começa abaixo da arara (y=452) para o cano não dividir o fundo.
const fg = foregroundByGrowth(img, { step: Number(step), rows: [452, 1075] });
await saveMaskPreview(fg, img.w, img.h, out, 0.5);
console.log("ok");
