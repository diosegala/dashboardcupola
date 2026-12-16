import { useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { InfoTip } from "@/components/InfoTip";
import type { Prospect, TempKey } from "@/lib/sponsorshipExtra";
import { cn } from "@/lib/utils";
import { CardTabs } from "./CardTabs";
import { brlShort, int } from "./parts";

export const TEMPERATURE_INFO = {
  card: "Negócios abertos pela temperatura que o time marca no negócio do Pipedrive (quente, morno ou frio). A porcentagem conta todos os negócios abertos do recorte, inclusive os sem temperatura. Segue o filtro de responsável da Prospecção.",
  perto: "Só as etapas perto do fechamento: a partir da primeira etapa de negociação do funil. É onde o time marca a temperatura.",
  todo: "Todos os negócios abertos do funil, de Lead a Fechamento. Nas etapas iniciais a temperatura ainda não costuma ser marcada.",
};

const ORDEM: { key: TempKey; label: string; cor: string }[] = [
  { key: "quente", label: "Quente", cor: "bg-bad" },
  { key: "morno", label: "Morno", cor: "bg-chart-5" },
  { key: "frio", label: "Frio", cor: "bg-chart-4" },
  { key: "sem", label: "Sem temperatura no Pipedrive", cor: "bg-secondary" },
];

const pct = (n: number, total: number) => (total > 0 ? `${Math.round((n / total) * 100)}%` : "—");

export function SponsorTemperatureCard({ data, className }: { data: Prospect; className?: string }) {
  const [aba, setAba] = useState<"perto" | "todo">("perto");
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
            {total > 0 && data.temperaturaFonte != null && <> · {pct(marcados, total)} com temperatura</>}
          </p>
        </div>
        <CardTabs
          value={aba}
          onChange={(v) => setAba(v as typeof aba)}
          tabs={[
            { value: "perto", label: "Perto do fechamento", info: TEMPERATURE_INFO.perto },
            { value: "todo", label: "Funil todo", info: TEMPERATURE_INFO.todo },
          ]}
        />
      </CardHeader>
      <CardContent className="space-y-4">
        {data.temperaturaFonte == null ? (
          <p className="text-sm text-muted-foreground">O painel ainda não encontrou a temperatura dos negócios. Ler a conta do Pipedrive de novo na configuração do evento.</p>
        ) : total === 0 ? (
          <p className="text-sm text-muted-foreground">Nenhum negócio aberto {aba === "perto" ? "perto do fechamento" : "no funil"}.</p>
        ) : (
          <>
            <div className="flex h-3 overflow-hidden rounded-full bg-secondary" role="img" aria-label={ORDEM.map((o) => `${o.label} ${pct(dist[o.key].negocios, total)}`).join(", ")}>
              {ORDEM.map((o) =>
                dist[o.key].negocios > 0 ? (
                  <div key={o.key} className={cn("h-full transition-[width] duration-700 ease-cupola", o.cor)} style={{ width: `${(dist[o.key].negocios / total) * 100}%` }} />
                ) : null,
              )}
            </div>
            <ul className="space-y-2">
              {ORDEM.map((o) => (
                <li key={o.key} className="flex items-baseline justify-between gap-3 text-sm">
                  <span className={cn("inline-flex min-w-0 items-center gap-2 font-medium", o.key === "sem" && "text-warn")}>
                    <span className={cn("h-2.5 w-2.5 shrink-0 rounded-full", o.cor, o.key === "sem" && "border border-warn/60")} />
                    <span className="truncate">{o.label}</span>
                  </span>
                  <span className="shrink-0 tabular-nums">
                    <span className="font-semibold">{pct(dist[o.key].negocios, total)}</span>
                    <span className="text-muted-foreground">
                      {" "}· {int(dist[o.key].negocios)} {dist[o.key].negocios === 1 ? "negócio" : "negócios"} · {brlShort(dist[o.key].valor)}
                    </span>
                  </span>
                </li>
              ))}
            </ul>
          </>
        )}
      </CardContent>
    </Card>
  );
}
