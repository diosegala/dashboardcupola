# Pedido ao Lovable: funções do servidor para Patrocínios (fase 1, subetapa 1.3)

> Como usar: abra o chat do Lovable e cole **tudo a partir de "Texto para colar"**. Antes, confirme que o SQL de `docs/sql-patrocinios-fase-1-banco.sql` já foi rodado (já foi). Depois que o Lovable terminar, siga a seção "Depois que o Lovable terminar" (são passos seus, não do Lovable).

---

## Texto para colar no Lovable

Crie três funções de servidor (edge functions) para ler o Pipedrive e alimentar as tabelas de CRM que já existem no banco: `crm_pipelines`, `crm_stages`, `crm_products`, `crm_users`, `crm_organizations`, `deals` (com as colunas novas), `deal_products`, `deal_installments`, `crm_leads`, `deal_stage_history`, `crm_sync_state`, `sponsorship_config` e `sponsorship_pending`. **Não crie nem altere tabelas.** Se faltar alguma coluna, me avise em vez de mudar o banco.

### Regras que valem para as três funções

1. **Só leitura no Pipedrive.** Nenhuma chamada que crie, altere ou apague dados no Pipedrive.
2. **O token nunca sai do servidor.** Não registre token em log, não devolva em resposta, não ponha em arquivo do repositório.
3. **Conta do Pipedrive** é o domínio em minúsculas, sem `https://` e sem `.pipedrive.com` (ex.: a parte antes de `.pipedrive.com`). Está em `sponsorship_config.crm_account`.
4. **De onde vem o token de cada conta:** primeiro `event_integrations` (integration_name = 'pipedrive', `credentials.api_token` e `credentials.domain`) de um evento daquela conta; se não houver, a linha `integrations` de nome `pipedrive` (`credentials.api_token` e `credentials.domain`), como o `sync-sympla` faz. Sem token para a conta: erro claro em português, sem tentar adivinhar.
5. **Autenticação da API:** header `x-api-token`. Base `https://{conta}.pipedrive.com`.
6. **Limite de uso (429):** se o Pipedrive responder 429, tente de novo até 3 vezes com espera crescente (2 s, 4 s, 8 s; se vier `Retry-After`, respeite). Se continuar, pare, não avance nenhum marcador de "última leitura" e grave a mensagem "Limite diário do Pipedrive atingido; retoma sozinho quando o dia virar" no erro do card. Entre uma chamada e outra, espere pelo menos 50 ms (o limite de rajada é 100 chamadas a cada 2 segundos).
7. **Medir o consumo:** em toda resposta do Pipedrive existem os cabeçalhos `x-daily-ratelimit-token-limit` e `x-daily-ratelimit-token-remaining`. Depois de cada execução, grave `{limit, remaining, at}` em `crm_sync_state.cursors.rate` da conta. Se `remaining` cair abaixo de 5% do limite, pare a execução e avise no card.
8. **Idempotência:** toda gravação é upsert pela chave da tabela (`crm_account` + número do Pipedrive). Rodar duas vezes não duplica nada.
9. **Código comum:** crie `supabase/functions/_shared/pipedrive.ts` com cliente do Pipedrive (autenticação, repetição em 429, leitura dos cabeçalhos, paginação), a resolução de token por conta e a função `avaliarPendencias` descrita abaixo, para as três funções usarem o mesmo código.
10. **Autenticação de quem chama:** siga o mesmo padrão do `sync-sympla` (chamada manual com usuário logado só para administradores; chamada agendada como as outras sincronizações). `list-crm-options` segue o modelo do `list-sympla-events`: só administradores. As três com `verify_jwt = false` no `supabase/config.toml`, como as demais.
11. **Mensagens de erro em português do Brasil.**

### Função 1: `list-crm-options` (só administradores)

Entrada (JSON): `{ "event_id": "<uuid>" }` ou `{ "crm_account": "<domínio>" }`, e opcionalmente `{ "product_term": "<texto>" }`. Resolve a conta e o token pelas regras acima e devolve ao navegador **só estas listas** (nunca o token):

- `pipelines`: `GET /api/v2/pipelines`, campos id, name, order_nr, is_deleted.
- `stages`: `GET /api/v2/stages` (todas, paginado), campos id, pipeline_id, name, order_nr, deal_probability, days_to_rotten.
- `products`: `GET /api/v2/products` (paginado), campos id, name, code, prices (primeiro preço), is_deleted.
- `variations`: `GET /api/v2/products/{id}/variations`, **só** para os produtos cujo nome ou código contém `product_term` (sem diferenciar maiúsculas e acentos). Sem `product_term`, não busque variações (economiza uso do limite).
- `deal_fields`: `GET /api/v1/dealFields`, campos key, name, field_type, edit_flag, active_flag e `options` (id e label). **Não devolva as opções de campos do tipo `user`, `people` e `org`.** As etiquetas de negócio são as opções do campo de chave `label`; os motivos de perda cadastrados são as opções do campo de chave `lost_reason`, se existir.
- `organization_fields`: `GET /api/v1/organizationFields`, mesmos campos.
- `users`: `GET /api/v1/users`, campos id, name, active_flag.
- `account`: o domínio usado e `rate` (limit e remaining lidos dos cabeçalhos).

Erros do Pipedrive (401, 403, 404, 5xx) voltam como `{ "error": "Pipedrive respondeu 401: token inválido ou sem permissão" }` com status 502, sem texto bruto da resposta.

### Função 2: `sync-pipedrive`

Roda **a cada 15 minutos** (agende da mesma forma que as outras sincronizações) e também pelo botão de atualizar do card Pipedrive em Integrações, que já chama `sync-pipedrive`. Entrada opcional: `{ "crm_account": "...", "full": true }` (`full` refaz também a estrutura, ver passo 1).

**Contas a sincronizar:** todas as `crm_account` distintas (não vazias) de `sponsorship_config` dos eventos com `events.is_active = true`. Ao começar, marque `integrations` (name = 'pipedrive') com `sync_status = 'syncing'` e `error_message = null`. Ao terminar, `sync_status = 'idle'` e `last_synced_at = now()`; em erro, `sync_status = 'error'` e `error_message` em português. Atualize também `crm_sync_state` da conta (`last_started_at`, `last_success_at`, `last_error`, `tokens_used_today` e `tokens_day`).

**Sem execuções sobrepostas:** se `crm_sync_state.last_started_at` for de menos de 10 minutos e `last_success_at` for anterior a ele, não rode e responda "sincronização já em andamento".

**Funis lidos:** só os funis vinculados em `sponsorship_config.pipelines` (campo `pipeline_pd_id` de cada item) de eventos da conta. O Pipedrive não permite achar negócios pelo produto, então negócio fora desses funis não é lido. Sem funis vinculados, só a estrutura é sincronizada e o resto é pulado sem erro.

**Passos por conta:**

1. **Estrutura** (funis, etapas, produtos, usuários), **no máximo uma vez a cada 24 horas** (`crm_sync_state.cursors.structure_at`) ou quando `full = true`. `GET /api/v2/pipelines`, `/api/v2/stages`, `/api/v2/products` e `GET /api/v1/users`. Variações (`GET /api/v2/products/{id}/variations`) só dos produtos cujo nome ou código contém o `product_term` de algum evento da conta. Marque `is_deleted` ou `is_active = false` no que sumiu. Grave `crm_users`.
2. **Negócios** de cada funil vinculado, `GET /api/v2/deals?pipeline_id=...&limit=500` com paginação por cursor e `include_fields=products_count,activities_count,next_activity_id`:
   - **Primeira carga** (sem marcador): todos os negócios abertos (`status=open`) **e** todos os negócios de qualquer situação atualizados desde a menor `sales_window_start` entre os eventos da conta (se nenhum tiver, desde 18 meses atrás), via `updated_since`.
   - **Depois:** só o que mudou, com `updated_since` = marcador da última execução bem-sucedida menos 2 minutos. O marcador é o horário em que a execução **começou**, gravado em `crm_sync_state.cursors.deals` só quando todos os funis terminaram.
   - **Excluídos:** em cada execução, `status=deleted` com o mesmo `updated_since`, marcando `deals.is_deleted = true`.
   - **Campos gravados** em `deals`: `crm_account`, `pipedrive_deal_id`, `pipeline_pd_id`, `title`, `value`, `currency`, `stage_id`, `stage_name` (pelo cadastro de etapas), `status`, `owner_pd_id` e `owner_name` (por `crm_users`), `org_pd_id`, `person_pd_id`, `created_at_source` (add_time), `won_at` (won_time), `lost_at` (lost_time), `stage_changed_at` (stage_change_time), `expected_close_date`, `probability`, `lost_reason`, `label_ids`, `products_count`, `activities_count`, `next_activity_id`, `custom_fields` (todos, pela chave do campo), `updated_at_source` (update_time), `is_deleted = false`, `synced_at`.
   - **Histórico de etapa:** se o negócio é novo, grave uma linha em `deal_stage_history` (de nulo para a etapa atual, em `stage_changed_at`, `source = 'sync'`). Se a etapa mudou em relação à gravada, grave (de, para, `stage_changed_at`, `source = 'sync'`). A restrição de unicidade da tabela evita duplicar o que o webhook já gravou.
3. **Produtos e parcelas** dos negócios que mudaram **e** têm `products_count > 0`, em lotes de até 100 negócios:
   - Produtos: `GET /api/v2/deals/products?deal_ids=1,2,...&limit=500` (paginado). Troque as linhas de cada negócio do lote: grave as recebidas em `deal_products` (`pd_id` = número da linha, `product_pd_id`, `variation_pd_id`, `name`, `comments`, `quantity`, `item_price`, `discount`, `discount_type`, `sum`, `currency`, `is_enabled`) e apague as que não vieram mais.
   - Parcelas: `GET /api/v2/deals/installments?deal_ids=...` e, se responder 404, `GET /api/v1/deals/installments?deal_ids=...` (o diagnóstico mostrou que o recurso existe na conta, mas não anotou qual caminho funciona; lembre qual funcionou em `crm_sync_state.cursors.installments_api`). Troque as parcelas de cada negócio do lote em `deal_installments` (`pd_id`, `deal_product_pd_id`, `amount`, `billing_date`, `description`).
   - Negócio que passou a ter `products_count = 0`: apague as linhas e parcelas dele.
4. **Empresas e pessoas** dos negócios que mudaram: `GET /api/v2/organizations?ids=...` (até 100 por chamada) gravando em `crm_organizations` (`name` e todos os `custom_fields`) e atualizando `deals.org_name`; `GET /api/v2/persons?ids=...` só para atualizar `deals.person_name`.
5. **Leads:** `GET /api/v1/leads` (não arquivados) e `GET /api/v1/leads/archived`, com paginação, gravando em `crm_leads`. Não existe filtro por data, então leia tudo a cada execução (o custo é de 20 a 40 do limite).
6. **Pendências:** chame `avaliarPendencias(conta)` (abaixo).

**Retomável:** se a execução se aproximar de 120 segundos, grave onde parou em `crm_sync_state.cursors` (funil e cursor da página), responda `{ "parcial": true }` e continue na próxima chamada, sem reler o que já foi gravado.

**Resposta (JSON):** por conta, quantidade de negócios, linhas de produto, parcelas e leads gravados, pendências abertas, tokens medidos (`rate`) e o aviso `parcial`, se for o caso.

### Função 3: `pipedrive-webhook`

Recebe avisos da versão 2 do Pipedrive. URL: `.../functions/v1/pipedrive-webhook?conta=<domínio>`; o parâmetro `conta` diz de qual conta vem o aviso e precisa existir em `sponsorship_config.crm_account`, senão responda 404.

- **Proteção por usuário e senha** (autenticação HTTP Basic). O usuário e a senha esperados ficam nos segredos `PIPEDRIVE_WEBHOOK_USER` e `PIPEDRIVE_WEBHOOK_PASSWORD` do projeto (peça que eu os cadastre; não invente valores). Compare em tempo constante. Sem credencial ou errada: 401 e nenhum processamento.
- **Formato:** o aviso v2 traz `meta` (versão, ação `create`, `change` ou `delete`, entidade, id da entidade) e `data`, com `previous` nas mudanças (documentação: https://pipedrive.readme.io/docs/list-of-webhooks-v2). Confira os nomes exatos dos campos nessa página antes de implementar; se vier um formato que você não reconhece, responda 200, grave só tipo e ação num log e não grave dado.
- **Regra geral:** use o aviso como gatilho e **releia o registro no Pipedrive** (uma chamada pequena), gravando pelo mesmo upsert do `sync-pipedrive`. Isso evita depender da forma do aviso e mantém um só caminho de gravação.
- **O que fazer por entidade:**
  - `deal`: ignore se o funil do negócio não estiver vinculado a nenhum evento da conta **e** o negócio ainda não existir em `deals`. Senão releia o negócio (`GET /api/v2/deals/{id}`), faça upsert, releia produtos e parcelas dele (um lote de 1) e atualize empresa e pessoa. Se a etapa mudou (`previous.stage_id` diferente de `data.stage_id`), grave em `deal_stage_history` (de, para, horário da mudança, `source = 'webhook'`). Em `delete`, marque `deals.is_deleted = true`.
  - `deal_product` e `deal_installment` (e o nome equivalente do aviso de linha de produto e de parcela): releia só os produtos ou só as parcelas do negócio e troque as linhas. Em `delete`, apague a linha pelo número.
  - `product`: releia o produto (`GET /api/v2/products/{id}`) e as variações dele, faça upsert em `crm_products`; em `delete`, `is_deleted = true`.
  - `stage` e `pipeline`: upsert em `crm_stages` e `crm_pipelines`; em `delete`, `is_deleted = true`.
  - `organization`: releia, upsert em `crm_organizations` e atualize `deals.org_name` dos negócios dela.
  - `lead`: releia `GET /api/v1/leads/{id}` e faça upsert em `crm_leads`; em `delete`, apague.
- Depois de gravar, chame `avaliarPendencias(conta)`.
- Grave `crm_sync_state.cursors.last_webhook_at`.
- **Respostas:** 200 quando processou ou ignorou de propósito. Se a leitura no Pipedrive falhar por limite (429 depois das 3 tentativas) ou erro de rede, responda 503 para o Pipedrive tentar de novo. Erros de dado: 200 e registro no log, sem token e sem dados pessoais.
- O objetivo é a mudança aparecer no painel em segundos (critério: menos de 1 minuto).

### Função compartilhada `avaliarPendencias(crm_account)`

Para cada evento ativo cuja `sponsorship_config.crm_account` seja a conta, abra pendências em `sponsorship_pending` (`status = 'aberta'`, `details` com o que ajuda a decidir, como nome do produto ou título do negócio). A restrição `UNIQUE (event_id, kind, ref_key)` evita repetir; **nunca reabra** uma pendência já confirmada, ignorada ou resolvida.

| kind | ref_key | Quando abrir |
| --- | --- | --- |
| `produto_novo` | número do produto | Produto não excluído de `crm_products` cujo nome ou código contém o `product_term` do evento (sem diferenciar maiúsculas e acentos) e que **não** está em `sponsorship_config.product_rules`. |
| `ganho_sem_produto` | número do negócio | Negócio `won`, não excluído, em funil vinculado ao evento, com `won_at` dentro da janela de venda do evento e **sem nenhuma linha ativa** em `deal_products`. A janela vai de `sales_window_start` até `sales_window_end` (vazio = `events.end_date`). **Sem `sales_window_start`, não abra esta pendência** (para não gerar centenas de itens do histórico). |
| `etapa_nova` | número da etapa | Etapa não excluída de funil vinculado ao evento que não está em `sponsorship_config.stage_groups`. |
| `aberto_sem_produto` | número do negócio | Negócio `open` sem linha ativa de produto, em funil vinculado a **mais de um evento** da conta. |
| `edicao_ambigua` | número do negócio | Negócio `won` com produto cujo nome contém o termo de dois ou mais eventos da conta e `won_at` dentro da sobreposição das janelas de venda desses eventos. Abra uma linha para cada evento candidato, com `details.candidatos` listando os eventos. |

**Resolução automática:** quando a condição deixar de valer (produto classificado, produto colocado no negócio, etapa agrupada, negócio excluído), marque a pendência aberta como `resolvida`, com `resolved_at = now()` e `resolved_by` vazio.

`campo_sem_mapeamento` **não** é aberta por estas funções: o app a cria na hora em que o mapeamento de campos é salvo.

### Para confirmar com o Lovable

Responda, no fim, com: os nomes dos arquivos criados; como ficou o agendamento de 15 minutos; que segredos precisam ser cadastrados; e qualquer ponto em que o formato dos avisos v2 ou o caminho das parcelas exigiu uma decisão sua. Não rode a sincronização ainda: antes, eu preencho o token e a configuração do evento.

---

## Depois que o Lovable terminar (passos seus)

1. **Cadastre os segredos** que o Lovable pedir: `PIPEDRIVE_WEBHOOK_USER` e `PIPEDRIVE_WEBHOOK_PASSWORD`. Use valores novos e longos, escritos só na tela de segredos do Lovable (não no chat, não em arquivo).
2. **Preencha o card Pipedrive** em Integrações (Credenciais): token e domínio da conta. Deixe a integração **Ativa**.
3. **Peça um teste só da estrutura:** com o botão de atualizar do card, depois de configurar o funil do evento (subetapa 1.4). Antes disso a sincronização só traz funis, etapas, produtos e usuários.
4. **Registre os webhooks no Pipedrive** (Ferramentas e integrações, Webhooks, **versão 2.0**). Um por objeto, todos com os eventos de criar, alterar e excluir, o mesmo endereço (`https://<projeto>.supabase.co/functions/v1/pipedrive-webhook?conta=<domínio>`) e autenticação HTTP com o usuário e a senha do passo 1. Objetos: negócio, produto do negócio, parcela do negócio, produto, etapa, funil, empresa e lead.
5. **Critério de aceite:** altere algo de teste em um negócio de um funil vinculado e veja a mudança aparecer em menos de 1 minuto; crie um produto de teste com o termo do evento e veja a pendência.
