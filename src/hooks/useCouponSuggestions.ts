import { useEffect, useMemo } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useEvent } from "@/hooks/useEvent";
import { COUPON_PEOPLE_KEY, useCouponPeople, type CouponPersonRow } from "@/hooks/useCouponPeople";
import { useEventBatches } from "@/hooks/useEventBatches";
import { withBatchByDate } from "@/lib/batches";
import { normalizeCode } from "@/lib/coupons";
import { couponSuggestions } from "@/lib/couponSuggestions";
import { fetchAllPages } from "@/lib/fetchPages";

const CINCO_MIN = 5 * 60 * 1000;
// Códigos marcados como "Não é da equipe" (a tabela ainda não está nos tipos gerados pelo Lovable).
const RECUSADOS_KEY = ["coupon-dismissals"];
const recusados = () => (supabase as any).from("coupon_dismissals");
const SEM_PESSOAS: CouponPersonRow[] = [];
const SEM_EMAILS: Record<string, string> = {};

// Cupons à espera de aprovação no evento aberto. Leitura própria e leve (só vendas com cupom), para valer em qualquer tela.
export function useCouponSuggestions() {
  const { event } = useEvent();
  const people = useCouponPeople();
  const lotes = useEventBatches();
  const queryClient = useQueryClient();
  const eventId = event.sympla_event_id ?? "";
  const vendas = useQuery({
    queryKey: ["coupon-suggestions", eventId],
    enabled: !!eventId,
    refetchInterval: CINCO_MIN,
    queryFn: () =>
      fetchAllPages((from, to) =>
        supabase.from("ticket_sales").select("coupon_code, status, quantity, total_price, unit_price, ticket_type, sold_at")
          .eq("event_id", eventId).not("coupon_code", "is", null).not("sympla_order_id", "like", "pendente-%").order("id").range(from, to),
      { throwOnError: true }),
  });

  const dispensados = useQuery({
    queryKey: RECUSADOS_KEY,
    queryFn: async (): Promise<string[]> => {
      const { data, error } = await recusados().select("code");
      if (error) throw error;
      return (data ?? []).map((r: { code: string }) => r.code);
    },
  });

  // Outro administrador decidiu: a ficha ou a lista de recusados muda, o log avisa e o aviso some desta tela também.
  useEffect(() => {
    const canal = supabase
      .channel(`cupons-${Math.random().toString(36).slice(2)}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "logs_atividade", filter: "entidade=in.(coupon_people,coupon_dismissals)" }, () => {
        queryClient.invalidateQueries({ queryKey: COUPON_PEOPLE_KEY });
        queryClient.invalidateQueries({ queryKey: RECUSADOS_KEY });
      })
      .subscribe();
    return () => {
      supabase.removeChannel(canal);
    };
  }, [queryClient]);

  // Espera o cadastro vir do banco: com a cópia guardada no navegador, um cupom já aprovado voltaria a aparecer.
  const pronto = people.isFetchedAfterMount;
  // Lote pela data da venda, a mesma regra do ranking. Sem calendário, vale o lote do nome do ingresso.
  const suggestions = useMemo(() => {
    if (!pronto || !vendas.data || !people.data || lotes.isLoading || dispensados.isLoading) return [];
    const calendario = (lotes.data ?? []).filter((l) => l.event_id === event.id);
    return couponSuggestions(calendario.length ? withBatchByDate(vendas.data, calendario) : vendas.data, people.data, dispensados.data);
  }, [pronto, vendas.data, people.data, lotes.isLoading, lotes.data, dispensados.isLoading, dispensados.data, event.id]);

  // E-mail das contas, para identificar quem ainda não tem cupom na ficha. Só é lido quando há cupom esperando.
  const contas = useQuery({
    queryKey: ["coupon-suggestions-emails"],
    enabled: suggestions.length > 0,
    staleTime: Infinity,
    queryFn: async () => {
      const { data, error } = await supabase.functions.invoke("manage-user", { body: { action: "list_users" } });
      if (error) throw error;
      return Object.fromEntries(((data?.users ?? []) as { id: string; email: string | null }[]).map((u) => [u.id, u.email ?? ""]));
    },
  });

  const atualizar = () =>
    Promise.all([queryClient.invalidateQueries({ queryKey: COUPON_PEOPLE_KEY }), queryClient.invalidateQueries({ queryKey: RECUSADOS_KEY })]);
  // Toda gravação pede as linhas de volta: sem permissão, o banco não devolve erro, só nenhuma linha.
  // A janela só mostra "feito" depois disso e de o painel reler o cadastro.
  const gravar = async (acao: () => Promise<void>) => {
    try {
      await acao();
    } finally {
      await atualizar();
    }
  };
  const lerFichas = async () => {
    const { data, error } = await supabase.from("coupon_people").select("id, name, codes");
    if (error) throw error;
    return data;
  };
  const gravarCupons = async (id: string, codes: string[]) => {
    const r = await supabase.from("coupon_people").update({ codes }).eq("id", id).select("id");
    if (r.error) throw r.error;
    if (!r.data?.length) throw new Error("Você não tem permissão para alterar este cupom.");
  };
  const tem = (codes: string[] | null, code: string) => (codes ?? []).some((c) => normalizeCode(c) === code);

  // Aprovar = incluir o código na ficha. O banco registra no log quem aprovou, com o antes e o depois.
  const approve = (code: string, person: CouponPersonRow) =>
    gravar(async () => {
      const fichas = await lerFichas();
      const dono = fichas.find((p) => tem(p.codes, code));
      if (dono?.id === person.id) return;
      if (dono) throw new Error(`Não foi alterado: outro administrador já confirmou ${code} para ${dono.name}.`);
      const ficha = fichas.find((p) => p.id === person.id);
      if (!ficha) throw new Error("Esta ficha não existe mais. Atualize a página.");
      await gravarCupons(person.id, [...(ficha.codes ?? []), code]);
    });

  // "Não é da equipe": só tira o aviso de todos os administradores. Quem recusou fica no log.
  const dismiss = (code: string) =>
    gravar(async () => {
      const { error } = await recusados().insert({ code });
      // 23505: outro administrador já recusou o mesmo cupom.
      if (error && error.code !== "23505") throw error;
    });

  // Desfaz a decisão que acabou de ser tomada: tira o código da ficha ou da lista de recusados.
  const undo = (code: string, person: CouponPersonRow | null) =>
    gravar(async () => {
      if (!person) {
        const { data, error } = await recusados().delete().eq("code", code).select("code");
        if (error) throw error;
        if (!data?.length) throw new Error("Não foi possível desfazer. Atualize a página.");
        return;
      }
      const ficha = (await lerFichas()).find((p) => p.id === person.id);
      if (ficha && tem(ficha.codes, code)) await gravarCupons(ficha.id, ficha.codes.filter((c) => normalizeCode(c) !== code));
    });

  // Decisão já gravada para um código: nome da pessoa, "fora" (não é da equipe) ou null.
  const decisionOf = (code: string): { owner: string } | "fora" | null => {
    const dono = people.data?.find((p) => tem(p.codes, code));
    if (dono) return { owner: dono.name };
    return dispensados.data?.includes(code) ? "fora" : null;
  };

  return { suggestions, people: people.data ?? SEM_PESSOAS, emails: contas.data ?? SEM_EMAILS, approve, dismiss, undo, decisionOf, checkedAt: vendas.dataUpdatedAt };
}
