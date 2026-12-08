import { useEffect, useState } from "react";
import { Bell, ChevronDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { useAuth } from "@/hooks/useAuth";
import { useCouponSuggestions } from "@/hooks/useCouponSuggestions";
import type { CouponPersonRow } from "@/hooks/useCouponPeople";
import { hojeBrasilia } from "@/lib/batchCalendar";
import { PRE_VENDA } from "@/lib/batches";
import { formatDiscount } from "@/lib/coupons";
import type { CouponSuggestion } from "@/lib/couponSuggestions";

type Sugestao = CouponSuggestion<CouponPersonRow>;
const ABERTO_EM = "cupola-cupons-aberto-em";
const brl = (n: number) => n.toLocaleString("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 });

// Sino e janela para administradores: cupom novo que parece ser da equipe espera a confirmação de um deles.
// A janela abre sozinha no máximo uma vez por dia (Brasília) para cada administrador, até alguém decidir; o sino fica.
// O dia fica guardado no navegador: em outro aparelho, a janela abre de novo.
export function CouponApproval() {
  const { user } = useAuth();
  const { suggestions, emails, approve, dismiss, checkedAt } = useCouponSuggestions();
  const [aberto, setAberto] = useState(false);
  const temCupom = suggestions.length > 0;
  const chave = `${ABERTO_EM}-${user?.id ?? ""}`;

  // checkedAt muda a cada leitura das vendas: painel aberto de um dia para o outro também mostra a janela.
  useEffect(() => {
    if (!temCupom) return setAberto(false);
    const hoje = hojeBrasilia();
    try {
      if (localStorage.getItem(chave) === hoje) return;
      localStorage.setItem(chave, hoje);
    } catch {
      // Sem armazenamento não há como lembrar o dia: fica só o sino, para não abrir a toda hora.
      return;
    }
    setAberto(true);
  }, [temCupom, chave, checkedAt]);

  if (!suggestions.length) return null;
  return (
    <>
      <CouponBell total={suggestions.length} onClick={() => setAberto(true)} />
      <CouponApprovalDialog open={aberto} onClose={() => setAberto(false)} suggestions={suggestions} emails={emails} saving={approve.isPending || dismiss.isPending} onApprove={(code, person) => approve.mutate({ code, person })} onDismiss={(code) => dismiss.mutate(code)} />
    </>
  );
}

export function CouponBell({ total, onClick }: { total: number; onClick: () => void }) {
  const texto = total === 1 ? "1 cupom para confirmar" : `${total} cupons para confirmar`;
  return (
    <Button variant="ghost" size="icon" onClick={onClick} title={texto} aria-label={texto} className="relative h-9 w-9">
      <Bell className="h-4 w-4" />
      <span className="absolute right-0.5 top-0.5 grid h-4 min-w-4 place-items-center rounded-full bg-primary px-1 text-[10px] font-semibold leading-none text-primary-foreground">{total}</span>
    </Button>
  );
}

interface DialogProps {
  open: boolean;
  onClose: () => void;
  suggestions: Sugestao[];
  // E-mail de cada conta do painel, pelo id.
  emails: Record<string, string>;
  saving: boolean;
  onApprove: (code: string, person: CouponPersonRow) => void;
  onDismiss: (code: string) => void;
}

// Ganho por lote: "1 venda no Lote 1 e 2 vendas no Lote 2".
const vendas = (n: number) => `${n} ${n === 1 ? "venda" : "vendas"}`;
const noLote = (b: string) => (b === PRE_VENDA ? `na ${b}` : `no ${b}`);
const ganho = (s: Sugestao) =>
  s.batches.map((b) => `${vendas(b.quantity)} ${noLote(b.batch)}`).join(", ").replace(/, ([^,]*)$/, " e $1") || vendas(s.quantity);

function CupomParaConfirmar({ s, emails, saving, onApprove, onDismiss }: Pick<DialogProps, "emails" | "saving" | "onApprove" | "onDismiss"> & { s: Sugestao }) {
  const unica = s.people.length === 1 ? s.people[0] : null;
  const [escolhida, setEscolhida] = useState("");
  const pessoa = unica ?? s.people.find((p) => p.id === escolhida) ?? null;
  const email = (p: CouponPersonRow) => (p.userId && emails[p.userId]) || p.email || null;
  const nome = (p: CouponPersonRow) => <><b>{p.name}</b>{email(p) && <span className="break-all text-muted-foreground"> ({email(p)})</span>}</>;
  const usa = (p: CouponPersonRow) => (p.codes.length ? `Já usa ${p.codes.join(", ")}` : "Sem cupom cadastrado");

  return (
    <li className="space-y-3 rounded-2xl border p-4">
      <div>
        <p className="break-all font-mono text-sm font-semibold">{s.code}</p>
        <p className="text-xs text-muted-foreground">
          {s.quantity} {s.quantity === 1 ? "ingresso vendido" : "ingressos vendidos"} · {brl(s.revenue)}
          {s.discount && <> · {formatDiscount(s.discount)} de desconto</>}
        </p>
      </div>
      {unica ? (
        <div className="text-sm">
          <p>Este cupom é de {nome(unica)}?</p>
          <p className="text-xs text-muted-foreground">{usa(unica)}</p>
        </div>
      ) : (
        <div className="space-y-2">
          <p id={`dono-${s.code}`} className="text-sm font-semibold">De quem é este cupom? Escolha uma pessoa:</p>
          <RadioGroup value={escolhida} onValueChange={setEscolhida} disabled={saving} aria-labelledby={`dono-${s.code}`}>
            {s.people.map((p) => (
              <label key={p.id} className="flex cursor-pointer items-start gap-3 rounded-xl border p-3 text-sm transition-colors hover:bg-muted has-[[data-state=checked]]:border-foreground has-[[data-state=checked]]:bg-muted">
                <RadioGroupItem value={p.id} className="mt-0.5 shrink-0 border-foreground text-foreground" />
                <span className="min-w-0">
                  {nome(p)}
                  <span className="block text-xs text-muted-foreground">{usa(p)}</span>
                </span>
              </label>
            ))}
          </RadioGroup>
        </div>
      )}
      {pessoa && (
        <p className="text-sm">
          {pessoa.outsideRanking
            ? <>Ao confirmar, as vendas vão para os cupons de {pessoa.name}, que não participa do ranking.</>
            : <>Ao confirmar, {pessoa.name} ganha <b>{ganho(s)}</b> no ranking.</>}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <Button size="sm" disabled={saving || !pessoa} onClick={() => pessoa && onApprove(s.code, pessoa)}>
          {unica ? `Sim, é de ${unica.name}` : "Confirmar"}
        </Button>
        <Button size="sm" variant="outline" disabled={saving} onClick={() => onDismiss(s.code)}>Não é da equipe</Button>
      </div>
    </li>
  );
}

export function CouponApprovalDialog({ open, onClose, suggestions, emails, saving, onApprove, onDismiss }: DialogProps) {
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader className="text-left sm:text-left">
          <DialogTitle className="pr-6 leading-snug">Há vendas fora do ranking da equipe</DialogTitle>
          <DialogDescription>
            {suggestions.length === 1 ? "Este cupom parece ser de alguém da equipe, mas não está" : "Estes cupons parecem ser de alguém da equipe, mas não estão"} no cadastro de ninguém. Até um administrador confirmar, quem vendeu não pontua.
          </DialogDescription>
        </DialogHeader>
        <ul className="space-y-3">
          {suggestions.map((s) => (
            <CupomParaConfirmar key={s.code} s={s} emails={emails} saving={saving} onApprove={onApprove} onDismiss={onDismiss} />
          ))}
        </ul>
        <details className="group rounded-2xl bg-muted text-sm">
          <summary className="flex cursor-pointer list-none items-center justify-between gap-2 rounded-2xl p-4 font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring [&::-webkit-details-marker]:hidden">
            O que muda quando você confirma
            <ChevronDown className="h-4 w-4 shrink-0 transition-transform group-open:rotate-180" />
          </summary>
          <ul className="list-disc space-y-1 px-4 pb-4 pl-8 text-muted-foreground">
            <li><b className="text-foreground">Ranking:</b> a pessoa ganha as vendas no lote em que aconteceram. A posição dos colegas pode mudar, até em lote encerrado.</li>
            <li><b className="text-foreground">Vendas por canal:</b> o que estava em "Sem canal identificado" passa para a meta da Equipe CUPOLA.</li>
            <li><b className="text-foreground">Próximas vendas:</b> com este cupom, já contam sozinhas.</li>
            <li><b className="text-foreground">Não muda:</b> total de ingressos, receita e meta do evento.</li>
            <li><b className="text-foreground">Não é da equipe:</b> o aviso some para todos os administradores e as vendas ficam como estão.</li>
          </ul>
        </details>
        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>Decidir depois</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
