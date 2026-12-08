import { useEffect, useState } from "react";
import { Bell } from "lucide-react";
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
  const texto = total === 1 ? "1 cupom para aprovar" : `${total} cupons para aprovar`;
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

export function CouponApprovalDialog({ open, onClose, suggestions, saving, onApprove }: DialogProps) {
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{suggestions.length === 1 ? "Este cupom é da equipe?" : "Estes cupons são da equipe?"}</DialogTitle>
          <DialogDescription>Ao aprovar, todas as vendas do cupom passam a contar para a pessoa, inclusive as antigas.</DialogDescription>
        </DialogHeader>
        <ul className="space-y-3">
          {suggestions.map((s) => (
            <li key={s.code} className="space-y-3 rounded-2xl border p-4">
              <div>
                <p className="break-all font-mono text-sm font-semibold">{s.code}</p>
                <p className="text-xs text-muted-foreground">
                  {s.discount && <>{formatDiscount(s.discount)} de desconto · </>}
                  {s.quantity} {s.quantity === 1 ? "ingresso" : "ingressos"} · {brl(s.revenue)}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                {s.people.map((p) => (
                  <Button key={p.id} size="sm" variant={s.people.length === 1 ? "default" : "outline"} disabled={saving} onClick={() => onApprove(s.code, p)}>
                    {s.people.length === 1 ? `Aprovar para ${p.name}` : p.name}
                    {p.outsideRanking && " (fora do ranking)"}
                  </Button>
                ))}
              </div>
            </li>
          ))}
        </ul>
        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>Decidir depois</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
