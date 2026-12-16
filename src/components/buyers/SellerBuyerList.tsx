import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useEvent } from "@/hooks/useEvent";
import { useAllTimeTicketSales } from "@/hooks/useDashboardData";
import { PageHeader } from "@/components/PageHeader";
import { Skeleton } from "@/components/ui/skeleton";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { buildBuyers, chaveEmpresa, edicaoAnterior, empresasDoEvento, eventRef, normName } from "@/lib/buyers";
import { loadViewerBuyers } from "@/hooks/useBuyersData";
import { Chip } from "@/components/Chip";
import { currentBuyers, faturadosDasVendas } from "@/lib/currentBuyers";

// Lista da equipe: só quem já comprou o evento selecionado (Sympla + faturados). Atualiza sozinha.
const CINCO_MIN = 5 * 60 * 1000;

export function SellerBuyerList() {
  const { event } = useEvent();
  const [busca, setBusca] = useState("");

  const participantes = useQuery({
    queryKey: ["equipe-compradores", event.slug],
    staleTime: 60 * 1000,
    refetchInterval: CINCO_MIN,
    // Este evento e os anteriores (sem contatos), para marcar quem veio na edição anterior.
    queryFn: () => loadViewerBuyers(event.slug),
  });
  const atual = useMemo(() => participantes.data?.find((d) => d.event.slug === event.slug)?.rows ?? [], [participantes.data, event.slug]);
  const { anterior, nomesAnteriores, empresasAnteriores } = useMemo(() => {
    const dados = participantes.data ?? [];
    const ant = edicaoAnterior(dados.map((d) => d.event), event.slug);
    const { people, companies } = buildBuyers(dados);
    return {
      anterior: ant,
      nomesAnteriores: new Set(ant ? (people.filter((p) => p.events[ant.slug]).map((p) => normName(p.name)).filter(Boolean) as string[]) : []),
      empresasAnteriores: ant ? empresasDoEvento(companies, ant.slug) : new Set<string>(),
    };
  }, [participantes.data, event.slug]);
  const vendas = useAllTimeTicketSales(event.sympla_event_id ?? "");

  const linhas = useMemo(() => {
    // Faturado: na coluna Cupom aparece quem vendeu (nome cadastrado em Cupons, ex. "Leticia B", ou o primeiro nome).
    const { faturados, resgatados } = faturadosDasVendas((vendas.data ?? []) as any[]);
    return currentBuyers(atual, faturados, resgatados).map((l) => ({
      ...l,
      // Pessoa: pelo nome completo. Faturado (linha da empresa): pela empresa.
      veio: !!anterior && (l.origem === "Faturado" ? empresasAnteriores.has(chaveEmpresa(l.empresa ?? l.nome) ?? "") : nomesAnteriores.has(normName(l.nome) ?? "")),
    }));
  }, [atual, vendas.data, anterior, nomesAnteriores, empresasAnteriores]);

  const termo = busca.trim().toLowerCase();
  const visiveis = linhas.filter(
    (l) => !termo || l.nome.toLowerCase().includes(termo) || (l.empresa ?? "").toLowerCase().includes(termo) || (l.cupom ?? "").toLowerCase().includes(termo),
  );
  const soma = (xs: typeof linhas) => xs.reduce((s, l) => s + l.ingressos, 0);
  const ano = eventRef(event).year;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Compradores"
        description={`Quem já comprou ${ano}, na Sympla ou em venda faturada, e se veio${anterior ? ` ao ${anterior.label}` : " à edição anterior"}. Nas vendas faturadas, a coluna Cupom mostra quem vendeu.`}
      />
      {participantes.isLoading || vendas.isLoading ? (
        <Skeleton className="h-96" />
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-3">
            <Input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar por nome ou empresa" className="max-w-md rounded-full" />
            <span className="text-[13px] font-semibold text-foreground/75">{soma(linhas)} ingressos</span>
          </div>
          <Card className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-sm">
              <thead className="text-left text-muted-foreground">
                <tr className="border-b">
                  <th className="px-5 py-3 font-medium">Nome</th>
                  <th className="px-5 py-3 font-medium">Empresa</th>
                  <th className="px-5 py-3 text-right font-medium">Ingressos</th>
                  <th className="px-5 py-3 font-medium">Origem</th>
                  {anterior && <th className="px-5 py-3 font-medium">{anterior.label}</th>}
                  <th className="px-5 py-3 font-medium">Cupom</th>
                </tr>
              </thead>
              <tbody>
                {visiveis.map((l) => (
                  <tr key={l.id} className="border-b last:border-0">
                    <td className="px-5 py-3 font-medium">{l.nome}</td>
                    <td className="max-w-[260px] truncate px-5 py-3 text-muted-foreground">{l.empresa ?? "—"}</td>
                    <td className="px-5 py-3 text-right">
                      <span className="tabular-nums">{l.ingressos}</span>
                    </td>
                    <td className="px-5 py-3 text-muted-foreground">{l.origem}</td>
                    {anterior && (
                      <td className="whitespace-nowrap px-5 py-3">
                        {l.veio ? <Chip variant="ok">{l.origem === "Faturado" ? "Empresa veio" : "Veio"}</Chip> : <Chip variant="neutral">{l.origem === "Faturado" ? "Empresa não veio" : "Não veio"}</Chip>}
                      </td>
                    )}
                    <td className="px-5 py-3 font-mono text-xs">{l.cupom ?? "—"}</td>
                  </tr>
                ))}
                {!visiveis.length && (
                  <tr>
                    <td colSpan={anterior ? 6 : 5} className="px-5 py-8 text-center text-muted-foreground">Ninguém encontrado.</td>
                  </tr>
                )}
              </tbody>
            </table>
          </Card>
        </>
      )}
    </div>
  );
}
