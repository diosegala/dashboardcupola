import { batchCalendar } from "@/lib/batchCalendar";
import { useEffect, useState } from "react";
import { addWeeks, endOfMonth, endOfWeek, format, startOfMonth, startOfWeek } from "date-fns";
import { ptBR } from "date-fns/locale";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useTicketTypes } from "@/hooks/useTicketTypes";
import { useSponsorshipConfig } from "@/hooks/useSponsorship";
import type { GoalDef } from "@/lib/goalMetrics";
import { CANAIS, canalDaMeta } from "@/lib/salesChannel";
import { batchOf, batchOrder, lotesParaLista, PRE_VENDA } from "@/lib/batches";
import { cn } from "@/lib/utils";
import { casasDecimais, lerNumeroBr, mascaraNumeroBr, numeroParaCampo } from "@/lib/numeroBr";

export interface GoalEditorValues {
  target_value: number;
  period_start: string;
  period_end: string;
  ticket_type: string | null;
  quota_key: string | null;
  receipt_year: number | null;
}

interface GoalEditorProps {
  open: boolean;
  def: GoalDef | null;
  // Meta existente (para alterar) ou null (nova).
  goal: { target_value: number | string; period_start: string; period_end: string; ticket_type?: string | null; quota_key?: string | null; receipt_year?: number | null } | null;
  // Datas padrão de uma meta do evento: de hoje até o fim do evento.
  eventEnd: string;
  // Evento das metas, para listar as cotas de patrocínio.
  eventId?: string | null;
  saving?: boolean;
  onClose: () => void;
  onSave: (values: GoalEditorValues) => void;
}

const dia = (d: Date) => format(d, "yyyy-MM-dd");

// Atalhos de período para metas de marketing e do funil.
function atalhos() {
  const hoje = new Date();
  const semanas = [0, 1, 2, 3].map((i) => {
    const de = startOfWeek(addWeeks(hoje, i), { weekStartsOn: 4 });
    const ate = endOfWeek(addWeeks(hoje, i), { weekStartsOn: 4 });
    return { rotulo: `Semana ${format(de, "dd/MM")}–${format(ate, "dd/MM")}`, de: dia(de), ate: dia(ate) };
  });
  const meses = [0, 1, 2].map((i) => {
    const m = new Date(hoje.getFullYear(), hoje.getMonth() + i, 1);
    return { rotulo: format(m, "MMMM yyyy", { locale: ptBR }), de: dia(startOfMonth(m)), ate: dia(endOfMonth(m)) };
  });
  return [...semanas, ...meses];
}

// Editor de uma meta do catálogo: a métrica já vem escolhida, então só pede valor, datas e (se for o caso) o lote.
export function GoalEditor({ open, def, goal, eventEnd, eventId, saving, onClose, onSave }: GoalEditorProps) {
  const { data: lotes = [] } = useTicketTypes();
  const sponsorship = useSponsorshipConfig(open && def?.scope === "cota" ? eventId : null);
  const cotas = [...(sponsorship.data?.quotas ?? [])].sort((a, b) => a.order - b.order);
  const [cota, setCota] = useState<string | null>(null);
  const [ano, setAno] = useState("");
  const [valor, setValor] = useState("");
  const [de, setDe] = useState("");
  const [ate, setAte] = useState("");
  const [lote, setLote] = useState<string | null>(null);
  const porCanal = def?.scope === "canal";
  // Meta por canal vale para o lote inteiro (Lote 0, Lote 1...), não para um tipo de ingresso.
  // A lista de tipos de ingresso pode não trazer todos os lotes, então o calendário completo (Pré-venda e Lotes 0 a 8) entra sempre.
  const cadastrados = batchCalendar().map((c) => c.name);
  const calendario = [PRE_VENDA, ...(cadastrados.length ? cadastrados : Array.from({ length: 9 }, (_, i) => `Lote ${i}`))];
  const lotesDoCalendario = [...new Set([...calendario, ...(lotes.map(batchOf).filter(Boolean) as string[])])].sort((a, b) => batchOrder(a) - batchOrder(b));
  // Metas por lote (ingressos, receita, canal) usam o lote inteiro, igual aos cards do painel.
  // Diferente dos quadros, o planejamento precisa permitir metas para lotes que ainda não começaram.
  const opcoesLote = lotesParaLista(lotesDoCalendario, undefined, undefined, undefined, true);

  useEffect(() => {
    if (!open) return;
    setValor(goal ? numeroParaCampo(goal.target_value) : "");
    setDe(goal?.period_start ?? dia(new Date()));
    setAte(goal?.period_end ?? (def?.scope === "periodo" ? dia(endOfWeek(new Date(), { weekStartsOn: 4 })) : eventEnd));
    setLote(goal?.ticket_type ?? null);
    setCota(def?.scope === "canal" ? canalDaMeta(goal?.quota_key) : goal?.quota_key ?? null);
    setAno(goal?.receipt_year ? String(goal.receipt_year) : String(new Date().getFullYear()));
  }, [open, goal, def, eventEnd]);

  if (!def) return null;
  // Número no jeito brasileiro (150.582,50). Ponto ambíguo, centavos demais ou fração em contagem não passam:
  // a tela explica em vez de gravar um valor mil vezes menor.
  const lido = lerNumeroBr(valor);
  const numero = lido ?? NaN;
  const erroValor = !valor.trim()
    ? null
    : lido === null
      ? "Use ponto para milhar e vírgula para os centavos, como 150.582,50."
      : def.unit === "brl" && casasDecimais(valor) > 2
        ? "Valor em reais tem no máximo 2 casas depois da vírgula."
        : def.unit === "num" && !Number.isInteger(lido)
          ? "Esta meta é uma contagem: use um número inteiro."
          : lido <= 0
            ? "A meta precisa ser maior que zero."
            : null;
  const valorLido = lido !== null && !erroValor
    ? def.unit === "brl"
      ? lido.toLocaleString("pt-BR", { style: "currency", currency: "BRL" })
      : def.unit === "pct"
        ? `${lido.toLocaleString("pt-BR")}%`
        : lido.toLocaleString("pt-BR")
    : null;
  // Meta não passa do fim do evento (a de recebimento por ano é a exceção: parcelas caem depois).
  const depoisDoEvento = def.scope !== "ano" && !!eventEnd && !!ate && ate > eventEnd;
  const loteDatas = lote ? batchCalendar().find((c) => c.name === lote) : undefined;
  const foraDoLote = def.scope === "lote" && !!loteDatas?.start_date && !!loteDatas?.end_date && !!de && !!ate && (de < loteDatas.start_date || ate > loteDatas.end_date);
  const anoNum = Number(ano);
  const valido =
    !erroValor &&
    numero > 0 &&
    !!de &&
    !!ate &&
    ate >= de &&
    !depoisDoEvento &&
    !foraDoLote &&
    (def.scope !== "lote" || !!lote) &&
    (def.scope !== "cota" || !!cota) &&
    (!porCanal || (!!lote && CANAIS.some((c) => c === cota))) &&
    (def.scope !== "ano" || (Number.isInteger(anoNum) && anoNum >= 2000 && anoNum <= 2100));

  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="sm:max-w-[460px]">
        <DialogHeader>
          <DialogTitle>{goal ? "Alterar meta" : "Definir meta"}: {def.label}</DialogTitle>
          <DialogDescription>Aparece em: {def.where}</DialogDescription>
        </DialogHeader>

        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (valido)
              onSave({
                target_value: numero,
                period_start: de,
                period_end: ate,
                ticket_type: def.scope === "lote" || porCanal ? lote : null,
                quota_key: def.scope === "cota" ? cota : porCanal ? cota : null,
                receipt_year: def.scope === "ano" ? anoNum : null,
              });
          }}
        >
          {porCanal && (
            <div className="space-y-2">
              <Label>Canal</Label>
              <Select value={cota ?? ""} onValueChange={setCota}>
                <SelectTrigger id="meta-canal">
                  <SelectValue placeholder="Escolha o canal" />
                </SelectTrigger>
                <SelectContent>
                  {CANAIS.map((c) => (
                    <SelectItem key={c} value={c}>{c}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}

          {(def.scope === "lote" || porCanal) && (
            <div className="space-y-2">
              <Label>Lote</Label>
              <Select
                value={lote ?? ""}
                onValueChange={(l) => {
                  setLote(l);
                  // Meta do lote vale nas datas do lote cadastradas no evento.
                  const c = batchCalendar().find((x) => x.name === l);
                  if (def.scope === "lote" && c?.start_date && c?.end_date) { setDe(c.start_date); setAte(c.end_date); }
                }}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Escolha o lote" />
                </SelectTrigger>
                <SelectContent>
                  {opcoesLote.map((l) => (
                    <SelectItem key={l} value={l}>{l}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}

          {def.scope === "cota" && (
            <div className="space-y-2">
              <Label>Cota</Label>
              {cotas.length === 0 ? (
                <p className="text-xs text-muted-foreground">Este evento ainda não tem cotas. Cadastre em Configurações › Eventos › Patrocínio.</p>
              ) : (
                <Select value={cota ?? ""} onValueChange={setCota}>
                  <SelectTrigger>
                    <SelectValue placeholder="Escolha a cota" />
                  </SelectTrigger>
                  <SelectContent>
                    {cotas.map((q) => (
                      <SelectItem key={q.key} value={q.key}>{q.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            </div>
          )}

          {def.scope === "ano" && (
            <div className="space-y-2">
              <Label htmlFor="meta-ano">Ano do recebimento</Label>
              <Input id="meta-ano" inputMode="numeric" value={ano} onChange={(e) => setAno(e.target.value)} placeholder="Ex.: 2027" />
            </div>
          )}

          <div className="space-y-2">
            <Label htmlFor="meta-valor">Valor da meta</Label>
            <div className="relative">
              {def.unit === "brl" && <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-muted-foreground">R$</span>}
              <Input
                id="meta-valor"
                inputMode="decimal"
                value={valor}
                // Máscara ao digitar: pontos de milhar automáticos e casas limitadas (2 em reais e %, nenhuma em contagens).
                onChange={(e) => setValor(mascaraNumeroBr(e.target.value, def.unit === "num" ? 0 : 2))}
                placeholder={def.unit === "pct" ? "Ex.: 2,5" : def.unit === "brl" ? "Ex.: 500.000,00" : "Ex.: 2.000"}
                className={cn(def.unit === "brl" && "pl-10", def.unit === "pct" && "pr-9")}
                autoFocus
              />
              {def.unit === "pct" && <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-sm text-muted-foreground">%</span>}
            </div>
            {erroValor ? (
              <p className="text-xs text-destructive">{erroValor}</p>
            ) : valorLido ? (
              <p className="text-xs text-muted-foreground">Vai ser salvo como <b className="font-semibold text-foreground">{valorLido}</b>.</p>
            ) : null}
          </div>

          {def.scope === "periodo" && (
            <div className="space-y-2">
              <Label>Atalhos</Label>
              <div className="flex flex-wrap gap-1.5">
                {atalhos().map((a) => (
                  <button
                    key={a.rotulo}
                    type="button"
                    onClick={() => { setDe(a.de); setAte(a.ate); }}
                    className={cn(
                      "rounded-full border px-2.5 py-1 text-xs font-medium capitalize transition-colors",
                      de === a.de && ate === a.ate ? "border-foreground bg-foreground text-background" : "hover:bg-secondary",
                    )}
                  >
                    {a.rotulo}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Na meta por canal o lote já diz o período: as datas ficam no padrão e não aparecem. */}
          <div className={cn("grid grid-cols-2 gap-3", porCanal && "hidden")}>
            <div className="space-y-2">
              <Label htmlFor="meta-de">{def.scope === "periodo" ? "De" : "Vale de"}</Label>
              <Input id="meta-de" type="date" value={de} onChange={(e) => setDe(e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="meta-ate">Até</Label>
              <Input id="meta-ate" type="date" value={ate} onChange={(e) => setAte(e.target.value)} />
            </div>
          </div>
          {def.scope !== "periodo" && !porCanal && (
            <p className="-mt-2 text-xs text-muted-foreground">As datas servem para mostrar se o ritmo está bom; o padrão é de hoje até o fim do evento.</p>
          )}
          {ate && de && ate < de && <p className="text-xs text-destructive">A data final precisa ser depois da inicial.</p>}
          {depoisDoEvento && <p className="text-xs text-destructive">A meta termina depois do fim do evento ({eventEnd.split("-").reverse().join("/")}).</p>}
          {foraDoLote && loteDatas && (
            <p className="text-xs text-destructive">
              A meta do {lote} fica dentro das datas do lote: {loteDatas.start_date!.split("-").reverse().join("/")} a {loteDatas.end_date!.split("-").reverse().join("/")}.
            </p>
          )}

          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>Cancelar</Button>
            <Button type="submit" disabled={!valido || saving}>{saving ? "Salvando…" : "Salvar meta"}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
