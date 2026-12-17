import { describe, expect, it } from "vitest";
import { casasDecimais, lerNumeroBr } from "@/lib/numeroBr";

describe("número digitado no jeito brasileiro", () => {
  it("lê milhar e centavos", () => {
    expect(lerNumeroBr("150.582,50")).toBe(150582.5);
    expect(lerNumeroBr("150.582")).toBe(150582);
    expect(lerNumeroBr("1.229")).toBe(1229);
    expect(lerNumeroBr("2,5")).toBe(2.5);
    expect(lerNumeroBr("2000")).toBe(2000);
    expect(lerNumeroBr("R$ 1.000.000,00")).toBe(1000000);
  });
  it("recusa ponto ambíguo em vez de gravar valor mil vezes menor", () => {
    expect(lerNumeroBr("150.5825")).toBeNull();
    expect(lerNumeroBr("2.5")).toBeNull();
    expect(lerNumeroBr("1,2,3")).toBeNull();
    expect(lerNumeroBr("abc")).toBeNull();
  });
  it("conta casas decimais", () => {
    expect(casasDecimais("150,5825")).toBe(4);
    expect(casasDecimais("150.582,50")).toBe(2);
    expect(casasDecimais("2000")).toBe(0);
  });
});
