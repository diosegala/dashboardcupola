# Faturados internos: notas para a próxima sessão

Escrito em 05/11/2026, a partir da comparação entre o painel (tela Comercial) e o artefato "Vendas CUPOLA Summit 2027". Esta nota reúne tudo o que se sabe sobre ingressos faturados internamente, para a Emillyn continuar em outra sessão. Nada daqui foi aplicado no código.

## 1. Objetivo

Decidir como o painel conta os ingressos vendidos pelo comercial fora da Sympla (faturados internamente) e se o Pipedrive passa a ser a fonte. Hoje há três formas diferentes de enxergar o mesmo dado, e elas podem dar números diferentes.

## 2. Como o painel conta hoje (código atual)

- **Fonte:** só a Sympla. Um ingresso é "faturado" quando o cupom começa com `FATURADO` (`INVOICED_COUPON_PREFIX` em `src/lib/eventConfig.ts`).
- **Classificação:** `src/lib/ticketCategory.ts`. Ordem de decisão: pendente, faturado, cortesia (cupom 100%), credencial, pago (com ou sem desconto), gratuito. `COUNTS_ON_GOAL` inclui `faturados`, então faturado conta na meta de pagantes.
- **Contagem:** `splitTickets` em `src/hooks/useCommercialMetrics.ts` separa pagos na Sympla, faturados e bonificados. Pagantes = pagos na Sympla + faturados.
- **Cartão:** "Faturados internamente" na pizza de `IssuedTicketsCard.tsx`, com a explicação em `src/lib/metricInfo.ts` ("Passa a contar quando a Sympla enviar o cupom").
- **Cupons:** grupo "Faturados" em `src/lib/coupons.ts`. A página Cupons (`src/pages/Coupons.tsx`, linha 89) tem um aviso: "Estamos trabalhando para trazer também as vendas faturadas internamente". Remover esse aviso quando a parte nova entrar.
- **Limitações atuais:** conta na data do resgate na Sympla (perto do evento), só o que foi resgatado, e com receita zero.

## 3. Decisão de 28/10/2026 (já tomada)

Venda faturada internamente (boleto) deve contar como pagante e receita na **data do pagamento do boleto**, pela quantidade comprada e pelo valor faturado.
- Boletos emitidos e ainda não pagos aparecem à parte.
- O resgate na Sympla com cupom FATURADO só dá baixa no saldo ("resgatados x comprados"). Nunca conta como venda nem como cliente.
- Cupons 100% promocionais seguem como bonificados.
- Exige um registro próprio de faturamentos, com cupom exclusivo por faturamento. Tabela nova vai pelo chat do Lovable.

## 4. Regra combinada para a fase futura (conversa Alice x Emillyn, 04/11/2026)

"Faturado interno" de ingressos = negócios ganhos no Pipedrive com o produto "Ingressos Summit" (Padrão, VIP, Combo Padrão, Combo VIP, Visita), somados aos da Sympla. O vendedor vem de um campo de fonte/canal do negócio (campo ainda a identificar). No Pipedrive da CUPOLA, o código do produto "Educação" marca ingresso e "B2B" marca patrocínio. O funil de ingressos ("Educação") tem cerca de 28 mil negócios, quase todos perdidos, então qualquer leitura precisa de filtro (negócios ganhos, produtos do evento).

## 5. O que o artefato faz

Artefato: "Vendas CUPOLA Summit 2027" (`claude.ai/artifact/95z7iwuC711GLNTu6DygmS`), de outra organização, com dados vindos de uma conexão BigQuery. Os números não carregaram na leitura, então só se conhece a estrutura e os textos de regra da página.

- **Sympla:** pedido aprovado com valor acima de zero. Ficam fora cortesias (cupom 100%) e ingressos sem pagamento efetivado.
- **Faturado internamente:** negócio ganho no Pipedrive com produto de ingresso do Summit (Padrão, VIP, Combo Padrão, Combo VIP, Visita), contando a **quantidade**.
- **Data:** Sympla pela data da compra; faturados pela **data em que o negócio foi ganho**.
- **Valor total:** apresentado "sem taxa Sympla".
- **Por lote:** calendário fixo de lotes (Lote 0 até 08/11/2026 até Lote 8 de 07/05 a 21/05/2027), com colunas Sympla, Faturados, Total, Valor, Meta e % da meta.
- **Meta por canal:** faturados contam para o canal "Equipe CUPOLA". No Sympla o canal sai dos UTMs e, quando há cupom sem canal no link, também conta para "Equipe CUPOLA".
- **Categorias:** individual, grupo, VIP ou combo, uma por ingresso. Nos faturados, o ingresso Padrão em quantidade 2 ou mais no mesmo negócio conta como grupo. No Sympla, grupo é desconto de 2 a 5 e de 6 a 10.
- **Vendedor:** pelo campo "ID da fonte do canal" do negócio no Pipedrive, com "Não informado" quando vazio.
- **Por tipo de ingresso:** faturados numa linha própria.
- **Todas as vendas:** uma linha por ingresso do Sympla ou por negócio faturado, da mais recente para a mais antiga, com origem, lote, tipo ou negócio, quantidade, valor, cupom, UTM, vendedor e pedido ou negócio.

## 6. Onde as três formas divergem

| Ponto | Painel hoje | Decisão de 28/10 | Artefato |
|---|---|---|---|
| Fonte | Cupom FATURADO na Sympla | Registro próprio de faturamentos (boleto) | Negócio ganho no Pipedrive |
| Data | Resgate na Sympla | Pagamento do boleto | Ganho do negócio |
| Quantidade | Ingressos resgatados | Quantidade comprada | Quantidade do produto no negócio |
| Receita | Zero | Valor faturado | Valor do produto no negócio |
| Boleto não pago | Não aparece | Aparece à parte | Conta como venda se o negócio foi ganho |

Riscos: contar o mesmo ingresso duas vezes (cupom resgatado na Sympla e negócio ganho no Pipedrive) e datas diferentes mudarem a curva de vendas por lote.

## 7. Perguntas em aberto

1. A data oficial do faturado é a do **pagamento do boleto** (decisão de 28/10) ou a do **ganho do negócio** (artefato)? Elas só coincidem se o negócio só é ganho depois de pago.
2. O valor total da Sympla no painel já é líquido ou bruto? Não há campo de taxa na tabela de ingressos. Conferir com um pedido real antes de qualquer mudança.
3. Qual é o campo do Pipedrive que identifica o vendedor ou a fonte do canal ("ID da fonte do canal" no artefato)? O campo ainda não foi identificado na conta.
4. Todo ingresso faturado tem negócio ganho no Pipedrive com produto de ingresso? E todo negócio desses gera cupom FATURADO na Sympla? Isso decide se a soma duplica.
5. Grupo nos faturados é só Padrão em quantidade 2 ou mais, ou o time usa outra regra?
6. O calendário de lotes por data (artefato) é necessário, ou o lote deduzido pelo nome na Sympla basta?

## 8. Recomendação e roteiro de investigação

1. **Não trocar a regra atual de início.** Primeiro comparar, para o mesmo período, (a) ingressos com cupom FATURADO na Sympla, (b) negócios ganhos com produto de ingresso no Pipedrive e (c) boletos pagos, se houver registro.
2. Se (a) e (b) baterem, a fonte pode ser qualquer uma; decidir pela data (pagamento ou ganho). Se divergirem, mostrar o Pipedrive como linha de **conferência**, sem substituir o número da meta.
3. Reaproveitar o que já existe: a leitura do Pipedrive feita para Patrocínios (negócios, produtos, usuários, campos) e a configuração por evento. Não criar uma segunda integração.
4. A etapa de registro próprio de faturamentos (decisão de 28/10) e qualquer tabela nova só avançam depois da resposta às perguntas 1 e 4, e são pedidas no chat do Lovable.
5. Ao concluir, atualizar `metricInfo.ts` ("Passa a contar quando a Sympla enviar o cupom"), o aviso da página Cupons e a explicação do cartão "Faturados internamente".

## 9. Restrições do projeto (CLAUDE.md)

- O CRM só é lido, nunca alterado. Campo que falta vira aviso no painel ("Para investigar no CRM"), não é criado por aqui.
- Mudança de banco, funções e integrações é aprovada e pedida no chat do Lovable, nunca aplicada daqui.
- Nenhuma chave, senha ou dado pessoal em arquivo do repositório.

## 10. Outros pontos do artefato ligados a faturados (decididos como "não agora")

- Valor sem taxa Sympla: só depois de confirmar a pergunta 2.
- Grupo por faixa de desconto: manter o tipo "Grupo" pelo nome do ingresso, a menos que a pergunta 5 diga o contrário.
- Calendário fixo de lotes: manter o lote deduzido pelo nome e o "vigente" pela última venda.
- Canal único com regra de reserva ("Equipe CUPOLA"): ideia para a aba Marketing, depois que a fonte dos faturados estiver definida.
