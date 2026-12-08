import { useEffect, useMemo } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useEvent } from "@/hooks/useEvent";
import { COUPON_PEOPLE_KEY, useCouponPeople, type CouponPersonRow } from "@/hooks/useCouponPeople";
import { normalizeCode } from "@/lib/coupons";
import { couponSuggestions } from "@/lib/couponSuggestions";
import { fetchAllPages } from "@/lib/fetchPages";
import { traduzirErro } from "@/lib/mensagensErro";

const CINCO_MIN = 5 * 60 * 1000;
class JaAprovado extends Error {}

// Cupons à espera de aprovação no evento aberto. Leitura própria e leve (só vendas com cupom), para valer em qualquer tela.
export function useCouponSuggestions() {
  const { event } = useEvent();
  const people = useCouponPeople();
  const queryClient = useQueryClient();
  const eventId = event.sympla_event_id ?? "";
  const vendas = useQuery({
    queryKey: ["coupon-suggestions", eventId],
    enabled: !!eventId,
    refetchInterval: CINCO_MIN,
    queryFn: () =>
      fetchAllPages((from, to) =>
        supabase.from("ticket_sales").select("coupon_code, status, quantity, total_price, unit_price, ticket_type")
          .eq("event_id", eventId).not("coupon_code", "is", null).not("sympla_order_id", "like", "pendente-%").order("id").range(from, to),
      { throwOnError: true }),
  });

  // Outro administrador decidiu: a ficha muda, o log avisa e o aviso some desta tela também.
  useEffect(() => {
    const canal = supabase
      .channel(`cupons-${Math.random().toString(36).slice(2)}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "logs_atividade", filter: "entidade=eq.coupon_people" }, () => {
        queryClient.invalidateQueries({ queryKey: COUPON_PEOPLE_KEY });
      })
      .subscribe();
    return () => {
      supabase.removeChannel(canal);
    };
  }, [queryClient]);

  // Espera o cadastro vir do banco: com a cópia guardada no navegador, um cupom já aprovado voltaria a aparecer.
  const pronto = people.isFetchedAfterMount;
  const suggestions = useMemo(
    () => (pronto && vendas.data && people.data ? couponSuggestions(vendas.data, people.data) : []),
    [pronto, vendas.data, people.data],
  );

  // Aprovar = incluir o código na ficha. O banco registra no log quem aprovou, com o antes e o depois.
  const approve = useMutation({
    mutationFn: async ({ code, person }: { code: string; person: CouponPersonRow }) => {
      const { data, error } = await supabase.from("coupon_people").select("id, name, codes");
      if (error) throw error;
      const dono = data.find((p) => (p.codes ?? []).some((c) => normalizeCode(c) === code));
      if (dono) throw new JaAprovado(`${code} já foi aprovado para ${dono.name}.`);
      const ficha = data.find((p) => p.id === person.id);
      if (!ficha) throw new Error("Esta ficha não existe mais. Atualize a página.");
      // .select() confirma a gravação: sem permissão, o banco não devolve erro, só nenhuma linha.
      const r = await supabase.from("coupon_people").update({ codes: [...(ficha.codes ?? []), code] }).eq("id", person.id).select("id");
      if (r.error) throw r.error;
      if (!r.data?.length) throw new Error("Você não tem permissão para aprovar este cupom.");
    },
    onSuccess: (_, { code, person }) => toast.success(`${code} aprovado. As vendas já contam para ${person.name}.`),
    onError: (e: Error) => (e instanceof JaAprovado ? toast.info(e.message) : toast.error(traduzirErro(e))),
    onSettled: () => queryClient.invalidateQueries({ queryKey: COUPON_PEOPLE_KEY }),
  });

  return { suggestions, approve };
}
