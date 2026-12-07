import { onlyDigits } from "./shipping";

const apply = (digits: string, pattern: string) => {
  let out = "";
  let i = 0;
  for (const ch of pattern) {
    if (i >= digits.length) break;
    out += ch === "0" ? digits[i++] : ch;
  }
  return out;
};

export const maskCep = (v: string) => apply(onlyDigits(v).slice(0, 8), "00000-000");
export const maskCpf = (v: string) => apply(onlyDigits(v).slice(0, 11), "000.000.000-00");
export const maskPhone = (v: string) => apply(onlyDigits(v).slice(0, 11), "(00) 00000-0000");
export const maskCard = (v: string) => apply(onlyDigits(v).slice(0, 16), "0000 0000 0000 0000");
export const maskExpiry = (v: string) => apply(onlyDigits(v).slice(0, 4), "00/00");
