// Lê um número digitado no jeito brasileiro: ponto separa milhar e vírgula separa os centavos.
// "150.582,50" = 150582.5 · "150.582" = 150582 · "2,5" = 2.5 · "2000" = 2000.
// Ponto que não separa milhar ("150.5825", "2.5") é ambíguo: volta null, para a tela pedir de novo
// em vez de gravar um valor mil vezes menor.
export function lerNumeroBr(texto: string): number | null {
  const t = texto.trim().replace(/\s|R\$/g, "");
  if (!t) return null;
  let normal: string;
  if (t.includes(",")) {
    if (!/^\d{1,3}(\.\d{3})*,\d+$|^\d+,\d+$/.test(t)) return null;
    normal = t.replace(/\./g, "").replace(",", ".");
  } else if (t.includes(".")) {
    if (!/^\d{1,3}(\.\d{3})+$/.test(t)) return null;
    normal = t.replace(/\./g, "");
  } else {
    if (!/^\d+$/.test(t)) return null;
    normal = t;
  }
  const n = Number(normal);
  return Number.isFinite(n) ? n : null;
}

// Casas depois da vírgula no que foi digitado.
export function casasDecimais(texto: string): number {
  const m = texto.trim().match(/,(\d+)$/);
  return m ? m[1].length : 0;
}
