// Junta as prévias recortadas lado a lado (fundo branco) para conferir.
import sharp from "sharp";
const [dir, out, ...ids] = process.argv.slice(2);
const imgs = await Promise.all(ids.map(async (id) => {
  const b = await sharp(`${dir}/cut-${id}.png`).resize({ height: 560 }).toBuffer();
  return { b, w: (await sharp(b).metadata()).width };
}));
let x = 20;
const comp = imgs.map((i) => { const c = { input: i.b, left: x, top: 20 }; x += i.w + 20; return c; });
await sharp({ create: { width: x, height: 600, channels: 3, background: "#ffffff" } }).composite(comp).png().toFile(out);
