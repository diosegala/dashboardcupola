import { useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { InfoTip } from "@/components/InfoTip";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import type { Prospect, TempKey } from "@/lib/sponsorshipExtra";
import { ownerDisplayNames } from "@/lib/sponsorshipMetrics";
import { cn } from "@/lib/utils";
import { CardTabs } from "./CardTabs";
import { brlShort, int } from "./parts";

export const TEMPERATURE_INFO = {
  card: "Negócios abertos pela temperatura que o time marca no negócio do Pipedrive (quente, morno ou frio). A porcentagem conta todos os negócios abertos do recorte, inclusive os sem temperatura. Segue o filtro de responsável da Prospecção. Clique numa temperatura para ver os negócios.",
};
const lista = (xs: string[]) => (xs.length <= 1 ? xs.join("") : `${xs.slice(0, -1).join(", ")} e ${xs[xs.length - 1]}`);
const infoPerto = (etapas: string[]) =>
  etapas.length
    ? `Etapas contempladas: ${lista(etapas)}. É a partir da primeira etapa de negociação do funil, onde o time marca a temperatura.`
    : "Nenhuma etapa de negociação encontrada no funil.";
const infoTodo = (etapas: string[]) => `Etapas contempladas: ${lista(etapas)}. Todos os negócios abertos do funil; nas etapas iniciais a temperatura ainda não costuma ser marcada.`;


const ORDEM: { key: TempKey; label: string; cor: string }[] = [
  { key: "quente", label: "Quente", cor: "bg-bad" },
  { key: "morno", label: "Morno", cor: "bg-chart-5" },
  { key: "frio", label: "Frio", cor: "bg-chart-4" },
  { key: "sem", label: "Sem temperatura no Pipedrive", cor: "bg-warn/35" },
];

const pct = (n: number, total: number) => (total > 0 ? `${Math.round((n / total) * 100)}%` : "—");

export function SponsorTemperatureCard({ data, crmAccount, className }: { data: Prospect; crmAccount?: string | null; className?: string }) {
  const [aba, setAba] = useState<"perto" | "todo">("perto");
  const [aberta, setAberta] = useState<TempKey | null>(null);
  // Destaque leve ligando barra e lista: passar o mouse numa realça a outra.
  const [foco, setFoco] = useState<TempKey | null>(null);
  const apagado = (k: TempKey) => foco != null && foco !== k;
  const nomes = ownerDisplayNames(data.temperatura.negocios.map((n) => n.responsavel ?? "").filter(Boolean));
  const doPainel = aberta
    ? data.temperatura.negocios.filter((n) => n.temp === aberta && (aba === "todo" || n.perto)).sort((a, b) => b.valor - a.valor || a.empresa.localeCompare(b.empresa, "pt-BR"))
    : [];
  const rotulo = ORDEM.find((o) => o.key === aberta)?.label ?? "";
  const dist = data.temperatura[aba];
  const total = ORDEM.reduce((t, o) => t + dist[o.key].negocios, 0);
  const marcados = total - dist.sem.negocios;
  const etapas = data.temperatura.etapasPerto;
  return (
    <Card className={className}>
      <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3 space-y-0 pb-3">
        <div className="min-w-0">
          <CardTitle className="flex items-center gap-2">
            Temperatura <InfoTip title="Temperatura" text={TEMPERATURE_INFO.card} />
          </CardTitle>
          <p className="mt-1 text-xs text-muted-foreground">
            {aba === "perto" ? (etapas.length ? etapas.join(" e ") : "Nenhuma etapa de negociação no funil") : "Funil todo"} · {int(total)} {total === 1 ? "negócio aberto" : "negócios abertos"}
            {total > 0 && <> · {pct(marcados, total)} com temperatura</>}
          </p>
        </div>
        <CardTabs
          value={aba}
          onChange={(v) => setAba(v as typeof aba)}
          tabs={[
            { value: "perto", label: "Perto do fechamento", info: infoPerto(etapas) },
            { value: "todo", label: "Funil todo", info: infoTodo(data.etapas.map((e) => e.nome)) },
          ]}
        />
      </CardHeader>
      <CardContent className="space-y-4">
        {total === 0 ? (
          <p className="text-sm text-muted-foreground">Nenhum negócio aberto {aba === "perto" ? "perto do fechamento" : "no funil"}.</p>
        ) : (
          <>
            <div className="flex h-3 gap-px overflow-hidden rounded-full bg-secondary" role="img" aria-label={ORDEM.map((o) => `${o.label} ${pct(dist[o.key].negocios, total)}`).join(", ")} onMouseLeave={() => setFoco(null)}>
              {ORDEM.map((o) =>
                dist[o.key].negocios > 0 ? (
                  <div
                    key={o.key}
                    title={`${o.label}: ${pct(dist[o.key].negocios, total)}`}
                    onMouseEnter={() => setFoco(o.key)}
                    onClick={() => setAberta(o.key)}
                    className={cn("h-full cursor-pointer transition-[width,opacity] duration-300 ease-cupola", o.cor, apagado(o.key) && "opacity-40")}
                    style={{ width: `${(dist[o.key].negocios / total) * 100}%` }}
                  />
                ) : null,
              )}
            </div>
            <ul className="space-y-1" onMouseLeave={() => setFoco(null)}>
              {ORDEM.map((o) => (
                <li key={o.key}>
                  <button
                    type="button"
                    disabled={dist[o.key].negocios === 0}
                    onClick={() => setAberta(o.key)}
                    onMouseEnter={() => setFoco(dist[o.key].negocios > 0 ? o.key : null)}
                    className={cn(
                      "group -mx-2 flex w-[calc(100%+1rem)] items-baseline justify-between gap-3 rounded-lg px-2 py-1 text-left text-sm transition-[background-color,opacity] duration-300 disabled:cursor-default",
                      foco === o.key && "bg-secondary/60",
                      apagado(o.key) && "opacity-60",
                    )}
                  >
                  <span className={cn("inline-flex min-w-0 items-center gap-2 font-medium", o.key === "sem" && "text-warn")}>
                    <span className={cn("h-2.5 w-2.5 shrink-0 rounded-full", o.cor)} />
                    <span className="truncate group-enabled:group-hover:underline">{o.label}</span>
                  </span>
                  <span className="shrink-0 tabular-nums">
                    <span className="font-semibold">{pct(dist[o.key].negocios, total)}</span>
                    <span className="text-muted-foreground">
                      {" "}· {int(dist[o.key].negocios)} {dist[o.key].negocios === 1 ? "negócio" : "negócios"} · {brlShort(dist[o.key].valor)}
                    </span>
                  </span>
                  </button>
                </li>
              ))}
            </ul>
          </>
        )}
      </CardContent>
      <Sheet open={aberta != null} onOpenChange={(o) => !o && setAberta(null)}>
        <SheetContent className="w-full overflow-y-auto sm:max-w-md">
          <SheetHeader>
            <SheetTitle>{rotulo}</SheetTitle>
            <SheetDescription>
              {aba === "perto" ? `Perto do fechamento (${etapas.join(" e ")})` : "Funil todo"} · {int(doPainel.length)} {doPainel.length === 1 ? "negócio aberto" : "negócios abertos"} · {brlShort(doPainel.reduce((t, n) => t + n.valor, 0))}
            </SheetDescription>
          </SheetHeader>
          <ul className="mt-4 divide-y">
            {doPainel.map((n) => (
              <li key={n.id} className="flex items-start justify-between gap-3 py-2.5 text-sm">
                <div className="min-w-0">
                  {crmAccount && n.pipedriveDealId ? (
                    <a href={`https://${crmAccount}.pipedrive.com/deal/${n.pipedriveDealId}`} target="_blank" rel="noreferrer" className="block truncate font-medium hover:underline">
                      {n.empresa}
                    </a>
                  ) : (
                    <div className="truncate font-medium">{n.empresa}</div>
                  )}
                  <div className="text-[11px] text-muted-foreground">
                    {n.etapa ?? <span className="text-warn">sem etapa no Pipedrive</span>} · {n.responsavel ? nomes.get(n.responsavel) ?? n.responsavel : "sem responsável"}
                  </div>
                </div>
                <div className="shrink-0 text-right font-semibold tabular-nums">{n.valor > 0 ? brlShort(n.valor) : <span className="text-[11px] font-normal text-warn">sem valor no Pipedrive</span>}</div>
              </li>
            ))}
          </ul>
        </SheetContent>
      </Sheet>
    </Card>
  );
}
