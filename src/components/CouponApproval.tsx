import { useEffect, useState } from "react";
import { Bell, ChevronDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useCouponSuggestions } from "@/hooks/useCouponSuggestions";
import type { CouponPersonRow } from "@/hooks/useCouponPeople";
import { formatDiscount } from "@/lib/coupons";
import type { CouponSuggestion } from "@/lib/couponSuggestions";

type Sugestao = CouponSuggestion<CouponPersonRow>;
const VISTOS = "cupola-cupons-vistos";
const brl = (n: number) => n.toLocaleString("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 });

function lerVistos(): string[] {
  try {
    return JSON.parse(localStorage.getItem(VISTOS) ?? "[]");
  } catch {
    return [];
  }
}

// Sino e janela para administradores: cupom novo que parece ser da equipe espera a aprovação de um deles.
// A janela abre sozinha uma vez por cupom; o sino fica até alguém aprovar.
export function CouponApproval() {
  const { suggestions, approve } = useCouponSuggestions();
  const [aberto, setAberto] = useState(false);
  const codigos = suggestions.map((s) => s.code).join(",");

  useEffect(() => {
    if (!codigos) return setAberto(false);
    const vistos = lerVistos();
    if (codigos.split(",").some((c) => !vistos.includes(c))) setAberto(true);
  }, [codigos]);

  const fechar = () => {
    setAberto(false);
    try {
      localStorage.setItem(VISTOS, JSON.stringify([...new Set([...lerVistos(), ...suggestions.map((s) => s.code)])]));
    } catch {
      /* sem armazenamento: a janela volta a abrir na próxima visita */
    }
  };

  if (!suggestions.length) return null;
  return (
    <>
      <CouponBell total={suggestions.length} onClick={() => setAberto(true)} />
      <CouponApprovalDialog open={aberto} onClose={fechar} suggestions={suggestions} saving={approve.isPending} onApprove={(code, person) => approve.mutate({ code, person })} />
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
  saving: boolean;
  onApprove: (code: string, person: CouponPersonRow) => void;
}

const porLote = (s: Sugestao) => s.batches.map((b) => `+${b.quantity} no ${b.batch}`).join(", ").replace(/no Pré-venda/g, "na Pré-venda");

export function CouponApprovalDialog({ open, onClose, suggestions, saving, onApprove }: DialogProps) {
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
          {suggestions.map((s) => {
            const unica = s.people.length === 1 ? s.people[0] : null;
            return (
              <li key={s.code} className="space-y-3 rounded-2xl border p-4">
                <div>
                  <p className="break-all font-mono text-sm font-semibold">{s.code}</p>
                  <p className="text-xs text-muted-foreground">
                    {s.quantity} {s.quantity === 1 ? "ingresso vendido" : "ingressos vendidos"} · {brl(s.revenue)}
                    {s.discount && <> · {formatDiscount(s.discount)} de desconto</>}
                  </p>
                </div>
                <p className="text-sm">
                  {unica ? <>Parece ser de <b>{unica.name}</b>{unica.codes[0] && <>, que já usa {unica.codes[0]}</>}.</> : "Mais de uma pessoa tem esse nome. De quem é o cupom?"}
                  {s.batches.length > 0 && !unica?.outsideRanking && <> No ranking: <b>{porLote(s)}</b>.</>}
                  {unica?.outsideRanking && " Esta pessoa está fora do ranking: a venda só entra na linha de cupons dela."}
                </p>
                <div className="flex flex-wrap gap-2">
                  {s.people.map((p) => (
                    <Button key={p.id} size="sm" variant={unica ? "default" : "outline"} disabled={saving} onClick={() => onApprove(s.code, p)} className="h-auto min-h-9 whitespace-normal text-left">
                      {unica ? `Sim, é de ${p.name}` : `${p.name}${p.codes[0] ? ` · ${p.codes[0]}` : ""}${p.outsideRanking ? " (não pontua)" : ""}`}
                    </Button>
                  ))}
                </div>
              </li>
            );
          })}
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
          </ul>
        </details>
        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>Decidir depois</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
