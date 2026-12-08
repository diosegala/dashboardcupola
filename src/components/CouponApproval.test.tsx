import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const pessoa = { id: "1", name: "Fabiana", codes: ["FABIANA5"], sellerNames: [], outsideRanking: false };
const cupom = { code: "FABIANA10", discount: "10.00%", quantity: 1, revenue: 900, batches: [{ batch: "Lote 2", quantity: 1 }], people: [pessoa] };
const estado = vi.hoisted(() => ({ suggestions: [] as unknown[], checkedAt: 0, user: "adm1", dismiss: vi.fn() }));
vi.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: { id: estado.user } }) }));
vi.mock("@/hooks/useCouponSuggestions", () => ({
  useCouponSuggestions: () => ({ suggestions: estado.suggestions, emails: {}, checkedAt: estado.checkedAt, approve: { isPending: false, mutate: vi.fn() }, dismiss: { isPending: false, mutate: estado.dismiss } }),
}));
import { CouponApproval } from "./CouponApproval";

const janela = () => screen.queryByRole("dialog");
beforeEach(() => {
  vi.useFakeTimers({ now: new Date("2026-12-08T15:00:00Z"), toFake: ["Date"] });
  localStorage.clear();
  Object.assign(estado, { suggestions: [cupom], checkedAt: 1, user: "adm1" });
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

it("abre uma vez por dia para cada administrador, até alguém confirmar", () => {
  const tela = render(<CouponApproval />);
  expect(janela()).not.toBeNull();
  fireEvent.click(screen.getByText("Decidir depois"));
  expect(janela()).toBeNull();
  expect(screen.getByLabelText("1 cupom para confirmar")).toBeTruthy();

  // Mesmo dia: nem recarregando, nem com outro cupom novo.
  tela.unmount();
  estado.suggestions = [cupom, { ...cupom, code: "FABIANA15" }];
  const outra = render(<CouponApproval />);
  expect(janela()).toBeNull();

  // Dia seguinte em Brasília, com o painel ainda aberto.
  vi.setSystemTime(new Date("2026-12-09T03:30:00Z"));
  estado.checkedAt = 2;
  act(() => outra.rerender(<CouponApproval />));
  expect(janela()).not.toBeNull();

  // Outro administrador confirmou: janela e sino somem.
  estado.suggestions = [];
  act(() => outra.rerender(<CouponApproval />));
  expect(janela()).toBeNull();
  expect(screen.queryByLabelText(/para confirmar/)).toBeNull();
});

it("Não é da equipe envia o código recusado", () => {
  render(<CouponApproval />);
  fireEvent.click(screen.getByRole("button", { name: "Não é da equipe" }));
  expect(estado.dismiss).toHaveBeenCalledWith("FABIANA10");
});

it("fechar vale só para quem fechou", () => {
  render(<CouponApproval />).unmount();
  estado.user = "adm2";
  render(<CouponApproval />);
  expect(janela()).not.toBeNull();
});
