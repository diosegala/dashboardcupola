import { useEffect, useMemo } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useEvent } from "@/hooks/useEvent";
import { COUPON_PEOPLE_KEY, useCouponPeople, type CouponPersonRow } from "@/hooks/useCouponPeople";
import { useEventBatches } from "@/hooks/useEventBatches";
import { withBatchByDate } from "@/lib/batches";
import { normalizeCode } from "@/lib/coupons";
import { couponSuggestions } from "@/lib/couponSuggestions";
import { fetchAllPages } from "@/lib/fetchPages";
import { traduzirErro } from "@/lib/mensagensErro";

const CINCO_MIN = 5 * 60 * 1000;
// Códigos marcados como "Não é da equipe" (a tabela ainda não está nos tipos gerados pelo Lovable).
const RECUSADOS_KEY = ["coupon-dismissals"];
const recusados = () => (supabase as any).from("coupon_dismissals");
const SEM_EMAILS: Record<string, string> = {};
class JaAprovado extends Error {}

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

  // E-mail das contas, para distinguir pessoas de mesmo nome. Só é lido quando há cupom esperando.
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

  // Aprovar = incluir o código na ficha. O banco registra no log quem aprovou, com o antes e o depois.
  const approve = useMutation({
    mutationFn: async ({ code, person }: { code: string; person: CouponPersonRow }) => {
      const { data, error } = await supabase.from("coupon_people").select("id, name, codes");
      if (error) throw error;
      const dono = data.find((p) => (p.codes ?? []).some((c) => normalizeCode(c) === code));
      if (dono) throw new JaAprovado(`${code} já foi confirmado para ${dono.name}.`);
      const ficha = data.find((p) => p.id === person.id);
      if (!ficha) throw new Error("Esta ficha não existe mais. Atualize a página.");
      // .select() confirma a gravação: sem permissão, o banco não devolve erro, só nenhuma linha.
      const r = await supabase.from("coupon_people").update({ codes: [...(ficha.codes ?? []), code] }).eq("id", person.id).select("id");
      if (r.error) throw r.error;
      if (!r.data?.length) throw new Error("Você não tem permissão para confirmar este cupom.");
    },
    onSuccess: (_, { code, person }) => toast.success(`${code} confirmado. As vendas já contam para ${person.name}.`),
    onError: (e: Error) => (e instanceof JaAprovado ? toast.info(e.message) : toast.error(traduzirErro(e))),
    onSettled: () => queryClient.invalidateQueries({ queryKey: COUPON_PEOPLE_KEY }),
  });

  // "Não é da equipe": só tira o aviso de todos os administradores. Quem recusou fica no log.
  const atualizarRecusados = () => queryClient.invalidateQueries({ queryKey: RECUSADOS_KEY });
  const desfazer = async (code: string) => {
    const { error } = await recusados().delete().eq("code", code);
    if (error) toast.error(traduzirErro(error));
    await atualizarRecusados();
  };
  const dismiss = useMutation({
    mutationFn: async (code: string) => {
      const { error } = await recusados().insert({ code });
      // 23505: outro administrador já recusou o mesmo cupom.
      if (error && error.code !== "23505") throw error;
    },
    onSuccess: (_, code) => toast.success(`${code} não é da equipe. O aviso saiu para todos os administradores.`, { duration: 10000, action: { label: "Desfazer", onClick: () => void desfazer(code) } }),
    onError: (e: Error) => toast.error(traduzirErro(e)),
    onSettled: atualizarRecusados,
  });

  return { suggestions, emails: contas.data ?? SEM_EMAILS, approve, dismiss, checkedAt: vendas.dataUpdatedAt };
}
