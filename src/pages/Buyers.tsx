import { useMemo, useState } from "react";
import { useAuth } from "@/hooks/useAuth";
import { useEvent } from "@/hooks/useEvent";
import { PageHeader } from "@/components/PageHeader";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsTrigger } from "@/components/ui/tabs";
import { InfoTip } from "@/components/InfoTip";
import { SlidingTabsList } from "@/components/dashboard/SlidingTabsList";
import { ProfileCharts } from "@/components/buyers/ProfileCharts";
import { PeopleTable } from "@/components/buyers/PeopleTable";
import { useAllTimeTicketSales, useFormAnswerCounts } from "@/hooks/useDashboardData";
import { useBuyersData } from "@/hooks/useBuyersData";
import { chaveEmpresa, comprouEvento, edicaoAnterior, empresasDoEvento, eventRef } from "@/lib/buyers";
import { METRIC_INFO } from "@/lib/metricInfo";
import { faturadosDasVendas, invoicedPeople } from "@/lib/currentBuyers";
import { origemDaVisita } from "@/lib/visitBoard";

const int = (n: number) => n.toLocaleString("pt-BR");

function Kpi({ title, info, value }: { title: string; info: string; value: number }) {
  return (
    <Card className="col-span-6 flex flex-col gap-2 p-5 lg:col-span-3">
      <div className="flex items-center gap-2 text-[13px] font-semibold text-foreground/75">
        {title} <InfoTip title={title} text={METRIC_INFO[info]} />
      </div>
      <div className="text-[clamp(26px,2.6vw,34px)] font-semibold leading-none tracking-[-0.035em]">{int(value)}</div>
    </Card>
  );
}

// A equipe de vendas vê só a lista para buscar e abordar; os demais veem a página completa.
export default function Buyers() {
  return <FullBuyers />;
}

// Perfil de quem vem ao evento (todos) e a lista de pessoas com filtros (só administradores).
// A lista de pessoas é a mesma para todos os papéis; o papel só decide o que aparece (contatos só para
// administradores; indicadores e perfil para administradores e visualizadores; equipe de vendas vê a lista).
function FullBuyers() {
  const { canViewAll: isAdmin, isAdmin: ehAdmin, isSeller } = useAuth();
  const { event } = useEvent();
  const [aba, setAba] = useState("perfil");
  const perfilTickets = useAllTimeTicketSales(event.sympla_event_id ?? "");
  const perfilRespostas = useFormAnswerCounts(event.sympla_event_id ?? "");

  const { dados, people, companies, eventos } = useBuyersData();

  // Faturados internos (Pipedrive) entram na lista como uma linha por empresa, com quem vendeu no lugar do cupom.
  const faturados = useMemo(() => {
    const { faturados: inv, resgatados } = faturadosDasVendas((perfilTickets.data ?? []) as any[]);
    return invoicedPeople(inv, resgatados, eventRef(event));
  }, [perfilTickets.data, event]);
  // Quem comprou visita avulsa (aprovada) neste evento, por e-mail e por nome, para o selo e o filtro da lista.
  const visitasAvulsas = useMemo(() => {
    const mapa = new Map<string, number>();
    ((perfilTickets.data ?? []) as any[]).forEach((t) => {
      if (String(t.status ?? "").toLowerCase() !== "approved" || origemDaVisita(t.ticket_type) !== "avulsa") return;
      const q = t.quantity || 0;
      const nome = String(t.buyer_name ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\s+/g, " ").trim();
      [String(t.buyer_email ?? "").trim().toLowerCase(), nome].filter(Boolean).forEach((k) => mapa.set(k, (mapa.get(k) ?? 0) + q));
    });
    return mapa;
  }, [perfilTickets.data]);
  const pessoasDaLista = useMemo(() => [...people, ...faturados], [people, faturados]);

  // Quem comprou o evento selecionado e quem dessas pessoas e empresas veio à edição anterior (ex.: Summit 2026).
  const anterior = useMemo(() => edicaoAnterior(eventos, event.slug), [eventos, event.slug]);
  const empresasAnteriores = useMemo(() => (anterior ? empresasDoEvento(companies, anterior.slug) : new Set<string>()), [companies, anterior]);
  const kpis = useMemo(() => {
    const compraram = people.filter((p) => comprouEvento(p, event.slug));
    const ids = new Set(compraram.map((p) => p.id));
    // Empresa comprou quando alguém dela comprou; as faturadas entram pela empresa do negócio.
    const empresas = new Map<string, boolean>();
    companies.forEach((c) => {
      const e = c.events[event.slug];
      const k = chaveEmpresa(c.name);
      if (e && k && Array.from(e.people).some((id) => ids.has(id))) empresas.set(k, !!anterior && !!c.events[anterior.slug]);
    });
    faturados.forEach((f) => {
      const k = chaveEmpresa(f.companies[0] ?? f.name);
      if (k && !empresas.has(k)) empresas.set(k, empresasAnteriores.has(k));
    });
    return {
      pessoas: compraram.length,
      voltaram: anterior ? compraram.filter((p) => p.events[anterior.slug]).length : 0,
      empresas: empresas.size,
      empresasVoltaram: Array.from(empresas.values()).filter(Boolean).length,
    };
  }, [people, companies, faturados, event.slug, anterior, empresasAnteriores]);
  const rotuloEvento = eventRef(event).label;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Compradores"
        description={`Quem comprou o ${rotuloEvento}${isSeller ? "" : ", o perfil dessas pessoas"} e quem delas veio ${anterior ? `ao ${anterior.label}` : "à edição anterior"}.`}
      />

      {isAdmin && !isSeller && (
        <div className="grid grid-cols-12 gap-[14px]">
          {dados.isLoading ? (
            <Skeleton className="col-span-12 h-28" />
          ) : (
            <>
              <Kpi title={`Compraram o ${rotuloEvento}`} info="Compraram o evento" value={kpis.pessoas} />
              <Kpi title={anterior ? `Vieram ao ${anterior.label}` : "Vieram à edição anterior"} info="Vieram à edição anterior" value={kpis.voltaram} />
              <Kpi title="Empresas que compraram" info="Empresas que compraram" value={kpis.empresas} />
              <Kpi title={anterior ? `Empresas que vieram ao ${anterior.label}` : "Empresas da edição anterior"} info="Empresas da edição anterior" value={kpis.empresasVoltaram} />
            </>
          )}
        </div>
      )}

      <Tabs value={aba} onValueChange={setAba}>
        {isAdmin && !isSeller && (
          <SlidingTabsList value={aba} className="mb-4">
            {[
              ["perfil", "Perfil"],
              ["pessoas", "Pessoas"],
            ].map(([v, l]) => (
              <TabsTrigger key={v} value={v} className="relative z-[1] data-[state=active]:bg-transparent data-[state=active]:text-background">
                {l}
              </TabsTrigger>
            ))}
          </SlidingTabsList>
        )}

        <TabsContent value={isSeller ? "__equipe" : "perfil"} className="mt-0">
          <div className="rounded-[28px] border bg-bg-alt/85 p-3 sm:p-5">
            {perfilTickets.isLoading ? (
              <Skeleton className="h-80" />
            ) : (
              <ProfileCharts
                tickets={perfilTickets.data ?? []}
                formAnswers={perfilRespostas.data ?? []}
                {...(isAdmin && dados.data ? { people, companies, eventos, eventSlug: event.slug } : {})}
              />
            )}
          </div>
        </TabsContent>

        {(isAdmin || isSeller) && (
          <TabsContent value={isSeller ? aba : "pessoas"} className="mt-0">
            {dados.isLoading ? (
              <Skeleton className="h-96" />
            ) : (
              <PeopleTable
                people={pessoasDaLista}
                eventSlug={event.slug}
                anterior={anterior}
                empresasAnteriores={empresasAnteriores}
                semContatos={!ehAdmin || isSeller}
                visitasAvulsas={visitasAvulsas}
              />
            )}
          </TabsContent>
        )}

      </Tabs>
    </div>
  );
}
