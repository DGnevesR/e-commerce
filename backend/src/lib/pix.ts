/**
 * PIX "copia e cola" no padrão BR Code (EMV MPM) do Banco Central, com CRC16-CCITT.
 * A chave é de EXEMPLO — trocar pela chave real e, em produção, usar o QR dinâmico
 * do gateway/PSP (com txid e webhook de confirmação).
 */
const tlv = (id: string, value: string) => `${id}${String(value.length).padStart(2, "0")}${value}`;

export function crc16(payload: string) {
  let crc = 0xffff;
  for (let i = 0; i < payload.length; i++) {
    crc ^= payload.charCodeAt(i) << 8;
    for (let b = 0; b < 8; b++) crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
  }
  return crc.toString(16).toUpperCase().padStart(4, "0");
}

const strip = (s: string, max: number) =>
  s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^A-Za-z0-9 ]/g, "")
    .toUpperCase()
    .slice(0, max);

export function pixPayload({ key, amount, merchant, city, txid }: { key: string; amount: number; merchant: string; city: string; txid: string }) {
  const account = tlv("00", "br.gov.bcb.pix") + tlv("01", key);
  const body =
    tlv("00", "01") +
    tlv("26", account) +
    tlv("52", "0000") +
    tlv("53", "986") +
    tlv("54", amount.toFixed(2)) +
    tlv("58", "BR") +
    tlv("59", strip(merchant, 25)) +
    tlv("60", strip(city, 15)) +
    tlv("62", tlv("05", strip(txid, 25).replace(/ /g, "")));
  const withCrcId = `${body}6304`;
  return withCrcId + crc16(withCrcId);
}
