import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const pessoa = { id: "1", name: "Fabiana", codes: ["FABIANA5"], sellerNames: [], outsideRanking: false };
// Sem login no painel: também precisa aparecer na lista.
const isabelle = { ...pessoa, id: "2", name: "Isabelle", codes: ["ISABELLE5"], userId: null };
const semCupom = { ...pessoa, id: "3", name: "Bruno", codes: [], email: "bruno@exemplo.com" };
const cupom = { code: "FABIANA10", discount: "10.00%", quantity: 1, revenue: 900, batches: [{ batch: "Lote 2", quantity: 1 }], people: [pessoa] };
const estado = vi.hoisted(() => ({ suggestions: [] as unknown[], people: [] as unknown[], checkedAt: 0, user: "adm1", decisao: null as unknown, approve: vi.fn(), dismiss: vi.fn(), undo: vi.fn() }));
vi.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: { id: estado.user } }) }));
vi.mock("@/hooks/useCouponSuggestions", () => ({
  useCouponSuggestions: () => ({ suggestions: estado.suggestions, emails: {}, people: estado.people, checkedAt: estado.checkedAt, decisionOf: () => estado.decisao, approve: estado.approve, dismiss: estado.dismiss, undo: estado.undo }),
}));
import { CouponApproval } from "./CouponApproval";

const janela = () => screen.queryByRole("dialog");
const clicar = (nome: string) => fireEvent.click(screen.getByRole("button", { name: nome }));
beforeEach(() => {
  vi.useFakeTimers({ now: new Date("2026-12-08T15:00:00Z"), toFake: ["Date"] });
  localStorage.clear();
  Object.assign(estado, { suggestions: [cupom], people: [pessoa, isabelle, semCupom], checkedAt: 1, user: "adm1", decisao: null });
  estado.approve.mockReset().mockResolvedValue(undefined);
  estado.dismiss.mockReset().mockResolvedValue(undefined);
  estado.undo.mockReset().mockResolvedValue(undefined);
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

it("abre uma vez por dia para cada administrador, até alguém decidir", () => {
  const tela = render(<CouponApproval />);
  expect(janela()).not.toBeNull();
  clicar("Decidir depois");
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
});

it("fechar vale só para quem fechou", () => {
  render(<CouponApproval />).unmount();
  estado.user = "adm2";
  render(<CouponApproval />);
  expect(janela()).not.toBeNull();
});

it("só diz que confirmou depois de gravar, e o resultado fica na janela", async () => {
  let gravou = () => {};
  estado.approve.mockReturnValue(new Promise<void>((ok) => (gravou = ok)));
  const tela = render(<CouponApproval />);
  clicar("Sim, é de Fabiana");
  expect(screen.getByText("Salvando…")).toBeTruthy();
  expect(screen.queryByText("Confirmado: é de Fabiana")).toBeNull();

  estado.suggestions = [];
  estado.decisao = { owner: "Fabiana" };
  act(() => tela.rerender(<CouponApproval />));
  expect(screen.queryByText("Outro administrador já resolveu")).toBeNull();
  await act(async () => gravou());
  expect(screen.getByText("Confirmado: é de Fabiana")).toBeTruthy();
  expect(screen.getByText("Fabiana ganhou 1 ingresso no Lote 2. Já conta no ranking.")).toBeTruthy();
  expect(screen.getByText("Tudo resolvido")).toBeTruthy();
  expect(screen.queryByLabelText(/para confirmar/)).toBeNull();

  clicar("Desfazer");
  expect(estado.undo).toHaveBeenCalledWith("FABIANA10", pessoa);
});

it("recusa mostra o registro", async () => {
  render(<CouponApproval />);
  clicar("Não é da equipe");
  await waitFor(() => expect(screen.getByText("Registrado: não é da equipe")).toBeTruthy());
  expect(estado.dismiss).toHaveBeenCalledWith("FABIANA10");
});

it("falha ao gravar aparece no cartão e permite tentar de novo", async () => {
  estado.approve.mockRejectedValue(new Error("Failed to fetch"));
  render(<CouponApproval />);
  clicar("Sim, é de Fabiana");
  await waitFor(() => expect(screen.getByRole("alert").textContent).toContain("Sem conexão com o servidor"));
  expect(screen.queryByText("Confirmado: é de Fabiana")).toBeNull();
  expect(screen.getByRole("button", { name: "Sim, é de Fabiana" })).toBeTruthy();
});

it("outro administrador decidiu com a janela aberta: diz o que aconteceu", () => {
  const tela = render(<CouponApproval />);
  estado.suggestions = [];
  estado.decisao = { owner: "Fabiana" };
  act(() => tela.rerender(<CouponApproval />));
  expect(screen.getByText("Outro administrador já resolveu")).toBeTruthy();
  expect(screen.getByText("O cupom está confirmado para Fabiana.")).toBeTruthy();
});

it("é de outra pessoa: lista a equipe, inclusive quem não tem login", async () => {
  render(<CouponApproval />);
  clicar("É de outra pessoa");
  expect(screen.getAllByRole("radio")).toHaveLength(2);
  expect(screen.getByText("(ISABELLE5)")).toBeTruthy();
  expect(screen.getByText("(bruno@exemplo.com)")).toBeTruthy();
  expect((screen.getByRole("button", { name: "Confirmar" }) as HTMLButtonElement).disabled).toBe(true);
  fireEvent.change(screen.getByLabelText("Buscar nome ou cupom"), { target: { value: "isab" } });
  fireEvent.click(screen.getByRole("radio"));
  clicar("Confirmar Isabelle");
  await waitFor(() => expect(screen.getByText("Confirmado: é de Isabelle")).toBeTruthy());
  expect(estado.approve).toHaveBeenCalledWith("FABIANA10", isabelle);
});
