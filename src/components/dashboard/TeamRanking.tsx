import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { TooltipPortal } from "@radix-ui/react-tooltip";
import { subDays } from "date-fns";
import { ChevronDown, ChevronLeft, ChevronRight, Flame, Trophy, UsersRound } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { InfoTip } from "@/components/InfoTip";
import type { Ticket } from "@/hooks/useCommercialMetrics";
import { isOutsideRanking, getCouponPeople, outsideTeamBySeller, parseCoupon, personBySeller, teamMemberName } from "@/lib/coupons";
import { couponForSeller } from "@/lib/invoicedTickets";
import { foraDoRankingPorNegocio } from "@/lib/channelDeals";
import { PRE_VENDA, batchOf, batchOrder, lotesParaLista } from "@/lib/batches";
import { batchCalendar, hojeBrasilia, loteVigente, type BatchDates } from "@/lib/batchCalendar";
import { cn } from "@/lib/utils";

const int = (n: number) => Math.round(n).toLocaleString("pt-BR");
const sem = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

interface Vendedor {
  nome: string;
  cupons: string[];
  // Ingressos vendidos: uma compra com 2 ingressos conta 2.
  vendas: number;
  receita: number;
  // Momento da última venda no lote: quando a pessoa chegou à quantidade atual.
  ultima: number;
  // Vendas dos últimos 7 dias, para comparar o ritmo.
  recentes: number;
}

interface Campeao {
  nome: string;
  cupons: string[];
  // Lotes vencidos, do mais recente para o mais antigo.
  lotes: string[];
}

export interface TeamRankingData {
  lotes: { lote: string; ranking: Vendedor[] }[];
  loteAtual: string | null;
  // Hall da fama: quem já venceu lote encerrado, de quem venceu mais para quem venceu menos.
  campeoes: Campeao[];
}

// Aparece junto dos cupons da pessoa quando ela tem venda faturada no Pipedrive.
export const FATURADO_LABEL = "Faturado interno";

type Placar = Pick<Vendedor, "vendas" | "receita" | "ultima">;

// Ordem do ranking: mais ingressos; no empate, maior valor vendido; persistindo, quem chegou antes àquela quantidade.
// O valor é comparado em centavos, porque a soma dos ingressos pode trazer diferença de arredondamento.
const centavos = (v: Placar) => Math.round(v.receita * 100);
export const compararPlacar = (a: Placar, b: Placar) => b.vendas - a.vendas || centavos(b) - centavos(a) || a.ultima - b.ultima;

// Só divide a colocação quem empata em tudo: ingressos, valor e momento.
export const posicaoDe = <T extends Placar>(ranking: T[], v: T) => 1 + ranking.filter((x) => compararPlacar(x, v) < 0).length;

// Ranking da equipe por lote, a partir das vendas pagantes. O lote atual é o da venda mais recente do evento.
export function buildTeamRanking(paying: Ticket[], extraCoupons: string[] = [], calendario: BatchDates[] = batchCalendar()): TeamRankingData {
  const porLote = new Map<string, Map<string, Vendedor>>();
  const limiteRecente = subDays(new Date(), 7).toISOString();
  let ultimaVenda = "";
  let loteAtual: string | null = null;

  // O vendedor do faturado entra no nome do cupom dele: "ISABELLE SALDANHA" → ISABELLE5, "Suelen Moreira" → SUELLEN5,
  // "Aline Borges" → ALINEB5. Os cupons vêm das vendas da Sympla e dos cadastrados em Configurações.
  const cuponsEquipe = [...new Set([...extraCoupons, ...getCouponPeople().filter((x) => !x.outsideRanking).flatMap((x) => x.codes.slice(0, 1)), ...paying.map((t) => parseCoupon(t.coupon_code)).filter((c) => c?.group === "equipe").map((c) => c!.code)])];
  const nomeDoFaturado = (t: Ticket) => {
    // Vendedor cadastrado em Configurações › Cupons e vendedores vale antes da adivinhação pelo nome.
    const cupom = personBySeller(t.seller ?? t.seller_name)?.codes[0] ?? (couponForSeller(t.seller, cuponsEquipe) ?? couponForSeller(t.seller_name, cuponsEquipe));
    return { nome: cupom ? teamMemberName(cupom) : (t.seller_name as string), cupom };
  };

  paying.forEach((t) => {
    const lote = batchOf(t.ticket_type);
    if (!lote) return;
    if ((t.sold_at ?? "") >= ultimaVenda) {
      ultimaVenda = t.sold_at ?? "";
      loteAtual = lote;
    }
    // Quem vendeu: o cupom da equipe na Sympla ou, no faturado interno, o "ID da fonte do canal" do negócio no Pipedrive.
    // Os dois caminhos usam o primeiro nome, então o faturado da Suelen soma no mesmo total do cupom SUELEN5.
    const c = parseCoupon(t.coupon_code);
    const faturado = t.source === "pipedrive";
    if (faturado ? !t.seller_name : c?.group !== "equipe") return;
    // Negócio institucional (ex.: Associações e Redes): conta no evento, não no ranking.
    if (foraDoRankingPorNegocio(t)) return;
    // Marcado como fora do ranking em Configurações (ex.: Leticia B): segue na Equipe CUPOLA, mas não pontua.
    if (faturado ? outsideTeamBySeller(t.seller ?? t.seller_name) : isOutsideRanking(c!.code)) return;
    const doFaturado = faturado ? nomeDoFaturado(t) : null;
    const nome = doFaturado ? doFaturado.nome : teamMemberName(c!.code);
    const marca = faturado ? FATURADO_LABEL : c!.code;
    const pessoas = porLote.get(lote) ?? new Map<string, Vendedor>();
    const v = pessoas.get(nome) ?? { nome, cupons: [], vendas: 0, receita: 0, ultima: 0, recentes: 0 };
    if (!v.cupons.includes(marca)) v.cupons.push(marca);
    if (doFaturado?.cupom && !v.cupons.includes(doFaturado.cupom)) v.cupons.push(doFaturado.cupom);
    v.vendas += t.quantity || 0;
    v.receita += Number(t.total_price || 0);
    v.ultima = Math.max(v.ultima, Date.parse(t.sold_at ?? "") || 0);
    if ((t.sold_at ?? "") >= limiteRecente) v.recentes += t.quantity || 0;
    pessoas.set(nome, v);
    porLote.set(lote, pessoas);
  });

  // Com datas cadastradas em Configurações › Lotes, o lote atual é o do calendário (troca à meia-noite de Brasília),
  // mesmo antes da primeira venda dele. Sem calendário, segue o lote da venda mais recente.
  const doCalendario = loteVigente(calendario).lote;
  if (doCalendario) {
    const cadastro = calendario.find((l) => l.name === doCalendario);
    // Entre lotes, loteVigente aponta o próximo; ele só entra na lista no dia de início.
    loteAtual = !cadastro?.start_date || cadastro.start_date <= hojeBrasilia() ? doCalendario : null;
  }
  if (loteAtual && !porLote.has(loteAtual)) porLote.set(loteAtual, new Map());
  const ordem = lotesParaLista(Array.from(porLote.keys()), loteAtual, calendario);
  const lotes = ordem.map((lote) => {
    const pessoas = porLote.get(lote) ?? new Map<string, Vendedor>();
    return {
      lote,
      ranking: Array.from(pessoas.values())
        .filter((v) => v.vendas > 0)
        .sort((a, b) => compararPlacar(a, b) || a.nome.localeCompare(b.nome)),
    };
  });

  // Campeões: quem liderou cada lote já encerrado (empate em ingressos segue o desempate do ranking).
  const map = new Map<string, Campeao>();
  [...lotes]
    .sort((a, b) => batchOrder(b.lote) - batchOrder(a.lote))
    .filter((l) => l.lote !== loteAtual && l.ranking.length > 0)
    .forEach((l) => {
      l.ranking
        .filter((v) => posicaoDe(l.ranking, v) === 1)
        .forEach((v) => {
          const c = map.get(v.nome) ?? { nome: v.nome, cupons: [], lotes: [] };
          v.cupons.forEach((code) => !c.cupons.includes(code) && c.cupons.push(code));
          c.lotes.push(l.lote);
          map.set(v.nome, c);
        });
    });
  // Mesma quantidade de lotes: quem venceu o mais recente aparece primeiro.
  const campeoes = Array.from(map.values()).sort((a, b) => b.lotes.length - a.lotes.length || batchOrder(b.lotes[0]) - batchOrder(a.lotes[0]) || a.nome.localeCompare(b.nome));

  return { lotes, loteAtual, campeoes };
}

// Quem é a pessoa logada no ranking: pelo cupom cadastrado; sem cadastro, pelo primeiro nome (se só um cupom bater).
export function findMe(data: TeamRankingData, meusCupons: string[], nomePerfil: string | null | undefined) {
  const pessoas = new Map<string, string[]>();
  data.lotes.forEach((l) => l.ranking.forEach((v) => pessoas.set(v.nome, [...new Set([...(pessoas.get(v.nome) ?? []), ...v.cupons])])));
  if (meusCupons.length > 0) {
    const achada = Array.from(pessoas.entries()).find(([, cupons]) => cupons.some((c) => meusCupons.includes(c)));
    // O cupom cadastrado não vendeu ainda, mas a pessoa pode ter faturado: procura pelo nome do cupom.
    const peloNome = !achada && pessoas.has(teamMemberName(meusCupons[0]));
    if (peloNome) return { nome: teamMemberName(meusCupons[0]), cupons: meusCupons };
    return { nome: achada?.[0] ?? teamMemberName(meusCupons[0]), cupons: meusCupons };
  }
  // O nome do perfil pode ser o e-mail (suelen.moreira@cupola.com.br): o primeiro nome é o que vem antes do ponto.
  const primeiro = sem((nomePerfil ?? "").trim().split(/[\s.@_]+/)[0] ?? "");
  const candidatos = primeiro ? Array.from(pessoas.entries()).filter(([nome]) => sem(nome) === primeiro) : [];
  return candidatos.length === 1 ? { nome: candidatos[0][0], cupons: candidatos[0][1] } : null;
}

type Eu = ReturnType<typeof findMe>;

function NomeComCupom({ nome, cupons, className }: { nome: string; cupons: string[]; className?: string }) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span className={cn("cursor-default truncate", className)}>{nome}</span>
      </TooltipTrigger>
      {/* Fora do card: ele corta o que passa da borda, e o balão aparecia como uma mancha branca. */}
      <TooltipPortal>
        <TooltipContent>{cupons.join(", ")}</TooltipContent>
      </TooltipPortal>
    </Tooltip>
  );
}

// Linha do tempo: vigente primeiro e somente lotes já iniciados. Sem barra de rolagem: quando não cabe, uma setinha
// aparece na borda e desliza os lotes enquanto o mouse está nela. No celular, arrasta com o dedo ou toca na seta.
function LinhaDoTempo({ lotes, atual, selecionado, onSelect }: { lotes: string[]; atual: string; selecionado: string; onSelect: (lote: string) => void }) {
  const trilho = useRef<HTMLDivElement>(null);
  const quadro = useRef(0);
  const direcao = useRef(0);
  const [oculto, setOculto] = useState({ esq: false, dir: false });

  const medir = useCallback(() => {
    const t = trilho.current;
    if (!t) return;
    const esq = t.scrollLeft > 4;
    const dir = t.scrollLeft + t.clientWidth < t.scrollWidth - 4;
    setOculto((o) => (o.esq === esq && o.dir === dir ? o : { esq, dir }));
  }, []);

  useEffect(() => {
    medir();
    window.addEventListener("resize", medir);
    const observador = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(medir);
    if (trilho.current) {
      observador?.observe(trilho.current);
      Array.from(trilho.current.children).forEach((c) => observador?.observe(c));
    }
    return () => {
      window.removeEventListener("resize", medir);
      observador?.disconnect();
    };
  }, [medir, lotes.length]);

  useEffect(() => () => cancelAnimationFrame(quadro.current), []);

  // Acelera e freia aos poucos, para o movimento não dar tranco.
  const deslizar = (para: 1 | -1) => {
    direcao.current = para;
    if (quadro.current || !trilho.current) return;
    let velocidade = 0;
    let x = trilho.current.scrollLeft;
    let antes = 0;
    const passo = (agora: number) => {
      const t = trilho.current;
      if (!t) return;
      const dt = antes ? Math.min(agora - antes, 40) : 16;
      antes = agora;
      velocidade += (direcao.current * 0.32 - velocidade) * Math.min(1, dt / 140);
      const fim = t.scrollWidth - t.clientWidth;
      x = Math.max(0, Math.min(fim, x + velocidade * dt));
      t.scrollLeft = x;
      const parou = direcao.current === 0 && Math.abs(velocidade) < 0.01;
      if (parou || (velocidade > 0 && x >= fim) || (velocidade < 0 && x <= 0)) {
        quadro.current = 0;
        direcao.current = 0;
        return;
      }
      quadro.current = requestAnimationFrame(passo);
    };
    quadro.current = requestAnimationFrame(passo);
  };

  const seta = (lado: "esq" | "dir") => {
    const para = lado === "dir" ? 1 : -1;
    const Icone = lado === "dir" ? ChevronRight : ChevronLeft;
    return (
      <button
        type="button"
        tabIndex={-1}
        aria-hidden
        onPointerEnter={(e) => e.pointerType === "mouse" && deslizar(para)}
        onPointerLeave={() => (direcao.current = 0)}
        onClick={() => !quadro.current && trilho.current?.scrollBy({ left: para * trilho.current.clientWidth * 0.7, behavior: "smooth" })}
        className={cn(
          "absolute inset-y-0 flex w-16 items-center from-card from-40% to-card/0 transition-opacity duration-300",
          lado === "dir" ? "right-0 justify-end bg-gradient-to-l" : "left-0 justify-start bg-gradient-to-r",
          !oculto[lado] && "pointer-events-none opacity-0",
        )}
      >
        <span className={cn("grid h-[26px] w-[26px] place-items-center rounded-full border bg-card text-foreground shadow-card", lado === "dir" ? "rk-seta-dir" : "rk-seta-esq")}>
          <Icone className="h-3.5 w-3.5" />
        </span>
      </button>
    );
  };

  return (
    <div className="relative">
      <div ref={trilho} onScroll={medir} role="group" aria-label="Lotes do ranking" className="rk-trilho flex items-center overflow-x-auto py-1">
        {lotes.map((lote, i) => {
          const atualEste = lote === atual;
          return (
            <div key={lote} className="flex shrink-0 items-center">
              {i > 0 && <span className="h-px w-5 bg-line-strong" />}
              <Tooltip delayDuration={80}>
                <TooltipTrigger asChild>
                  <button
                    type="button"
                    onClick={() => onSelect(lote)}
                    aria-pressed={selecionado === lote}
                    className={cn(
                      "rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-colors duration-150",
                      atualEste && "border-primary bg-primary text-primary-foreground",
                      !atualEste && (selecionado === lote ? "border-foreground bg-foreground text-background" : "bg-card text-foreground hover:bg-secondary"),
                    )}
                  >
                    {lote}{atualEste ? " · vigente" : ""}
                  </button>
                </TooltipTrigger>
                {atualEste && <TooltipContent>Este é o lote atual: as vendas de agora entram nele.</TooltipContent>}
              </Tooltip>
            </div>
          );
        })}
      </div>
      {seta("esq")}
      {seta("dir")}
    </div>
  );
}

// Símbolo da CUPOLA em peças: parado, e pisca quando o mouse passa no card de destaque (classes rk- no index.css).
const LIGACAO = "M30,0h-12.2c-1,0-1.9.8-1.9,1.9v1.2c0,7.1-5.8,12.9-12.9,12.9h-1.2c-1,0-1.9.8-1.9,1.9v12.2c0,1,.8,1.9,1.9,1.9h12.2c1,0,1.9-.8,1.9-1.9v-1.2c0-7.1,5.8-12.9,12.9-12.9h1.2c1,0,1.9-.8,1.9-1.9V1.9c0-1-.8-1.9-1.9-1.9Z";
const PECAS: [x: number, y: number, ligacao: boolean][] = [[15.9, 0, true], [47.8, 15.9, false], [0, 31.9, false], [15.9, 31.9, true], [47.8, 31.9, true], [31.9, 63.8, false]];

function Simbolo({ className }: { className: string }) {
  return (
    <svg aria-hidden viewBox="0 0 79.7 79.7" fill="currentColor" className={cn("rk-simbolo absolute", className)}>
      {PECAS.map(([x, y, ligacao], i) => (
        <g key={i} transform={`translate(${x} ${y})`}>
          <path className="rk-peca" style={{ animationDelay: `${i * 0.15}s` }} d={ligacao ? LIGACAO : "M1.9,0h12.1a1.9,1.9 0 0 1 1.9,1.9v12.1a1.9,1.9 0 0 1-1.9,1.9h-12.1a1.9,1.9 0 0 1-1.9-1.9v-12.1a1.9,1.9 0 0 1 1.9-1.9Z"} />
        </g>
      ))}
    </svg>
  );
}

const DESTAQUES = 4;
const HALL_VISIVEIS = 3;

// Cores do 2º ao 4º card, e a do símbolo em cada um.
const CORES = [
  { card: "bg-foreground text-background", simbolo: "text-primary" },
  { card: "bg-data-blue text-white dark:text-background", simbolo: "text-chart-4 dark:text-white" },
  { card: "bg-chart-4 text-foreground", simbolo: "text-white" },
];

function Voce({ className }: { className?: string }) {
  return <span className={cn("shrink-0 rounded-full bg-primary px-2 py-0.5 text-[11px] font-semibold text-primary-foreground", className)}>Você</span>;
}

function VerMais({ aberto, quantos, onClick }: { aberto: boolean; quantos: number; onClick: () => void }) {
  return (
    <button type="button" aria-expanded={aberto} onClick={onClick} className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-muted-foreground transition-colors hover:text-foreground">
      {aberto ? "Ver menos" : `Ver mais (${int(quantos)})`}
      <ChevronDown className={cn("h-3.5 w-3.5 transition-transform duration-200", aberto && "rotate-180")} />
    </button>
  );
}

const listaPt = (itens: string[]) => (itens.length < 2 ? itens.join("") : `${itens.slice(0, -1).join(", ")} e ${itens[itens.length - 1]}`);

// Ranking da equipe CUPOLA: vendas do lote vigente ou do selecionado. Só aparece quem vendeu; quem está logado aparece como "Você".
// Os 4 primeiros ficam em cards proporcionais às vendas; "Ver mais" abre os demais.
// Embaixo, o Hall da fama (fechado até clicar) ordena quem venceu mais lotes.
// gerencial: visão de admin, sem destacar "Você".
export function TeamRanking({ data, eu: euProp, className, gerencial = false }: { data: TeamRankingData; eu?: Eu; className?: string; gerencial?: boolean }) {
  const eu = gerencial ? null : euProp;
  const { lotes, loteAtual, campeoes } = data;
  const atual = loteAtual ?? lotes[0]?.lote ?? PRE_VENDA;
  const [escolhido, setEscolhido] = useState<string | null>(null);
  const [verMais, setVerMais] = useState(false);
  const [hallAberto, setHallAberto] = useState(false);
  const [verMaisHall, setVerMaisHall] = useState(false);
  const selecionado = escolhido ?? atual;
  const ranking = lotes.find((l) => l.lote === selecionado)?.ranking ?? [];

  if (!lotes.some((l) => l.ranking.length > 0)) return null;

  const topo = ranking.slice(0, DESTAQUES);
  const resto = ranking.slice(topo.length);
  const max = ranking[0]?.vendas ?? 1;
  const temEmpate = ranking.some((v, i) => i > 0 && v.vendas === ranking[i - 1].vendas);

  const escolher = (lote: string) => {
    setEscolhido(lote);
    setVerMais(false);
  };

  return (
    <Card className={cn("col-span-12", className)}>
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2">
          Ranking da equipe <InfoTip title="Ranking da equipe" />
        </CardTitle>
        <p className="text-xs text-muted-foreground">A disputa recomeça do zero quando o lote vira.</p>
      </CardHeader>
      <CardContent>
        <LinhaDoTempo lotes={lotes.map((l) => l.lote)} atual={atual} selecionado={selecionado} onSelect={escolher} />

        {ranking.length > 0 ? (
          <div className="mt-2">
            <ol className="flex flex-col gap-1.5">
              {topo.map((v, i) => {
                const pos = posicaoDe(ranking, v);
                const lider = pos === 1;
                const cor = CORES[Math.max(0, Math.min(i - 1, CORES.length - 1))];
                return (
                  // A chave com o lote refaz a abertura dos cards quando o lote muda.
                  <li
                    key={`${selecionado}-${v.nome}`}
                    className={cn("rk-card relative flex items-center justify-between gap-3 overflow-hidden rounded-xl px-4 text-sm", lider ? "min-h-16 bg-primary text-primary-foreground" : cn("min-h-10 min-w-[190px]", cor.card))}
                    style={{ width: `${(v.vendas / max) * 100}%`, animationDelay: `${i * 80}ms` }}
                  >
                    <Simbolo className={lider ? "right-32 -top-3.5 h-[92px] w-[92px] text-[#97DE00] opacity-30" : cn("right-12 -top-2.5 h-[60px] w-[60px] opacity-0", cor.simbolo)} />
                    <span className={cn("relative flex min-w-0 items-center gap-2.5", lider && "text-[15px] font-semibold")}>
                      <span className="font-semibold tabular-nums">{pos}º</span>
                      <NomeComCupom nome={v.nome} cupons={v.cupons} />
                      {eu?.nome === v.nome && <Voce className={lider ? "bg-white text-[#0F1114]" : undefined} />}
                    </span>
                    <span className="relative flex shrink-0 items-baseline gap-1.5 text-[13px] tabular-nums">
                      <b className={cn("font-semibold leading-none", lider ? "text-[28px] tracking-[-0.04em]" : "text-base")}>{int(v.vendas)}</b>
                      {lider && (v.vendas === 1 ? "ingresso" : "ingressos")}
                    </span>
                  </li>
                );
              })}
            </ol>

            {verMais && (
              <ol className="mt-3">
                {resto.map((v) => (
                  <li key={v.nome} className="flex min-h-10 items-center gap-3 border-t px-1 text-sm">
                    <span className="w-7 shrink-0 font-semibold tabular-nums text-muted-foreground">{posicaoDe(ranking, v)}º</span>
                    <span className="flex min-w-0 flex-1 items-center gap-2">
                      <NomeComCupom nome={v.nome} cupons={v.cupons} />
                      {eu?.nome === v.nome && <Voce />}
                    </span>
                    <span className="shrink-0 text-[13px] tabular-nums text-muted-foreground">
                      <b className="text-sm font-semibold text-foreground">{int(v.vendas)}</b> {v.vendas === 1 ? "ingresso" : "ingressos"}
                    </span>
                  </li>
                ))}
              </ol>
            )}
            {resto.length > 0 && <VerMais aberto={verMais} quantos={resto.length} onClick={() => setVerMais((a) => !a)} />}
            {temEmpate && <p className="mt-3 text-xs text-muted-foreground">Empate em ingressos: fica na frente quem vendeu o maior valor. Se o valor for igual, quem vendeu primeiro.</p>}
          </div>
        ) : (
          <p className="mt-2 text-sm text-muted-foreground">
            {selecionado === atual ? "Ninguém da equipe vendeu neste lote ainda. A primeira venda abre o placar." : "Ninguém da equipe vendeu neste lote."}
          </p>
        )}

        {campeoes.length > 0 && (
          <section className="mt-4 border-t pt-4">
            <div className="flex items-center gap-2">
              <h3 className="text-[15px] font-semibold leading-snug">
                <button type="button" aria-expanded={hallAberto} onClick={() => setHallAberto((a) => !a)} className="flex items-center gap-2">
                  <Trophy className="h-4 w-4" /> Hall da fama
                </button>
              </h3>
              <InfoTip title="Hall da fama" />
              <button type="button" tabIndex={-1} aria-hidden onClick={() => setHallAberto((a) => !a)} className="flex flex-1 justify-end py-1">
                <ChevronDown className={cn("h-4 w-4 transition-transform duration-200", hallAberto && "rotate-180")} />
              </button>
            </div>
            <p className="mt-1 text-xs text-muted-foreground">Quem venceu mais lotes.</p>
            {hallAberto && (
              <>
                <ol className="mt-3">
                  {(verMaisHall ? campeoes : campeoes.slice(0, HALL_VISIVEIS)).map((c) => {
                    const pos = 1 + campeoes.filter((x) => x.lotes.length > c.lotes.length).length;
                    return (
                      <li key={c.nome} className="flex min-h-[52px] items-center gap-3 border-t px-1 text-sm">
                        <span className="w-6 shrink-0 font-semibold tabular-nums text-muted-foreground">{pos}º</span>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2">
                            <NomeComCupom nome={c.nome} cupons={c.cupons} className="font-semibold" />
                            {eu?.nome === c.nome && <Voce />}
                          </div>
                          <div className="text-xs text-muted-foreground">{listaPt(c.lotes)}</div>
                        </div>
                        <div className="flex shrink-0 items-center tabular-nums">
                          <span className={cn("grid h-7 w-7 place-items-center rounded-full", pos === 1 ? "bg-primary text-primary-foreground" : "bg-secondary")}>
                            <Trophy className="h-3.5 w-3.5" />
                          </span>
                          <b className="w-7 text-right text-base font-semibold">{int(c.lotes.length)}</b>
                          <span className="w-[38px] pl-[5px] text-xs text-muted-foreground">{c.lotes.length === 1 ? "lote" : "lotes"}</span>
                        </div>
                      </li>
                    );
                  })}
                </ol>
                {campeoes.length > HALL_VISIVEIS && <VerMais aberto={verMaisHall} quantos={campeoes.length - HALL_VISIVEIS} onClick={() => setVerMaisHall((a) => !a)} />}
              </>
            )}
          </section>
        )}
      </CardContent>
    </Card>
  );
}

const plural = (n: number, um: string, varios: string) => `${int(n)} ${n === 1 ? um : varios}`;

// Painel da pessoa da equipe: onde ela está no lote atual, quanto falta para subir e o que fazer agora.
export function TeamStanding({ data, eu }: { data: TeamRankingData; eu: Eu }) {
  const lote = data.lotes.find((l) => l.lote === data.loteAtual);
  const ranking = lote?.ranking ?? [];
  const minha = eu ? ranking.find((v) => v.nome === eu.nome) : undefined;
  const pos = minha ? posicaoDe(ranking, minha) : null;
  const lider = ranking[0];
  const vitorias = eu ? data.campeoes.find((c) => c.nome === eu.nome)?.lotes.length ?? 0 : 0;

  // Vizinhos no ranking: quem está logo acima e quem vem logo atrás.
  const indice = minha ? ranking.indexOf(minha) : -1;
  const acima = indice > 0 ? ranking[indice - 1] : undefined;
  const segundo = indice === 0 ? ranking[1] : undefined;
  const ingressos = (n: number) => plural(n, "ingresso", "ingressos");

  let mensagem: string;
  if (!minha) mensagem = lider ? `Um ingresso vendido já coloca você no ranking. Quem lidera tem ${ingressos(lider.vendas)}.` : "Ninguém vendeu neste lote ainda: o primeiro ingresso já coloca você na liderança.";
  else if (segundo?.vendas === minha.vendas) mensagem = `${segundo.nome} tem a mesma quantidade de ingressos, e você lidera no desempate. Mais um ingresso abre vantagem.`;
  else if (!acima) mensagem = segundo ? `Você lidera com ${ingressos(minha.vendas - segundo.vendas)} de vantagem sobre ${segundo.nome}.` : "Você lidera este lote.";
  else if (acima.vendas === minha.vendas) mensagem = `${acima.nome} tem a mesma quantidade de ingressos e está na frente no desempate. Mais um ingresso e você passa.`;
  else mensagem = `Mais ${ingressos(acima.vendas - minha.vendas + 1)} para passar ${acima.nome}${lider !== acima ? ` e ${ingressos(lider.vendas - minha.vendas + 1)} para a liderança` : ""}.`;

  const ritmo = minha && lider && lider.nome !== minha.nome
    ? `Nos últimos 7 dias, ${lider.nome} vendeu ${ingressos(lider.recentes)} e você ${int(minha.recentes)}.`
    : minha
      ? `Você vendeu ${ingressos(minha.recentes)} nos últimos 7 dias.`
      : "O ranking zera quando o lote vira: cada lote é uma nova chance.";

  return (
    <div className="grid grid-cols-12 gap-[14px]">
      <Card className="col-span-12 flex flex-col justify-between gap-5 bg-foreground p-6 text-background lg:col-span-5">
        <div className="flex items-center gap-2 text-[13px] font-semibold text-background/70">
          Sua posição · {data.loteAtual ?? "lote atual"}
        </div>
        <div className="flex items-end gap-4">
          <span className="text-[clamp(56px,7vw,84px)] font-semibold leading-none tracking-[-0.05em] text-primary">{pos ? `${pos}º` : "0"}</span>
          <span className="pb-2 text-sm text-background/70">
            {minha ? <>de {int(ranking.length)} na equipe<br /><b className="text-background">{ingressos(minha.vendas)}</b> neste lote</> : <>ingressos neste lote<br /><b className="text-background">ainda fora do ranking</b></>}
          </span>
        </div>
        <p className="text-[15px] leading-snug">{mensagem}</p>
        {vitorias > 0 && (
          <span className="inline-flex w-fit items-center gap-1.5 rounded-full bg-background/10 px-3 py-1 text-xs font-semibold">
            <Trophy className="h-3.5 w-3.5 text-primary" /> Você já venceu {plural(vitorias, "lote", "lotes")}
          </span>
        )}
      </Card>

      <div className="col-span-12 grid gap-[14px] sm:grid-cols-2 lg:col-span-7">
        <Card className="flex flex-col gap-3 p-5">
          <UsersRound className="h-5 w-5 text-data-blue" />
          <div className="text-[13px] font-semibold">Quem já comprou</div>
          <p className="flex-1 text-[13px] text-muted-foreground">A lista de quem já garantiu ingresso para este evento, na Sympla ou em venda faturada. Busque por nome ou empresa antes de chamar alguém.</p>
          <Button asChild variant="outline" size="sm" className="w-fit rounded-full">
            <Link to="/compradores">Ver compradores</Link>
          </Button>
        </Card>
        <Card className="flex flex-col gap-3 p-5">
          <Flame className="h-5 w-5 text-data-blue" />
          <div className="text-[13px] font-semibold">Ritmo</div>
          <p className="flex-1 text-[13px] text-muted-foreground">{ritmo}</p>
          <p className="text-xs text-muted-foreground">O ranking recomeça a cada lote.</p>
        </Card>
      </div>
    </div>
  );
}
