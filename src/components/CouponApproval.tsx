import { useEffect, useState } from "react";
import { Bell, CheckCircle2, ChevronDown, Info, Loader2, TriangleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { useAuth } from "@/hooks/useAuth";
import { useCouponSuggestions } from "@/hooks/useCouponSuggestions";
import type { CouponPersonRow } from "@/hooks/useCouponPeople";
import { hojeBrasilia } from "@/lib/batchCalendar";
import { PRE_VENDA } from "@/lib/batches";
import { matchKey } from "@/lib/couponLink";
import { formatDiscount } from "@/lib/coupons";
import { traduzirErro } from "@/lib/mensagensErro";
import type { CouponSuggestion } from "@/lib/couponSuggestions";

type Sugestao = CouponSuggestion<CouponPersonRow>;
const ABERTO_EM = "cupola-cupons-aberto-em";
const brl = (n: number) => n.toLocaleString("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 });

// Sino e janela para administradores: cupom novo que parece ser da equipe espera a confirmação de um deles.
// A janela abre sozinha no máximo uma vez por dia (Brasília) para cada administrador, até alguém decidir; o sino fica.
// O dia fica guardado no navegador: em outro aparelho, a janela abre de novo.
export function CouponApproval() {
  const { user } = useAuth();
  const { checkedAt, ...cupons } = useCouponSuggestions();
  const [aberto, setAberto] = useState(false);
  const temCupom = cupons.suggestions.length > 0;
  const chave = `${ABERTO_EM}-${user?.id ?? ""}`;

  // checkedAt muda a cada leitura das vendas: painel aberto de um dia para o outro também mostra a janela.
  useEffect(() => {
    if (!temCupom) return;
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

  return (
    <>
      {temCupom && <CouponBell total={cupons.suggestions.length} onClick={() => setAberto(true)} />}
      {/* Montada só enquanto aberta: cada abertura começa com os cupons que ainda faltam decidir. */}
      {aberto && <CouponApprovalDialog {...cupons} onClose={() => setAberto(false)} />}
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

type Cupons = Omit<ReturnType<typeof useCouponSuggestions>, "checkedAt">;

// Andamento da decisão tomada nesta janela. person null = "Não é da equipe".
type Andamento =
  | { tipo: "salvando"; texto: string }
  | { tipo: "erro"; texto: string }
  | { tipo: "feito"; person: CouponPersonRow | null };

// Ganho por lote: "1 ingresso no Lote 1 e 2 ingressos no Lote 2".
const ingressos = (n: number) => `${n} ${n === 1 ? "ingresso" : "ingressos"}`;
const noLote = (b: string) => (b === PRE_VENDA ? `na ${b}` : `no ${b}`);
const ganho = (s: Sugestao) =>
  s.batches.map((b) => `${ingressos(b.quantity)} ${noLote(b.batch)}`).join(", ").replace(/, ([^,]*)$/, " e $1") || ingressos(s.quantity);

interface CartaoProps {
  s: Sugestao;
  // Toda a equipe com ficha de cupom, com ou sem login no painel.
  people: CouponPersonRow[];
  emails: Record<string, string>;
  andamento?: Andamento;
  onDecide: (person: CouponPersonRow | null) => void;
}

const Cabecalho = ({ s }: { s: Sugestao }) => (
  <div>
    <p className="break-all font-mono text-sm font-semibold">{s.code}</p>
    <p className="text-xs text-muted-foreground">
      {s.quantity} {s.quantity === 1 ? "ingresso vendido" : "ingressos vendidos"} · {brl(s.revenue)}
      {s.discount && <> · {formatDiscount(s.discount)} de desconto</>}
    </p>
  </div>
);

// Resultado gravado: fica no lugar do cartão até a janela fechar.
function CupomDecidido({ s, titulo, texto, onUndo }: { s: Sugestao; titulo: string; texto: string; onUndo?: () => void }) {
  const Icone = onUndo ? CheckCircle2 : Info;
  return (
    <li className="space-y-3 rounded-2xl border bg-muted p-4">
      <Cabecalho s={s} />
      <div role="status" className="flex items-start gap-2 text-sm">
        <Icone className={onUndo ? "mt-0.5 h-4 w-4 shrink-0 text-ok" : "mt-0.5 h-4 w-4 shrink-0"} />
        <div>
          <p className="font-semibold">{titulo}</p>
          <p className="text-muted-foreground">{texto}</p>
        </div>
      </div>
      {onUndo && <Button size="sm" variant="outline" onClick={onUndo}>Desfazer</Button>}
    </li>
  );
}

// Nome e, entre parênteses, os cupons em uso; sem cupom, o e-mail. Nem todo mundo tem login no painel.
const detalhe = (p: CouponPersonRow, emails: Record<string, string>) => p.codes.join(", ") || (p.userId && emails[p.userId]) || p.email || "";
function Pessoa({ p, emails }: { p: CouponPersonRow; emails: Record<string, string> }) {
  const d = detalhe(p, emails);
  return <><b>{p.name}</b>{d && <span className="break-words text-muted-foreground"> ({d})</span>}</>;
}

function ListaDePessoas({ people, emails, value, onChange, labelledBy, className }: { people: CouponPersonRow[]; emails: Record<string, string>; value: string; onChange: (id: string) => void; labelledBy: string; className?: string }) {
  return (
    <RadioGroup value={value} onValueChange={onChange} aria-labelledby={labelledBy} className={className}>
      {people.map((p) => (
        <label key={p.id} className="flex cursor-pointer items-start gap-3 rounded-xl border p-3 text-sm transition-colors hover:bg-muted has-[[data-state=checked]]:border-foreground has-[[data-state=checked]]:bg-muted">
          <RadioGroupItem value={p.id} className="mt-0.5 shrink-0 border-foreground text-foreground" />
          <span className="min-w-0"><Pessoa p={p} emails={emails} /></span>
        </label>
      ))}
    </RadioGroup>
  );
}

function CupomParaConfirmar({ s, people, emails, andamento, onDecide }: CartaoProps) {
  const saving = andamento?.tipo === "salvando";
  const unica = s.people.length === 1 ? s.people[0] : null;
  // "É de outra pessoa": troca a sugestão pela lista com toda a equipe.
  const [outra, setOutra] = useState(false);
  const [busca, setBusca] = useState("");
  const [escolhida, setEscolhida] = useState("");
  const trocar = (v: boolean) => {
    setOutra(v);
    setBusca("");
    setEscolhida("");
  };
  const termo = matchKey(busca);
  const achadas = people.filter((p) => !s.people.some((x) => x.id === p.id) && matchKey(`${p.name} ${p.codes.join(" ")} ${detalhe(p, emails)}`).includes(termo));
  // Na lista, só vale a escolha que está visível: a busca não pode esconder quem vai ser confirmado.
  const pessoa = outra ? achadas.find((p) => p.id === escolhida) ?? null : unica ?? s.people.find((p) => p.id === escolhida) ?? null;
  const titulo = `dono-${s.code}`;

  return (
    <li className="space-y-3 rounded-2xl border p-4">
      <Cabecalho s={s} />
      <fieldset disabled={saving} className="min-w-0 space-y-2">
        {outra ? (
          <>
            <p id={titulo} className="text-sm font-semibold">De quem é este cupom? Escolha na equipe:</p>
            <Input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar nome ou cupom" aria-label="Buscar nome ou cupom" autoFocus />
            <ListaDePessoas people={achadas} emails={emails} value={escolhida} onChange={setEscolhida} labelledBy={titulo} className="max-h-52 overflow-y-auto" />
            {!achadas.length && <p className="text-sm text-muted-foreground">Ninguém encontrado. Se a pessoa já tem login, inclua o cupom em Configurações › Usuários.</p>}
          </>
        ) : unica ? (
          <p className="text-sm">Este cupom é de <Pessoa p={unica} emails={emails} />?</p>
        ) : (
          <>
            <p id={titulo} className="text-sm font-semibold">De quem é este cupom? Escolha uma pessoa:</p>
            <ListaDePessoas people={s.people} emails={emails} value={escolhida} onChange={setEscolhida} labelledBy={titulo} />
          </>
        )}
      </fieldset>
      {pessoa && (
        <p className="text-sm">
          {pessoa.outsideRanking
            ? <>Ao confirmar, as vendas vão para os cupons de {pessoa.name}, que não participa do ranking.</>
            : <>Ao confirmar, {pessoa.name} ganha <b>{ganho(s)}</b> no ranking.</>}
        </p>
      )}
      {andamento?.tipo === "erro" && (
        <p role="alert" className="flex items-start gap-2 text-sm text-destructive">
          <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" /> {andamento.texto}
        </p>
      )}
      {saving ? (
        <p role="status" className="flex min-h-9 items-center gap-2 text-sm font-semibold"><Loader2 className="h-4 w-4 animate-spin" /> {andamento.texto}</p>
      ) : (
        <div className="flex flex-wrap gap-2">
          <Button size="sm" disabled={!pessoa} onClick={() => pessoa && onDecide(pessoa)}>{outra || !unica ? (pessoa ? `Confirmar ${pessoa.name}` : "Confirmar") : `Sim, é de ${unica.name}`}</Button>
          {outra ? (
            <Button size="sm" variant="outline" onClick={() => trocar(false)}>Voltar</Button>
          ) : (
            <>
              <Button size="sm" variant="outline" onClick={() => trocar(true)}>É de outra pessoa</Button>
              <Button size="sm" variant="outline" onClick={() => onDecide(null)}>Não é da equipe</Button>
            </>
          )}
        </div>
      )}
    </li>
  );
}

export function CouponApprovalDialog({ suggestions, people, emails, approve, dismiss, undo, decisionOf, onClose }: Cupons & { onClose: () => void }) {
  // Cupons vistos nesta abertura: o cartão decidido continua no lugar, com o resultado, em vez de sumir.
  const [vistos, setVistos] = useState<Sugestao[]>(suggestions);
  const [andamentos, setAndamentos] = useState<Record<string, Andamento | undefined>>({});
  useEffect(() => {
    setVistos((v) => [...v.map((x) => suggestions.find((s) => s.code === x.code) ?? x), ...suggestions.filter((s) => !v.some((x) => x.code === s.code))]);
  }, [suggestions]);

  const executar = async (code: string, texto: string, acao: () => Promise<unknown>, fim: Andamento | undefined) => {
    const marcar = (a: Andamento | undefined) => setAndamentos((m) => ({ ...m, [code]: a }));
    marcar({ tipo: "salvando", texto });
    try {
      await acao();
      marcar(fim);
    } catch (e) {
      marcar({ tipo: "erro", texto: traduzirErro(e) });
    }
  };
  const decidir = (s: Sugestao, person: CouponPersonRow | null) =>
    executar(s.code, "Salvando…", () => (person ? approve(s.code, person) : dismiss(s.code)), { tipo: "feito", person });
  const desfazer = (s: Sugestao, person: CouponPersonRow | null) => executar(s.code, "Desfazendo…", () => undo(s.code, person), undefined);

  const cartao = (s: Sugestao) => {
    const a = andamentos[s.code];
    if (a?.tipo === "feito") {
      const { person } = a;
      const texto = !person
        ? "As vendas ficam como estão e o aviso saiu para todos os administradores."
        : person.outsideRanking
          ? `As vendas já estão nos cupons de ${person.name}, que não participa do ranking.`
          : `${person.name} ganhou ${ganho(s)}. Já conta no ranking.`;
      return <CupomDecidido key={s.code} s={s} titulo={person ? `Confirmado: é de ${person.name}` : "Registrado: não é da equipe"} texto={texto} onUndo={() => desfazer(s, person)} />;
    }
    if (a?.tipo !== "salvando" && !suggestions.some((x) => x.code === s.code)) {
      const decisao = decisionOf(s.code);
      // Saiu sem decisão (venda cancelada ou troca de evento): não há o que mostrar.
      if (!decisao) return null;
      return (
        <CupomDecidido key={s.code} s={s} titulo={a?.tipo === "erro" ? "Sua última ação não foi salva" : "Outro administrador já resolveu"}
          texto={`${a?.tipo === "erro" ? `${a.texto} ` : ""}${decisao === "fora" ? "O cupom está marcado como não é da equipe." : `O cupom está confirmado para ${decisao.owner}.`}`} />
      );
    }
    return <CupomParaConfirmar key={s.code} s={s} people={people} emails={emails} andamento={a} onDecide={(p) => decidir(s, p)} />;
  };

  const faltam = suggestions.length;
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader className="text-left sm:text-left">
          <DialogTitle className="pr-6 leading-snug">{faltam ? "Há vendas fora do ranking da equipe" : "Tudo resolvido"}</DialogTitle>
          <DialogDescription>
            {!faltam
              ? "Nenhum cupom esperando confirmação."
              : `${faltam === 1 ? "Há 1 cupom que parece ser de alguém da equipe, mas não está" : `Há ${faltam} cupons que parecem ser de alguém da equipe, mas não estão`} no cadastro de ninguém. Até um administrador confirmar, quem vendeu não pontua.`}
          </DialogDescription>
        </DialogHeader>
        <ul className="space-y-3">
          {vistos.map(cartao)}
        </ul>
        <details className="group rounded-2xl bg-muted text-sm">
          <summary className="flex cursor-pointer list-none items-center justify-between gap-2 rounded-2xl p-4 font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring [&::-webkit-details-marker]:hidden">
            O que muda quando você confirma
            <ChevronDown className="h-4 w-4 shrink-0 transition-transform group-open:rotate-180" />
          </summary>
          <ul className="list-disc space-y-1 px-4 pb-4 pl-8 text-muted-foreground">
            <li><b className="text-foreground">Ranking:</b> a pessoa ganha os ingressos no lote em que foram vendidos. A posição dos colegas pode mudar, até em lote encerrado.</li>
            <li><b className="text-foreground">Vendas por canal:</b> o que estava em "Sem canal identificado" passa para a meta da Equipe CUPOLA.</li>
            <li><b className="text-foreground">Próximas vendas:</b> com este cupom, já contam sozinhas.</li>
            <li><b className="text-foreground">Não muda:</b> total de ingressos, receita e meta do evento.</li>
            <li><b className="text-foreground">Não é da equipe:</b> o aviso some para todos os administradores e as vendas ficam como estão.</li>
          </ul>
        </details>
        <DialogFooter>
          <Button variant={faltam ? "ghost" : "default"} onClick={onClose}>{faltam ? "Decidir depois" : "Fechar"}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
