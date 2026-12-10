# Redesign do Painel de Eventos CUPOLA (começando pelo Summit 2027)

Briefing para o Claude Code. Repositório: `diosegala/dashboardcupola` (projeto Lovable "[SUM] Dashboard de vendas e Marketing").

## Como trabalhar neste repositório

1. Antes de codar, leia `docs/design-system/ds-summit.html` (referência visual) e este briefing inteiro.
2. Primeiro apresente um plano por fases e uma prévia. Só implemente depois da minha aprovação.
3. O projeto é sincronizado com o Lovable pela branch `main`. Não faça force push e não reescreva histórico.
4. Não edite `src/integrations/supabase/client.ts` e `src/integrations/supabase/types.ts` (gerados pelo Lovable).
5. Não crie migrações de banco, não altere edge functions e não mexa em integrações sem me perguntar antes. Esta etapa é só visual e de organização das telas.
6. Reaproveite componentes existentes (`MetricCard`, `FunnelKPISection`, `SalesSection`, `MarketingSection`, `GoalFormDialog`, filtros). Evolua em vez de duplicar e remova o que ficar obsoleto.
7. A palavra CUPOLA é sempre escrita em maiúsculas, em qualquer texto da interface.
8. Textos da interface em português do Brasil, frases curtas, sem travessão.

## Stack atual (não trocar)

React + Vite + TypeScript, Tailwind 3 com variáveis HSL do shadcn/ui, `next-themes`, `recharts`, `lucide-react`, Radix Tabs e Tooltip. Backend no Lovable Cloud (Supabase).

## 1. Identidade visual

Base: site da CUPOLA (kit Elementor de cupola.com.br).

| Papel | Claro | Escuro |
|---|---|---|
| Fundo | #FAF7F1 | #0F1114 |
| Card | #FFFFFF | #171A1F |
| Superfície 2 (trilhos, hover) | #F5F2EB | #1E2228 |
| Texto | #0F1114 | #F5F2EB |
| Texto de apoio | #3A3F47 | #D6D2C8 |
| Texto suave | #6B6F76 | #9A9FA7 |
| Borda | #E6E0D3 | #262A31 |
| Ação (botão primário, meta atingida) | #B0F90A com texto #0F1114 | #B0F90A com texto #0F1114 |
| Lima como texto | #3F6B00 | #B0F90A |
| Azul de dado | #3D36FF | #7D78FF |
| OK / Atenção / Erro | #1E8E4E / #B86E00 / #C8372D | #5FD08C / #F2B451 / #FF7A6E |

Regras de cor:

- Lima nunca é cor de texto no tema claro. Em fundo lima o texto é sempre #0F1114.
- Verde, âmbar e vermelho só indicam situação (no ritmo, atenção, abaixo, erro).
- Bonificados sempre em tons neutros (areia #C9BFA8 no claro, #7A7466 no escuro).
- Séries de gráfico em ordem fixa: azul, lima, grafite, lavanda, areia.
- O card principal da meta é sempre preto (#0F1114) com o anel em lima, nos dois temas.

### Mapeamento para o shadcn (`src/index.css`)

Substituir os valores de `:root` e `.dark`:

```css
:root {
  --background: 40 47% 96%;      --foreground: 216 14% 7%;
  --card: 0 0% 100%;             --card-foreground: 216 14% 7%;
  --popover: 0 0% 100%;          --popover-foreground: 216 14% 7%;
  --primary: 78 95% 51%;         --primary-foreground: 216 14% 7%;
  --secondary: 42 33% 94%;       --secondary-foreground: 216 14% 7%;
  --muted: 42 33% 94%;           --muted-foreground: 218 5% 44%;
  --accent: 42 33% 94%;          --accent-foreground: 216 14% 7%;
  --destructive: 4 63% 48%;      --destructive-foreground: 0 0% 100%;
  --border: 41 28% 86%;          --input: 41 28% 86%;
  --ring: 242 100% 61%;          --radius: 1rem;
  --accent-text: 85 100% 21%;    --data-blue: 242 100% 61%;
  --ok: 146 65% 34%;             --warn: 36 100% 36%;
}
.dark {
  --background: 216 14% 7%;      --foreground: 42 33% 94%;
  --card: 218 15% 11%;           --card-foreground: 42 33% 94%;
  --popover: 218 15% 11%;        --popover-foreground: 42 33% 94%;
  --primary: 78 95% 51%;         --primary-foreground: 216 14% 7%;
  --secondary: 216 14% 14%;      --secondary-foreground: 42 33% 94%;
  --muted: 216 14% 14%;          --muted-foreground: 217 7% 63%;
  --accent: 216 14% 14%;         --accent-foreground: 42 33% 94%;
  --destructive: 5 100% 72%;     --destructive-foreground: 216 14% 7%;
  --border: 218 13% 17%;         --input: 218 13% 17%;
  --ring: 78 95% 51%;
  --accent-text: 78 95% 51%;     --data-blue: 242 100% 74%;
  --ok: 145 55% 59%;             --warn: 38 86% 63%;
}
```

### Logos

Arquivos na pasta `logos/` (copiar para `public/brand/`):

- `logo-cupola-hor.svg`: logo horizontal com o nome em `currentColor`. Usar este na barra superior e no Login, com a cor do texto do tema, para trocar sozinho entre claro e escuro. Altura de 22 px na barra.
- `logo-cupola-hor-preto.svg` e `logo-cupola-hor-branco.svg`: versões fixas para e-mails e exportações.
- `simbolo-cupola-lima.svg`: símbolo sozinho.
- `favicon.svg`: símbolo lima sobre fundo preto. Substituir o favicon atual em `index.html`.

Regras: o símbolo é lima. A versão preta do símbolo só aparece sobre lima ou areia. Não esticar, não aplicar sombra e não mudar as cores.

### Tipografia

- Carregar no `index.html`: `https://fonts.googleapis.com/css2?family=Boldonse&family=Funnel+Display:wght@300..800&display=swap`.
- `fontFamily` no Tailwind: `display: ['Boldonse', 'Funnel Display', 'sans-serif']`, `sans: ['Funnel Display', 'system-ui', 'sans-serif']`.
- Boldonse só no título de página de destaque (ex.: Login). Números, valores e todo o resto em Funnel Display.
- Valores de KPI: Funnel Display peso 600, `letter-spacing: -0.035em`, 28 a 36 px. Nada de Boldonse em números, fica pesado demais.
- Números sempre com `tabular-nums`. Quantidades arredondadas para inteiros, padrão pt-BR (2.000, R$ 1.214 mil).

## 2. Tema claro e escuro

- Usar `next-themes` com `attribute="class"`, `defaultTheme="system"`, `enableSystem` e `storageKey="cupola-summit-tema"`.
- Comportamento: ao entrar, segue o tema do navegador. Se a pessoa clicar no botão, a escolha fica salva e passa a valer no lugar do navegador.
- Botão de alternância na barra superior (pílula com sol e lua, igual ao da referência), visível em todas as telas, inclusive Login.
- Evitar flash de tema errado no carregamento.

## 3. Movimento

Rápido e com propósito. Entradas até 700 ms, interações até 320 ms, curva `cubic-bezier(.16,1,.3,1)`.

- Contagem dos números de KPI ao carregar (900 ms).
- Anel da meta preenchendo (1,2 s).
- Linhas de gráfico desenhando, barras crescendo, barras horizontais crescendo da esquerda (`isAnimationActive` do Recharts com duração 800 a 1.200 ms).
- Indicador deslizante nas abas Comercial e Marketing.
- Cards sobem 3 px no hover. Botão primário com brilho que varre no hover.
- Skeleton com shimmer durante o carregamento.
- Respeitar `prefers-reduced-motion`: sem animação quando estiver ligado.

### Movimento e interação em todos os gráficos

Toda animação de entrada roda quando o elemento aparece na tela (IntersectionObserver), roda de novo ao trocar de aba ou de evento e não deixa nada vazio se o JS falhar.

- **Contagem de números:** valor final já no HTML, conta de 0 até o valor ao aparecer (1,1 s) e repete rapidamente no hover do card.
- **Linha:** a linha se desenha, a área aparece em seguida, o ponto de hoje pulsa. No hover, guia vertical acompanha o mouse, o ponto da semana cresce e o tooltip mostra pagantes, trajetória e diferença.
- **Rosca:** os segmentos varrem o círculo com leve rotação de entrada. No hover, o segmento engrossa, os outros esmaecem e o número central troca para o valor do segmento.
- **Barras verticais:** crescem em sequência, a linha do ritmo necessário entra deslizando. No hover, as outras barras esmaecem, o valor aparece em cima da barra e o tooltip mostra data, pagantes, necessário e situação.
- **Barras horizontais:** crescem da esquerda e o número conta junto. No hover, a barra fica lima e as outras esmaecem.
- **Metas por lote:** barras crescem em sequência. No hover, a linha ganha fundo, a barra engrossa com brilho que varre e o tooltip mostra vendidos, meta, faltam, % e a regra de virada do lote.
- **Legendas:** interativas em todos os gráficos. Hover numa legenda destaca a série e esmaece as outras.
- No Recharts: `isAnimationActive`, `animationBegin` escalonado, `activeShape` na rosca, `Tooltip` customizado com os tokens e `onMouseEnter` nas legendas.

## 4. Tooltip "i"

Todo indicador e todo gráfico tem um botão "i" ao lado do título. Ele é muito pequeno e quase invisível para não poluir: círculo de 13 px, borda fina na cor do texto suave, letra de 8 px, opacidade 35%. Sobe para 60% quando o card está em hover e para 100% quando o próprio "i" recebe hover ou foco. Abre no hover, no foco do teclado e no toque. Conteúdo: título em negrito e uma definição em linguagem de negócio. Usar o Tooltip do Radix já instalado, estilizado como na referência (fundo do texto, texto do fundo, 280 px de largura máxima). As definições estão nos atributos `data-tip` do `ds-summit.html` e podem ser copiadas.

## 5. Vários eventos no mesmo painel

Hoje o painel é do Summit 2027, mas outros eventos da CUPOLA vão usar o mesmo painel.

- Cada pessoa tem um único acesso. Quando liberado, ela vê só os eventos liberados para ela. Um acesso pode ter um, vários ou nenhum evento.
- Telas, organização, indicadores e integrações são iguais para todos os eventos. Só os dados mudam conforme o evento selecionado.
- Seletor de evento no topo do painel (ver referência). Com um único evento liberado vira rótulo fixo, sem menu. Trocar de evento mantém a aba aberta e recarrega os dados com a mesma animação.
- O evento selecionado fica na URL (ex.: `?evento=summit-2027`) e o último escolhido é lembrado para a próxima entrada.
- Tudo que hoje é do Summit passa a pertencer a um evento: metas (incluindo a de 2.000 pagantes), lotes, valor mínimo do ingresso, ID do evento na Sympla e demais configurações de integração, data do evento usada no ritmo por dia útil.
- Admin cadastra eventos e libera eventos por usuário na tela de Configurações.
- **Integrações por evento (decidido):** cada evento tem as suas próprias contas e IDs. Exemplo: a Sympla do ano passado tinha um ID e a do próximo tem outro, e as contas de anúncio também mudam por evento. A tela de Integrações passa a mostrar e salvar a configuração do evento selecionado. As rotinas de sincronização (edge functions e agendamentos) precisam percorrer os eventos ativos e usar as credenciais de cada um. Hoje o ID do evento e o token da Sympla são segredos globais do projeto, então o modelo proposto deve tirá-los dali e guardá-los por evento, com acesso só para administradores. Credenciais nunca aparecem na tela nem no código.
- **Grupo padrão de integrações (decidido):** o conjunto de integrações é o mesmo para todos os eventos e começa com as que existem hoje (Sympla, Meta Ads, Google Ads, Google Analytics, RD Station e demais já cadastradas, sem Google Drive). Todo evento novo nasce com esse grupo pronto para preencher as suas contas e IDs. Quando surgir uma integração nova no futuro, ela é adicionada ao grupo padrão e passa a aparecer em todos os eventos, existentes e novos. O que muda por evento são apenas as credenciais e os IDs, nunca a lista de integrações. Modelo sugerido: um catálogo único de integrações e uma configuração por evento ligada a esse catálogo.

Isso exige mudanças no banco (tabela de eventos, vínculo usuário x evento, `event_id` nas tabelas de dados e metas, RLS filtrando pelos eventos liberados). Antes de qualquer migração, me apresente o modelo proposto para aprovação. Não altere o banco sem o meu ok.

## 6. Nova organização das telas

Decisões da reunião de 27/10/2026 com a Alice:

- Dashboard dividido em duas abas: Comercial e Marketing.
- Meta global de 2.000 ingressos pagantes, sem separar VIP nesta fase.
- Pagantes = pagos na Sympla + faturados internamente. Bonificados (cortesias, expositores, patrocinadores) aparecem separados e não somam na meta nem na receita.
- Ritmo de vendas calculado por dias úteis (segunda a sexta) até 19/05/2027, data de abertura do CUPOLA Summit 2027.
- Sem projeções. A comparação com o ano anterior passou a valer (ver seção 6.1, que substitui a decisão da reunião).
- O filtro de valor mínimo do ingresso continua valendo.

### Aba Comercial (ordem de leitura)

1. Linha 1: card preto da meta (anel + pagantes de 2.000 + quantos faltam), ritmo necessário por dia útil, ritmo atual (média dos últimos 10 dias úteis) com chip de situação.
2. Linha 2: pagos na Sympla, faturados internamente, bonificados, receita acumulada.
3. Pagantes acumulados por semana com linha tracejada da trajetória até a meta, e rosca da composição (Sympla, faturados, bonificados).
4. Vendas por dia útil (barras azuis quando no ritmo, âmbar quando abaixo, linha do ritmo necessário) e metas por lote.
5. Pagantes por tipo de ingresso, por região e por porte da imobiliária.
6. Tabela de cupons (usos, desconto, tipo) e tabela de pedidos para acompanhar (pendentes, recusados, cancelados). A segunda só aparece para perfis com acesso permitido.

### Aba Marketing

- Mesma grade e componentes da aba Comercial.
- KPIs ainda serão definidos com o time de mídia. Por enquanto: o conteúdo atual de marketing reorganizado nessa aba e o card "Saúde das integrações" com status de cada fonte (Sympla, Meta Ads, Google Ads, Google Analytics, RD Station). O Google Drive NÃO faz parte do painel (decisão da Emillyn).

### Pontos que dependem de decisão minha antes de codar

- DECIDIDO: ingressos faturados internamente são identificados por cupom que começa com FATURADO (ex.: FATURADOEMPRESA). Se a Sympla não aceitar hífen no código, usar sem hífen. Testar com um cupom real antes de contar.
- DECIDIDO: feriados nacionais saem da contagem de dias úteis (além de sábados e domingos).
- DECIDIDO: dois perfis (seção 6.2). A tabela de pedidos para acompanhar aparece para os dois perfis, por ser dado de vendas. Ponto aberto: ela mostra nome de compradores, então confirmar com a Emillyn se o visualizador deve ver os nomes.

## 6.1 Decisões posteriores da Emillyn (valem mais que a reunião)

1. **Comparação com o ano anterior em todos os gráficos em que fizer sentido.** Mostrar como uma linha de referência fina, tracejada e discreta, sem destaque e nunca sólida, na cor neutra do sistema. Entra na legenda como "Ano anterior" e pode ser ocultada. Os dados do ano anterior vêm da base guardada do evento anterior (item 3), não de integração.
2. **Os gráficos dependem do que as integrações entregam.** Antes de desenhar cada gráfico, fazer um levantamento do que cada integração realmente traz hoje. As credenciais salvas são do evento anterior e servem para descobrir os campos disponíveis. Depois, com o ID do evento novo, repetir o teste para confirmar se dá para trazer mais dados. Apresentar a lista "gráfico x fonte x campo disponível" para aprovação antes de implementar. Gráfico sem dado confiável não entra.
3. **Base própria depois do evento.** Quando o evento acaba e os dados param de mudar, existe uma ação de encerramento que salva uma cópia permanente (vendas, campanhas, cupons e o que mais o painel usa). O próximo evento passa a comparar com essa base e não depende mais das integrações do evento anterior. Encerrar um evento congela os dados e para as sincronizações dele. Mudança de banco só com aprovação.
4. **Metas e valores definidos direto no painel** (meta de 2.000, metas por lote e similares) não vêm de integração e também ficam guardados. O painel deve indicar se a meta está acima ou abaixo do esperado considerando o período decorrido, os dias úteis restantes e os demais parâmetros cadastrados, com chip de situação (no ritmo, abaixo, acima). Sem projeção, apenas comparação com o ritmo necessário.
5. **Vários eventos fica por último.** Só começa depois que o painel do Summit estiver concluído. A decisão de integrações por evento e grupo padrão da seção 5 continua valendo, mas a execução é a última fase.

## 6.2 Perfis de acesso (decidido)

- **Administrador:** acesso total. Vê e edita tudo: dados, metas, usuários e acessos, integrações, configurações e, no futuro, eventos.
- **Visualizador:** apenas lê os dados dos painéis (abas Comercial e Marketing e seus gráficos). Não edita nada. Não vê usuários, integrações, saúde das integrações, configurações, metas editáveis nem qualquer tela de configuração. Esses itens não aparecem no menu e as rotas ficam bloqueadas.
- A regra vale no banco (RLS) e na interface. Esconder o menu não basta. Tabelas de usuários, papéis, integrações e configurações só podem ser lidas e escritas por administrador. O visualizador só tem permissão de leitura nas tabelas de dados do painel.
- A função de status das integrações (card Saúde das integrações) deve ser liberada só para administradores. A função que devolve o ID do evento da Sympla continua liberada para quem está logado, porque os gráficos dependem dela e o ID não é segredo.
- Antes de aplicar mudanças de banco, apresentar o que vai mudar para aprovação, como as demais.

## 7. Layout

- Barra superior fixa com a marca CUPOLA em Boldonse, navegação e botão de tema.
- Grade de 12 colunas, espaçamento de 14 px entre cards, cards com raio de 24 px.
- Em telas menores os cards empilham. Nada pode gerar rolagem horizontal da página. Tabelas rolam dentro do próprio card.

## 8. Fases sugeridas

1. Tokens, fontes, tema claro e escuro com botão (sem mudar telas).
2. Componentes base: KPI card, card de gráfico com "i", chips, abas, skeleton, linha de referência tracejada.
3. Reorganização em abas Comercial e Marketing com o que já existe hoje.
4. Integrações. PRIMEIRO PASSO OBRIGATÓRIO: antes de trocar o ID da Sympla ou qualquer credencial, guardar uma cópia permanente de todos os dados atuais do evento anterior (exportar para arquivo e, com aprovação, salvar como base própria), porque trocar o ID pode misturar ou sobrescrever o histórico e a conta antiga pode perder acesso. Só depois: corrigir o erro do Google Ads (permissão Basic da API, pedido no Google) e manter o Google Analytics; Google Drive fora do escopo, manter Sympla para planilha, levantar o que cada integração entrega, atualizar o ID do evento da Sympla e confirmar o que mais dá para trazer (seção 6.1, item 2).
5. Novos indicadores e gráficos conforme as integrações permitirem, com comparação com o ano anterior e status das metas (seção 6.1, itens 1 e 4).
6. Encerramento de evento e base própria (seção 6.1, item 3).
7. Revisão de movimento e responsividade.
8. Por último: vários eventos, seletor, acesso por usuário e integrações por evento (seção 5).

Ao fim de cada fase: resumo do que mudou, prints dos dois temas e lembrete de publicar no Lovable.
