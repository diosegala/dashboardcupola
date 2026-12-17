// Lê um número digitado no jeito brasileiro: ponto separa milhar e vírgula separa os centavos.
// "150.582,50" = 150582.5 · "150.582" = 150582 · "2,5" = 2.5 · "2000" = 2000.
// Ponto que não separa milhar ("150.5825", "2.5") é ambíguo: volta null, para a tela pedir de novo
// em vez de gravar um valor mil vezes menor.
export function lerNumeroBr(texto: string): number | null {
  const t = texto.trim().replace(/\s|R\$/g, "");
  if (!t) return null;
  let normal: string;
  if (t.includes(",")) {
    // Vírgula no fim ("150,") é a pessoa ainda digitando os centavos: vale como inteiro.
    if (!/^\d{1,3}(\.\d{3})*,\d*$|^\d+,\d*$/.test(t)) return null;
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

// Máscara enquanto a pessoa digita: só números e uma vírgula; os pontos de milhar entram sozinhos e as casas
// depois da vírgula param no limite (2 em reais, 0 em contagens). "1505825" vira "1.505.825"; "150582,5" vira "150.582,5".
// Ponto digitado é ignorado (quem põe o ponto de milhar é a máscara); para centavos, vírgula.
export function mascaraNumeroBr(texto: string, casas = 2): string {
  const limpo = texto.replace(/[^\d,]/g, "");
  const i = limpo.indexOf(",");
  let inteiro = (i >= 0 ? limpo.slice(0, i) : limpo).replace(/,/g, "");
  const temVirgula = i >= 0 && casas > 0;
  const decimais = temVirgula ? limpo.slice(i + 1).replace(/,/g, "").slice(0, casas) : "";
  inteiro = inteiro.replace(/^0+(?=\d)/, "");
  if (!inteiro && temVirgula) inteiro = "0";
  const agrupado = inteiro.replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return temVirgula ? `${agrupado},${decimais}` : agrupado;
}

// Valor gravado mostrado no campo do jeito brasileiro, sem cortar casas (um valor gravado errado continua visível).
export function numeroParaCampo(n: unknown): string {
  if (n == null || n === "") return "";
  const [inteiro, dec] = String(Number(n)).split(".");
  const agrupado = inteiro.replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return dec ? `${agrupado},${dec}` : agrupado;
}
