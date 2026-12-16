import { useMemo, useState } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Chip } from "@/components/Chip";
import { parseCoupon } from "@/lib/coupons";
import { chaveEmpresa, comprouEvento, formatPhone, visibleContact, type EventRef, type Person } from "@/lib/buyers";
import { cn } from "@/lib/utils";

const int = (n: number) => n.toLocaleString("pt-BR");
const PAGE = 100;

type Escopo = "todos" | "veio" | "nao";
type Marca = "cupom" | "visita";

interface PeopleTableProps {
  people: Person[];
  eventSlug: string;
  // Edição anterior (ex.: Summit 2026): cada pessoa leva a etiqueta de que veio ou não nela.
  anterior: EventRef | null;
  // Empresas (chave normalizada) que estiveram na edição anterior: marca as vendas faturadas, uma linha por empresa.
  empresasAnteriores: Set<string>;
  // Visualizador: sem e-mail e telefone.
  semContatos?: boolean;
  // Quem comprou visita avulsa neste evento: e-mail ou nome (minúsculo, sem acento) → quantidade de visitas.
  visitasAvulsas?: Map<string, number>;
}

// Lista de quem comprou o evento selecionado (Sympla aprovada ou venda faturada), com a etiqueta de quem veio ou não na
// edição anterior. Quem não comprou este evento não aparece.
export function PeopleTable({ people, eventSlug, anterior, empresasAnteriores, semContatos = false, visitasAvulsas }: PeopleTableProps) {
  const [busca, setBusca] = useState("");
  const [escopo, setEscopo] = useState<Escopo>("todos");
  const [marcas, setMarcas] = useState<Set<Marca>>(new Set());
  const [limite, setLimite] = useState(PAGE);

  const linhas = useMemo(
    () =>
      people
        .filter((p) => comprouEvento(p, eventSlug))
        .map((p) => {
          // Faturado entra como empresa: vale a empresa ter vindo na edição anterior.
          const veio = !anterior
            ? false
            : p.invoiced
              ? empresasAnteriores.has(chaveEmpresa(p.companies[0] ?? p.name) ?? "")
              : !!p.events[anterior.slug];
          // Cupons deste evento primeiro; os de outros eventos aparecem ao passar o mouse.
          const eventosDaPessoa = Object.values(p.events)
            .map((e) => e.event)
            .sort((a, b) => Number(b.slug === eventSlug) - Number(a.slug === eventSlug) || b.endDate.localeCompare(a.endDate));
          const cupons = eventosDaPessoa
            .flatMap((ev) =>
              Array.from(p.events[ev.slug].coupons).map((c) => ({ code: parseCoupon(c)?.code ?? c, evento: ev.label, atual: ev.slug === eventSlug })),
            )
            .filter((c, i, arr) => arr.findIndex((x) => x.code === c.code && x.evento === c.evento) === i);
          const chaveNome = p.name.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/\s+/g, " ").trim();
          const visitas = visitasAvulsas ? (p.emails.map((e) => visitasAvulsas.get(e.toLowerCase())).find(Boolean) ?? visitasAvulsas.get(chaveNome) ?? 0) : 0;
          return { p, veio, cupons, visitas };
        }),
    [people, eventSlug, anterior, empresasAnteriores, visitasAvulsas],
  );

  const termo = busca.trim().toLowerCase();
  const digitos = termo.replace(/\D/g, "");
  const casaBusca = (p: Person) =>
    !termo ||
    p.name.toLowerCase().includes(termo) ||
    p.companies.some((c) => c.toLowerCase().includes(termo)) ||
    (p.invoiced?.seller ?? "").toLowerCase().includes(termo) ||
    (!semContatos && (p.emails.some((e) => visibleContact(e)?.includes(termo)) || (digitos.length >= 4 && p.phones.some((t) => visibleContact(t)?.includes(digitos)))));

  type Linha = (typeof linhas)[number];
  const casaEscopo = (l: Linha, e: Escopo) => e === "todos" || (e === "veio") === l.veio;
  const casaMarcas = (l: Linha) => (!marcas.has("cupom") || l.cupons.length > 0) && (!marcas.has("visita") || l.visitas > 0);

  const lista = useMemo(
    () =>
      linhas
        .filter((l) => casaEscopo(l, escopo) && casaMarcas(l) && casaBusca(l.p))
        .sort((a, b) => Number(b.veio) - Number(a.veio) || a.p.name.localeCompare(b.p.name, "pt-BR")),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [linhas, escopo, marcas, termo],
  );

  const contaEscopo = (e: Escopo) => linhas.filter((l) => casaEscopo(l, e) && casaMarcas(l) && casaBusca(l.p)).length;
  const contaMarca = (m: Marca) =>
    linhas.filter((l) => casaEscopo(l, escopo) && casaBusca(l.p) && (m === "cupom" ? l.cupons.length > 0 : l.visitas > 0)).length;

  const trocarMarca = (m: Marca) => {
    setMarcas((atual) => {
      const nova = new Set(atual);
      if (nova.has(m)) nova.delete(m);
      else nova.add(m);
      return nova;
    });
    setLimite(PAGE);
  };

  const escopos: [Escopo, string][] = anterior
    ? [
        ["todos", "Todos"],
        ["veio", `Vieram ao ${anterior.label}`],
        ["nao", `Não vieram ao ${anterior.label}`],
      ]
    : [];
  const marcasDisponiveis: [Marca, string][] = [
    ["cupom", "Usaram cupom"],
    ...(visitasAvulsas && visitasAvulsas.size > 0 ? ([["visita", "Visita avulsa"]] as [Marca, string][]) : []),
  ];

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <Input
            value={busca}
            onChange={(e) => { setBusca(e.target.value); setLimite(PAGE); }}
            placeholder={semContatos ? "Buscar por nome ou empresa" : "Buscar por nome, empresa, e-mail ou telefone"}
            className="h-10 w-full max-w-sm rounded-full bg-card"
          />
          {escopos.length > 0 && (
            <div className="inline-flex flex-wrap items-center gap-0.5 rounded-[18px] border bg-secondary p-1">
              {escopos.map(([e, rotulo]) => (
                <button
                  key={e}
                  type="button"
                  onClick={() => { setEscopo(e); setLimite(PAGE); }}
                  className={cn(
                    "rounded-full px-3 py-1.5 text-xs font-semibold transition-colors duration-150",
                    escopo === e ? "bg-foreground text-background" : "text-muted-foreground hover:bg-card hover:text-foreground",
                  )}
                >
                  {rotulo} <span className="tabular-nums opacity-70">{int(contaEscopo(e))}</span>
                </button>
              ))}
            </div>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs text-muted-foreground">Filtrar:</span>
          {marcasDisponiveis.map(([m, rotulo]) => (
            <button
              key={m}
              type="button"
              aria-pressed={marcas.has(m)}
              onClick={() => trocarMarca(m)}
              className={cn(
                "rounded-full border px-3 py-1 text-xs font-semibold transition-colors duration-150",
                marcas.has(m) ? "border-primary bg-primary text-primary-foreground" : "bg-card text-foreground/75 hover:border-line-strong hover:text-foreground",
              )}
            >
              {rotulo} <span className="tabular-nums opacity-70">{int(contaMarca(m))}</span>
            </button>
          ))}
        </div>
      </div>

      <Card>
        <CardContent className="overflow-x-auto p-0">
          {lista.length === 0 ? (
            <p className="py-12 text-center text-sm text-muted-foreground">
              {linhas.length === 0 ? "Ninguém comprou este evento ainda." : "Ninguém encontrado com esses filtros."}
            </p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="min-w-[200px]">Nome</TableHead>
                  <TableHead>Empresa</TableHead>
                  {!semContatos && <TableHead>E-mail</TableHead>}
                  {!semContatos && <TableHead>Telefone</TableHead>}
                  {anterior && <TableHead>{anterior.label}</TableHead>}
                  <TableHead>Cupom</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {lista.slice(0, limite).map(({ p, veio, cupons, visitas }) => (
                  <TableRow key={p.id}>
                    <TableCell className="font-medium">
                      <span className="flex items-center gap-1.5">
                        <span className="block max-w-[170px] truncate">{p.name}</span>
                        {p.invoiced && <Chip variant="blue" className="shrink-0">Faturado</Chip>}
                        {visitas > 0 && <Chip variant="lavender" className="shrink-0">{visitas === 1 ? "Visita avulsa" : `${visitas} visitas avulsas`}</Chip>}
                      </span>
                    </TableCell>
                    <TableCell className="max-w-[170px] truncate text-foreground/80" title={p.companies.join(", ")}>
                      {p.companies[0] ?? "—"}
                    </TableCell>
                    {!semContatos && (
                      <TableCell className="max-w-[210px] truncate text-foreground/80" title={p.emails.map(visibleContact).filter(Boolean).join(", ")}>
                        {visibleContact(p.emails[0]) ?? "—"}
                      </TableCell>
                    )}
                    {!semContatos && (
                      <TableCell className="whitespace-nowrap tabular-nums text-foreground/80">{visibleContact(p.phones[0]) ? formatPhone(p.phones[0]) : "—"}</TableCell>
                    )}
                    {anterior && (
                      <TableCell className="whitespace-nowrap">
                        {veio ? (
                          <Chip variant="ok">{p.invoiced ? "Empresa veio" : "Veio"}</Chip>
                        ) : (
                          <Chip variant="neutral">{p.invoiced ? "Empresa não veio" : "Não veio"}</Chip>
                        )}
                      </TableCell>
                    )}
                    <TableCell className="whitespace-nowrap">
                      {/* Faturado: não tem cupom, mostra quem vendeu. Sympla: um cupom só, os demais no hover. */}
                      {p.invoiced ? (
                        <span className="font-medium text-foreground/80">{p.invoiced.seller ?? "—"}</span>
                      ) : cupons.length === 0 ? (
                        <span className="text-muted-foreground">—</span>
                      ) : (
                        <span
                          title={cupons.map((c) => `${c.code} (${c.evento})`).join("\n")}
                          className={cn(
                            "inline-block max-w-[180px] truncate rounded-md px-1.5 py-0.5 align-middle font-mono text-[11px]",
                            cupons[0].atual ? "bg-data-blue/10 text-data-blue" : "bg-secondary text-muted-foreground",
                          )}
                        >
                          {cupons[0].code}
                          {!cupons[0].atual && <span className="ml-1 font-sans opacity-70">{cupons[0].evento}</span>}
                        </span>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
      {lista.length > limite && (
        <div className="text-center">
          <Button variant="outline" onClick={() => setLimite((l) => l + PAGE)}>
            Mostrar mais ({int(lista.length - limite)} restantes)
          </Button>
        </div>
      )}
    </div>
  );
}
