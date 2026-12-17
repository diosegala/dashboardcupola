import { useEffect, useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { traduzirErro } from "@/lib/mensagensErro";
import { ehProdutoDeIngresso, marcaDoEvento, parametrosDoEvento, type ParametrosEvento } from "@/lib/eventParams";
import type { EventRow } from "@/hooks/useEvent";
import { EMPTY_DRAFT, rowFromDraft } from "@/lib/sponsorship";

const int = (n: number) => n.toLocaleString("pt-BR");

// Como o evento aparece nas contas ligadas ao painel. A conta de cada sistema é uma só (tela Integrações); aqui fica
// o que identifica este evento dentro delas. Junto, uma conferência do que cada sistema reconhece com esses valores.
export function EventSystemsConfig({ event, open, onClose }: { event: EventRow | null; open: boolean; onClose: () => void }) {
  const qc = useQueryClient();
  const eventId = event?.id ?? "";
  const salvo = useQuery({
    queryKey: ["event_systems", eventId],
    enabled: open && !!eventId,
    queryFn: async () => {
      const { data, error } = await supabase.from("sponsorship_config").select("crm_account, field_mapping").eq("event_id", eventId).maybeSingle();
      if (error) throw error;
      return { existe: !!data, account: data?.crm_account?.trim() || null, mapping: (data?.field_mapping ?? {}) as Record<string, any> };
    },
  });
  const [form, setForm] = useState<ParametrosEvento>({ nome: "", sigla: "", produtoIngresso: "" });
  const [salvando, setSalvando] = useState(false);
  useEffect(() => {
    if (!salvo.data || !event) return;
    const efetivo = parametrosDoEvento(event.name, salvo.data.mapping?._config?.evento);
    setForm(efetivo ?? { nome: "", sigla: "", produtoIngresso: "" });
  }, [salvo.data, event]);

  const params = useMemo<ParametrosEvento | null>(() => (form.nome.trim() || form.sigla.trim() || form.produtoIngresso.trim() ? form : null), [form]);

  // Conferência: o que cada sistema reconhece com os valores do formulário (últimos 12 meses em anúncios e e-mails).
  const fontes = useQuery({
    queryKey: ["event_systems_fontes", salvo.data?.account ?? ""],
    enabled: open && !!salvo.data,
    staleTime: 5 * 60 * 1000,
    queryFn: async () => {
      const desde = new Date(Date.now() - 365 * 864e5).toISOString().slice(0, 10);
      const [produtos, emails, campanhas] = await Promise.all([
        salvo.data?.account
          ? supabase.from("crm_products").select("name").eq("crm_account", salvo.data.account).eq("kind", "product")
          : Promise.resolve({ data: [] as { name: string }[] }),
        supabase.from("email_campaigns").select("name, subject").gte("sent_at", desde).limit(2000),
        supabase.from("ad_metrics").select("campaign_name, source").gte("date", desde).limit(5000),
      ]);
      return {
        produtos: [...new Set(((produtos.data ?? []) as { name: string }[]).map((p) => p.name))],
        emails: ((emails.data ?? []) as any[]).map((e) => String(e.name || e.subject || "")),
        campanhas: [...new Set(((campanhas.data ?? []) as any[]).map((c) => `${c.source}|${c.campaign_name ?? ""}`))],
      };
    },
  });
  const conferencia = useMemo(() => {
    if (!fontes.data) return null;
    const marca = marcaDoEvento(params);
    const produtos = fontes.data.produtos.filter((n) => ehProdutoDeIngresso(n, params));
    return {
      produtos,
      emails: marca ? fontes.data.emails.filter((n) => marca.test(n)).length : 0,
      campanhas: marca ? fontes.data.campanhas.filter((c) => marca.test(c.split("|").slice(1).join("|"))).length : 0,
    };
  }, [fontes.data, params]);

  async function salvar() {
    if (!eventId || !salvo.data) return;
    setSalvando(true);
    const evento = { nome: form.nome.trim(), sigla: form.sigla.trim(), produtoIngresso: form.produtoIngresso.trim() };
    const mapping = { ...salvo.data.mapping, _config: { ...(salvo.data.mapping?._config ?? {}), evento } };
    const { error } = salvo.data.existe
      ? await supabase.from("sponsorship_config").update({ field_mapping: mapping } as any).eq("event_id", eventId)
      : await supabase.from("sponsorship_config").insert(rowFromDraft(eventId, { ...EMPTY_DRAFT, evento }, null) as any);
    setSalvando(false);
    if (error) return toast.error(traduzirErro(error));
    toast.success("Salvo. As telas deste evento já usam os novos valores.");
    qc.invalidateQueries({ queryKey: ["event_systems"] });
    qc.invalidateQueries({ queryKey: ["event_systems_params"] });
    qc.invalidateQueries({ queryKey: ["sponsorship_config"] });
    qc.invalidateQueries({ queryKey: ["ticket_sales_all_time"] });
    qc.invalidateQueries({ queryKey: ["email_campaigns_edicao"] });
    onClose();
  }

  const campo = (k: keyof ParametrosEvento, rotulo: string, ajuda: string, exemplo: string) => (
    <div className="space-y-1.5">
      <Label htmlFor={`sis-${k}`}>{rotulo}</Label>
      <Input id={`sis-${k}`} value={form[k]} placeholder={exemplo} onChange={(e) => {
        // Sigla: só letras e números, em maiúsculas (os colchetes e o número da edição o painel já entende sozinho).
        const v = k === "sigla" ? e.target.value.normalize("NFD").replace(/[^A-Za-z0-9]/g, "").toUpperCase() : e.target.value;
        setForm((f) => ({ ...f, [k]: v }));
      }} />
      <p className="text-xs text-muted-foreground">{ajuda}</p>
    </div>
  );

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-lg rounded-[24px]">
        <DialogHeader>
          <DialogTitle>Sistemas · {event?.name}</DialogTitle>
          <DialogDescription>
            As contas da Sympla, Pipedrive, RD Station, Meta e Google são as mesmas para todos os eventos (tela Integrações). Aqui fica o que
            identifica este evento dentro delas. O ID da Sympla fica no cadastro do evento e o funil de ingressos em Comercial.
          </DialogDescription>
        </DialogHeader>
        {salvo.isLoading ? (
          <p className="text-sm text-muted-foreground">Carregando…</p>
        ) : (
          <div className="space-y-4">
            {campo("nome", "Nome nos e-mails, campanhas e cards", "Palavra que aparece no nome dos e-mails do RD, das campanhas do Meta e do Google e dos cards do Pipedrive.", "Summit")}
            {campo("sigla", "Sigla entre colchetes", "Tag no começo dos nomes, como [SUM27] nos e-mails ou [SUM] nos cards. O número da edição é opcional.", "SUM")}
            {campo("produtoIngresso", "Produto de ingresso no Pipedrive", "Começo do nome do produto de ingresso. Os negócios com esse produto somam como faturados.", "Ingressos Summit")}
            <div className="rounded-xl border bg-secondary/40 p-3 text-xs">
              <p className="mb-1.5 font-semibold text-foreground/80">O que é reconhecido com esses valores</p>
              {!conferencia ? (
                <p className="text-muted-foreground">Conferindo…</p>
              ) : (
                <ul className="space-y-1 text-foreground/80">
                  <li>
                    Pipedrive: {salvo.data?.account ? (
                      conferencia.produtos.length ? `${conferencia.produtos.length} produto(s) de ingresso (${conferencia.produtos.slice(0, 4).join(", ")}${conferencia.produtos.length > 4 ? "…" : ""})` : <span className="text-warn">nenhum produto de ingresso encontrado</span>
                    ) : <span className="text-warn">evento ainda sem conta do Pipedrive</span>}
                  </li>
                  <li>RD Station: {int(conferencia.emails)} e-mail(s) nos últimos 12 meses</li>
                  <li>Meta e Google: {int(conferencia.campanhas)} campanha(s) nos últimos 12 meses</li>
                </ul>
              )}
            </div>
          </div>
        )}
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancelar</Button>
          <Button disabled={!salvo.data || salvando || !form.nome.trim() || !form.sigla.trim() || !form.produtoIngresso.trim()} title={!form.nome.trim() || !form.sigla.trim() || !form.produtoIngresso.trim() ? "Preencha nome, sigla e produto de ingresso" : undefined} onClick={salvar}>Salvar</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
