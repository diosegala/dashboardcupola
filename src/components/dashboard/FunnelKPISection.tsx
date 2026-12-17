import { splitTickets } from "@/hooks/useCommercialMetrics";
import { InfoTip } from "@/components/InfoTip";
import { Fragment, useMemo } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { TooltipPortal } from "@radix-ui/react-tooltip";
import { Progress } from "@/components/ui/progress";
import { findGoal, type DateRange } from "@/hooks/useDashboardData";
import { parseDay } from "@/lib/period";
import {
  startOfWeek,
  endOfWeek,
  addWeeks,
  isBefore,
  isAfter,
  format,
  startOfDay,
  endOfDay,
  isWithinInterval,
  parseISO,
} from "date-fns";

interface FunnelKPISectionProps {
  adMetrics: any[];
  emailCampaigns: any[];
  tickets: any[];
  goals: any[];
  range: DateRange;
}

interface FunnelRowDef {
  stage: "TOFU" | "MOFU" | "BOFU";
  label: string;
  metricKey: string;
  format?: "currency" | "number";
  note?: string;
  // Explicação ao passar o mouse no objetivo: o que conta e de onde vem.
  info: string;
}

// O que cada etapa do funil quer dizer, mostrado ao passar o mouse no selo.
const STAGE_INFO: Record<string, string> = {
  TOFU: "Topo do funil: gente que conheceu o evento e interagiu com a divulgação.",
  MOFU: "Meio do funil: gente que demonstrou interesse e foi atrás de saber mais (clicou ou colocou no carrinho).",
  BOFU: "Fundo do funil: conversa e compra. É onde o interesse vira ingresso vendido.",
};

interface WeekSlice {
  label: string;
  sub: string;
  from: Date;
  to: Date;
}

const stageBadgeClass: Record<string, string> = {
  TOFU: "bg-secondary text-foreground/75",
  MOFU: "bg-chart-5/30 text-foreground/80",
  BOFU: "bg-primary text-primary-foreground",
};

const ROW_DEFS: FunnelRowDef[] = [
  { stage: "TOFU", label: "Engajamento", metricKey: "funnel_tofu_engagement", info: "Engajamento com os anúncios do Meta Ads (curtidas, comentários, compartilhamentos e cliques no post)." },
  { stage: "MOFU", label: "Carrinho Mídia", metricKey: "funnel_mofu_cart", info: "Adições ao carrinho registradas pelo Pixel do Meta no site de venda." },
  { stage: "MOFU", label: "G.D Email", metricKey: "funnel_mofu_gd_email", info: "Geração de demanda por e-mail: cliques nos e-mails do evento enviados pelo RD Station." },
  { stage: "MOFU", label: "G.D Mídia", metricKey: "funnel_mofu_gd_midia", info: "Geração de demanda por mídia: cliques no link dos anúncios do Meta Ads." },
  { stage: "BOFU", label: "Mensagens", metricKey: "funnel_bofu_messages", note: "Meta Ads", info: "Conversas iniciadas pelo anúncio do Meta Ads (WhatsApp ou Direct)." },
  { stage: "BOFU", label: "Todas Vendas", metricKey: "funnel_bofu_sales", info: "Ingressos pagantes vendidos no período (Sympla e faturados internos)." },
  { stage: "BOFU", label: "Receita", metricKey: "funnel_bofu_revenue", format: "currency", info: "Valor dos ingressos pagantes vendidos no período." },
];

function getWeeksInRange(from: Date, to: Date): WeekSlice[] {
  const weeks: WeekSlice[] = [];
  let weekStart = startOfWeek(from, { weekStartsOn: 4 });
  let idx = 1;

  while (isBefore(weekStart, to) || weekStart.getTime() === to.getTime()) {
    const weekEnd = endOfWeek(weekStart, { weekStartsOn: 4 });
    const clampedStart = isAfter(weekStart, from) ? weekStart : from;
    const clampedEnd = isBefore(weekEnd, to) ? weekEnd : to;

    weeks.push({
      label: `S${idx}`,
      sub: `${format(clampedStart, "dd/MM")}–${format(clampedEnd, "dd/MM")}`,
      from: startOfDay(clampedStart),
      to: endOfDay(clampedEnd),
    });

    weekStart = addWeeks(weekStart, 1);
    idx++;
  }

  return weeks;
}

// Datas só com dia ("2026-05-01") valem no horário local; new Date() as leria como UTC e tiraria o primeiro dia do período.
function isInRange(dateStr: string | null, from: Date, to: Date): boolean {
  if (!dateStr) return false;
  const d = parseDay(dateStr);
  return d >= from && d <= to;
}

function calcActual(
  def: FunnelRowDef,
  metaAds: any[],
  emailCampaigns: any[],
  tickets: any[],
  from: Date,
  to: Date
): number {
  const sum = (arr: any[], key: string) => arr.reduce((s, r) => s + Number(r[key] || 0), 0);

  const filteredMeta = metaAds.filter((a) => isInRange(a.date, from, to));
  const filteredEmail = emailCampaigns.filter((a) => isInRange(a.sent_at, from, to));
  // A mesma regra de pagantes e receita do resto do painel (aprovados, sem cortesias, credenciais e gratuitos).
  const { paying, financial } = splitTickets(tickets.filter((a) => isInRange(a.sold_at, from, to)));

  switch (def.metricKey) {
    case "funnel_tofu_engagement":
      return sum(filteredMeta, "post_engagement");
    case "funnel_mofu_cart":
      return sum(filteredMeta, "add_to_cart");
    case "funnel_mofu_gd_email":
      return sum(filteredEmail, "total_clicked");
    case "funnel_mofu_gd_midia":
      return sum(filteredMeta, "link_clicks");
    case "funnel_bofu_messages":
      return sum(filteredMeta, "messages");
    case "funnel_bofu_sales":
      // Visita avulsa não é ingresso: fica fora da contagem, mas soma na receita abaixo.
      return sum(paying, "quantity");
    case "funnel_bofu_revenue":
      return sum(financial, "total_price");
    default:
      return 0;
  }
}

const fmtVal = (value: number, fmt?: "currency" | "number") => {
  if (fmt === "currency") return `R$ ${value.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}`;
  return value.toLocaleString("pt-BR");
};

// % da meta embaixo do realizado: verde quando bateu, discreto quando ainda não.
function MetaPct({ actual, target }: { actual: number; target: number | null }) {
  if (target == null || target <= 0) return null;
  const pct = Math.round((actual / target) * 100);
  return (
    <span className={`mt-0.5 flex items-center justify-end gap-1 text-[10px] font-medium ${pct >= 100 ? "text-ok" : "text-muted-foreground"}`}>
      <i className={`inline-block h-1.5 w-1.5 rounded-full ${pct >= 100 ? "bg-ok" : "bg-primary"}`} />
      {pct.toLocaleString("pt-BR")}% da meta
    </span>
  );
}

export function FunnelKPISection({ adMetrics, emailCampaigns, tickets, goals, range }: FunnelKPISectionProps) {
  const metaAds = useMemo(() => adMetrics.filter((a) => a.source === "meta"), [adMetrics]);

  // As semanas começam no primeiro dia com dado (em "Todo o período" o painel vai até 2020) e a tabela mostra
  // no máximo as 12 mais recentes; o Período total continua somando tudo.
  const weeks = useMemo(() => {
    const datas = [...metaAds.map((a) => a.date), ...emailCampaigns.map((e) => e.sent_at), ...tickets.map((t) => t.sold_at)]
      .filter(Boolean)
      .map((d) => String(d).slice(0, 10))
      .sort();
    const primeiro = datas.length ? parseDay(datas[0]) : range.from;
    const de = isAfter(primeiro, range.from) ? primeiro : range.from;
    return getWeeksInRange(de, range.to).slice(-12);
  }, [range, metaAds, emailCampaigns, tickets]);
  const showWeeks = weeks.length > 1;

  // Precompute actuals per period (total + per week)
  const data = useMemo(() => {
    return ROW_DEFS.map((def) => {
      const totalActual = calcActual(def, metaAds, emailCampaigns, tickets, range.from, range.to);
      const weekActuals = weeks.map((w) => calcActual(def, metaAds, emailCampaigns, tickets, w.from, w.to));
      // Meta de cada semana; o total soma as semanais ou usa uma meta do período todo.
      const weekTargets = weeks.map((w) => {
        const g = findGoal(goals, def.metricKey, { from: w.from, to: w.to });
        return g && Number(g.target_value) > 0 ? Number(g.target_value) : null;
      });
      const totalGoal = findGoal(goals, def.metricKey, range);
      const totalTarget = weekTargets.some((t) => t !== null)
        ? weekTargets.reduce((sum, t) => sum + (t ?? 0), 0)
        : totalGoal && Number(totalGoal.target_value) > 0
          ? Number(totalGoal.target_value)
          : null;
      return { def, totalActual, weekActuals, weekTargets, totalTarget };
    });
  }, [metaAds, emailCampaigns, tickets, weeks, range, goals]);

  // Sem nenhuma meta definida, a tabela mostra só o realizado (sem colunas de meta vazias).
  const temMeta = data.some((d) => d.totalTarget !== null || d.weekTargets.some((t) => t !== null));
  const span = temMeta ? 2 : 1;

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="text-lg flex items-center gap-2">Funil de KPIs <InfoTip title="Funil de KPIs" /></CardTitle>
      </CardHeader>
      <CardContent className="p-0">
        <div className="overflow-x-auto">
          <table className="w-full text-sm border-collapse">
            <thead>
              {/* Top header row */}
              <tr className="border-b">
                <th
                  rowSpan={temMeta ? 2 : 1}
                  className="sticky left-0 z-20 bg-card text-left py-2 px-3 font-medium text-muted-foreground border-r"
                >
                  Etapa
                </th>
                <th
                  rowSpan={temMeta ? 2 : 1}
                  className="sticky left-[72px] z-20 bg-card text-left py-2 px-3 font-medium text-muted-foreground border-r"
                >
                  Objetivo
                </th>
                <th
                  colSpan={span}
                  className="text-center py-2 px-3 font-semibold border-r bg-muted/30"
                >
                  Período Total
                </th>
                {showWeeks &&
                  weeks.map((w) => (
                    <th
                      key={w.label}
                      colSpan={span}
                      className="text-center py-2 px-3 font-medium border-r last:border-r-0"
                    >
                      {w.label}
                    </th>
                  ))}
              </tr>
              {/* Sub-cabeçalho Meta / Real. só quando existe alguma meta */}
              {temMeta && (
                <tr className="border-b text-xs text-muted-foreground">
                  <th className="py-1 px-3 text-right border-r bg-muted/30 font-normal">Meta</th>
                  <th className="py-1 px-3 text-right border-r bg-muted/30 font-normal">Real.</th>
                  {showWeeks &&
                    weeks.map((w) => (
                      <Fragment key={w.label}>
                        <th className="py-1 px-3 text-right font-normal whitespace-nowrap">Meta</th>
                        <th className="py-1 px-3 text-right border-r last:border-r-0 font-normal whitespace-nowrap">Real.</th>
                      </Fragment>
                    ))}
                </tr>
              )}
              {/* Week date labels */}
              {showWeeks && (
                <tr className="border-b text-[10px] text-muted-foreground/70">
                  <th className="sticky left-0 z-20 bg-card border-r" />
                  <th className="sticky left-[72px] z-20 bg-card border-r" />
                  <th colSpan={span} className="py-0.5 text-center border-r bg-muted/30">
                    {format(range.from, "dd/MM")}–{format(range.to, "dd/MM")}
                  </th>
                  {weeks.map((w) => (
                    <th key={`${w.label}-d`} colSpan={span} className="py-0.5 text-center border-r last:border-r-0 whitespace-nowrap">
                      {w.sub}
                    </th>
                  ))}
                </tr>
              )}
            </thead>
            <tbody>
              {data.map(({ def, totalActual, weekActuals, weekTargets, totalTarget }) => (
                <tr key={def.metricKey} className="border-b last:border-0 hover:bg-muted/30">
                  <td className="sticky left-0 z-10 bg-card py-2.5 px-3 border-r">
                    <Tooltip delayDuration={80}>
                      <TooltipTrigger asChild>
                        <span className="inline-flex cursor-help"><Badge variant="secondary" className={stageBadgeClass[def.stage]}>{def.stage}</Badge></span>
                      </TooltipTrigger>
                      <TooltipPortal><TooltipContent side="right" className="max-w-[260px]">{STAGE_INFO[def.stage]}</TooltipContent></TooltipPortal>
                    </Tooltip>
                  </td>
                  <td className="sticky left-[72px] z-10 bg-card py-2.5 px-3 border-r">
                    <Tooltip delayDuration={80}>
                      <TooltipTrigger asChild>
                        <span className="cursor-help font-medium text-xs whitespace-nowrap">{def.label}</span>
                      </TooltipTrigger>
                      <TooltipPortal><TooltipContent side="right" className="max-w-[260px]">{def.info}</TooltipContent></TooltipPortal>
                    </Tooltip>
                    {def.note && <span className="text-[10px] text-muted-foreground ml-1">({def.note})</span>}
                  </td>
                  {temMeta && <td className="py-2.5 px-3 text-right tabular-nums bg-muted/10 border-r text-xs text-muted-foreground">{totalTarget != null ? fmtVal(totalTarget, def.format) : ""}</td>}
                  <td className="py-2.5 px-3 text-right tabular-nums font-semibold bg-muted/10 border-r text-xs">
                    {fmtVal(totalActual, def.format)}
                    <MetaPct actual={totalActual} target={totalTarget} />
                  </td>
                  {showWeeks &&
                    weeks.map((w, i) => (
                      <Fragment key={w.label}>
                        {temMeta && <td className="py-2.5 px-3 text-right tabular-nums text-xs text-muted-foreground">{weekTargets[i] != null ? fmtVal(weekTargets[i] as number, def.format) : ""}</td>}
                        <td className="py-2.5 px-3 text-right tabular-nums font-semibold border-r last:border-r-0 text-xs">
                          {fmtVal(weekActuals[i], def.format)}
                          <MetaPct actual={weekActuals[i]} target={weekTargets[i]} />
                        </td>
                      </Fragment>
                    ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </CardContent>
    </Card>
  );
}
