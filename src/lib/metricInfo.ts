// Regras repetidas em mais de um indicador: um texto só, para não divergirem.
export const VALOR_LIQUIDO_SYMPLA = "Os valores da Sympla são líquidos: já estão sem a taxa da Sympla (cerca de 6,3% do preço do ingresso). Faturados internos entram pelo valor do produto no negócio.";
const LOTE_DO_FATURADO = "Faturado interno entra no lote vigente na data de criação do negócio, mesmo que o ganho aconteça depois da virada, porque o preço combinado é o daquele lote.";

// O que cada coluna do card "Vendas por tipo de ingresso" quer dizer.
export const COLUNAS_CATEGORIA: Record<string, string> = {
  Categoria: "O tipo de ingresso que a pessoa comprou.",
  Ingressos: "Quantos ingressos pagos foram vendidos. Cortesias não contam.",
  "%": "A fatia de cada tipo no total de ingressos vendidos.",
  Pedidos: "Quantas compras foram feitas. Uma compra pode ter vários ingressos.",
  Valor: "Quanto entrou de dinheiro, já sem a taxa da Sympla.",
  "Valor médio": "Quanto custou, em média, cada ingresso.",
};

// Definições em linguagem de negócio usadas no botão "i" de cada indicador e gráfico.
export const METRIC_INFO: Record<string, string> = {
  // Página Cupons
  "Entradas liberadas": "Ingressos aprovados com cupom de 100% de desconto (resgate, palestrantes, parceiros etc.). Não contam na meta de pagantes.",
  "Descontos concedidos": "Diferença entre o preço cheio e o valor pago, somada só nos cupons com desconto parcial (menor que 100%). Em cupom percentual, o preço cheio é calculado a partir do valor pago: valor pago ÷ (1 − desconto). Em cupom de valor fixo, soma-se o valor do cupom por ingresso. Cupons de 100% ficam de fora. Faturados internos entram só quando o desconto do produto está preenchido no negócio do Pipedrive (percentual ou valor); hoje esse campo não costuma vir.",
  "Códigos em circulação": "Quantidade de códigos de cupom diferentes usados em ingressos aprovados do evento.",
  "Vendas com cupom": "Números da Sympla: ingressos aprovados que usaram algum cupom, de qualquer tipo. Faturados internos não têm cupom na compra; eles somam no cupom de quem vendeu só no ranking.",
  "Vendas sem cupom": "Números da Sympla: ingressos pagos sem nenhum código de cupom. É a mesma linha \"Sem cupom\" da lista abaixo. Faturados internos ficam de fora, porque não usam cupom.",
  "Hall da fama": "Quem da equipe venceu mais lotes. Só contam lotes já encerrados; o vigente entra quando virar. Empate em ingressos no 1º lugar segue o desempate do ranking. Mesma quantidade de lotes fica na mesma posição, com a vitória mais recente primeiro. Aparecem 3 pessoas; Ver mais abre as demais.",
  "Cupons em uso": "Todos os cupons usados no evento, do mais usado para o menos usado. O grupo é identificado pelo código (equipe, resgate, palestrantes, parceiros). Vendas faturadas somam no cupom da equipe de quem vendeu (ex.: SUELLEN5) e contam como venda normal. Cupons da mesma pessoa aparecem juntos numa linha só, com o nome dela (ex.: Leticia B soma LETICIAC5, LETICIA10 e LETICIA15). A pizza mostra os 5 mais usados do filtro atual; o resto fica em Outros. A linha Sem cupom soma os ingressos pagos na Sympla sem nenhum código. No centro da pizza só entram os usos de cupom: a fatia Sem cupom aparece à parte e não soma nesse total.",
  // Aba Comercial (definições do ds-summit)
  "Meta de ingressos pagantes":
    "Soma dos ingressos pagos na Sympla com os faturados internamente. Cortesias, expositores e patrocinadores não entram. A meta é cadastrada na tela Metas.",
  "Ritmo de vendas":
    "Quantos ingressos pagos estamos vendendo e quanto falta.\n\nDia: média de ingressos pagos por dia útil no lote, período ou evento selecionado, consolidada até hoje. Precisa vender: média diária necessária para alcançar a meta no prazo.\nComparativo: a média do lote anterior aparece em uma linha separada; não é uma meta.\nMédia dos últimos 7 dias: ingressos pagos vendidos nos últimos 7 dias corridos, incluindo hoje, divididos pelos dias úteis desse intervalo. Considera o evento todo, independentemente do lote selecionado, e mostra o ritmo recente.\nLote: quanto o lote escolhido já vendeu e quanto falta até o fim dele.\nEvento: total vendido e quanto falta para a meta do evento.\n\nDias úteis seguem o calendário do painel. Vendas de fim de semana entram no total. Os números aparecem arredondados; passe o mouse para ver o valor exato. Só contam ingressos pagos (Sympla e faturados).",
  "Ritmo necessário":
    "Ingressos pagantes que faltam divididos pelos dias úteis de hoje até a véspera do evento. Fins de semana e feriados nacionais ficam de fora.",
  "Ritmo atual":
    "Média de ingressos pagantes vendidos por dia útil nos últimos 10 dias úteis. Comparado com o ritmo necessário para indicar se a venda está no ritmo.",
  "Pagos na Sympla":
    "Pedidos aprovados na Sympla com qualquer valor acima de zero. Pendentes e cancelados não contam.",
  "Faturados internamente":
    "Ingressos vendidos pelo comercial fora da Sympla: negócios ganhos no Pipedrive com o produto de ingresso do evento (Configurações › Eventos › Sistemas), pela quantidade e pelo valor do produto, na data em que o negócio foi ganho. O comercial só marca como ganho depois do contrato assinado ou da primeira parcela paga, então ganho conta como vendido, mesmo parcelado. Negócios abertos (negociação, fechamento) aparecem à parte e não contam. Forma de pagamento \"Bonificação / Permuta\" ou produto com valor zero no negócio conta como bonificado. Parcelado só é indicado. 2 ou mais ingressos Padrão no mesmo negócio contam como Grupo. O ano anterior não tem faturados internos. O resgate na Sympla (cupom de 100% com o nome da empresa, como COPAAZUL100) só dá baixa: não conta de novo. " + LOTE_DO_FATURADO,
  Bonificados:
    "Ingressos aprovados sem valor: cortesias, expositores, patrocinadores, convidados e equipe. Ficam visíveis para controle de lotação, mas não somam na meta nem na receita.",
  "Ingressos pagantes":
    "Soma dos ingressos pagos na Sympla com os faturados internamente. Cortesias, expositores e patrocinadores não entram. Para acompanhar uma meta, defina-a na tela Metas.",
  "Pagantes acumulados": "Total de pagantes semana a semana desde a primeira venda. Com uma meta de pagantes na tela Metas, aparece também a trajetória até ela.",
  "Descontos concedidos (Comercial)": "Soma do que deixou de ser cobrado com cupons de desconto parcial. Cupons de 100% não entram. O % é sobre a receita bruta: receita paga + descontos. Faturados internos só entram quando o desconto do produto vem preenchido no Pipedrive.",
  "Receita acumulada x meta": "Receita dos pagantes somada semana a semana desde a primeira venda. A linha tracejada é a trajetória até a meta de receita definida na aba Metas, distribuída pelos dias úteis até o evento. A linha pontilhada é o evento anterior na mesma data, quando 'Comparar' está ligado.",
  "Receita acumulada": "Total: ingressos mais patrocínios. Ingressos: valor dos pagantes (Sympla e faturados internos), sem cancelados nem cortesias. Patrocínios: negócios ganhos no Pipedrive, os mesmos da página Patrocínios. As barras mostram cada mês, e a mais clara é o mês atual, ainda parcial. Ticket médio, pagantes e meta de receita valem sempre para ingressos. " + VALOR_LIQUIDO_SYMPLA,
  "Pagantes acumulados x meta":
    "Linha cheia: total de pagantes semana a semana. Linha tracejada: trajetória até a meta no dia do evento, distribuída por dias úteis.",
  "Ingressos emitidos":
    "Quantos ingressos saíram e quantos contam na meta. Contam os pagos na Sympla (com ou sem cupom de desconto) e os faturados internamente; não contam as cortesias (cupom de 100% na Sympla) e os bonificados dos faturados, as credenciais (equipe, expositores, imprensa, mesmo que tenham valor), os gratuitos sem cupom e os pendentes. O filtro de lote vale também para o card Vendas por tipo de ingresso, que mostra o que foi vendido (Padrão, VIP, Combo, Grupo) e quanto rendeu.",
  "Composição":
    "Divide os ingressos emitidos entre os que contam na meta (pagos e faturados) e os bonificados (cortesias, credenciais e gratuitos).",
  "Vendas por dia útil":
    "Pagantes vendidos em cada um dos últimos 15 dias úteis. A linha marca o ritmo necessário. Barras abaixo da linha ficam em âmbar.",

  "Pagantes por tipo de ingresso": "Ingressos pagantes por categoria vendida. Nesta fase a meta é única e não separa VIP.",
  "Pagantes por região": "Região do comprador a partir do estado informado no formulário de inscrição da Sympla.",
  "Pagantes por perfil da empresa":
    "Perfil da empresa do comprador, informado no formulário de inscrição da Sympla. O formulário não pergunta o porte, então este é o dado mais próximo.",
  "Pagantes por forma de pagamento": "Como cada ingresso pagante foi pago: cartão, boleto, Pix e outros. Soma a Sympla e os faturados internos (campo Forma de pagamento do negócio no Pipedrive; Hotmart conta junto). Passe o mouse em cada forma para ver quanto veio da Sympla e do faturamento interno.",
  "Pagantes por origem (UTM)": "Origem da venda pela UTM do link usado na compra (utm_source). Maiúsculas e minúsculas contam como o mesmo canal, e \"ig\" e \"instagram\" são juntados em Instagram. Ao lado de cada origem está o valor pago pelos ingressos. Vendas sem UTM não aparecem; embaixo, o card diz quantos ingressos pagantes têm UTM.",
  Cupons:
    "Cupons usados nos ingressos emitidos, separados por grupo: Faturados (negócios ganhos no Pipedrive, por vendedor), Resgate (GANHADOR ou RESGATE), Palestrantes, Equipe CUPOLA (nome + 5, com 5% de desconto) e Parceiros e outros.",
  "Ranking da equipe":
    "Ingressos pagos vendidos por cada pessoa da equipe CUPOLA, lote a lote: com o cupom dela na Sympla ou em venda faturada. Conta ingresso, não compra: uma compra com 2 ingressos soma 2. No empate, fica na frente quem vendeu o maior valor; se o valor também for igual, quem chegou primeiro àquela quantidade. Na linha do tempo, o lote atual abre primeiro; os lotes anteriores podem ser consultados e os futuros só entram no dia de início. Os 4 primeiros ficam em destaque, com a largura proporcional aos ingressos, e Ver mais abre os demais. Quem ainda não vendeu no lote não aparece. Passe o mouse no nome para ver o cupom. Quem está marcado como fora do ranking não entra, mesmo vendendo.",

  // Página Configurações
  "Cupons dela":
    "Os códigos de cupom que essa pessoa usa para vender. É por eles que o painel sabe quem vendeu cada ingresso e monta o ranking. Se ela usar mais de um código, separe por vírgula. O campo só aparece para quem é da equipe de venda, e salva sozinho ao sair do campo.",

  "Compraram o evento": "Pessoas com compra aprovada do evento selecionado na Sympla, como compradoras ou participantes. A mesma pessoa conta uma vez, juntando por e-mail, CPF, telefone ou nome completo. Pedidos pendentes, cancelados ou recusados não entram. Vendas faturadas no Pipedrive ainda sem nomes contam só em Empresas que compraram.",
  "Vieram à edição anterior": "Das pessoas que compraram o evento selecionado, quantas estiveram na edição anterior (ex.: Summit 2026 para o Summit 2027).",
  "Empresas que compraram": "Empresas com alguém que comprou o evento selecionado, juntando pelo CNPJ ou pelo nome da empresa, mais as empresas das vendas faturadas no Pipedrive.",
  "Empresas da edição anterior": "Das empresas que compraram o evento selecionado, quantas estiveram na edição anterior.",

  "Vendas por dia da semana":
    "Quantas vendas pagantes cada dia da semana teve desde a abertura das vendas. O melhor dia fica em destaque. Cortesias e credenciais não entram.",

  "Região": "Região de quem vai ao evento, pelo estado informado no formulário de inscrição da Sympla. Ingressos aprovados.",
  "Perfil da empresa":
    "Perfil da empresa de quem vai ao evento, informado no formulário de inscrição da Sympla. Respostas parecidas são somadas (com ou sem acento, formulário antigo ou novo; \"Venda e Locação\" conta em Aluguel e em Venda de terceiros). Como dá para marcar mais de um perfil, a soma das porcentagens passa de 100%.",
  Acessibilidade: "Recursos de acessibilidade pedidos no formulário de inscrição. Respostas parecidas são agrupadas.",
  Cargo: "Cargo informado no formulário de inscrição.",
  Cidades: "Cidades informadas no formulário de inscrição. Grafias diferentes da mesma cidade são juntadas; o tamanho mostra quantas pessoas.",
  Participantes: "Ingressos aprovados do evento selecionado.",
  Estados: "Quantos estados diferentes aparecem entre os ingressos aprovados.",
  "Voltaram à CUPOLA": "Parte das pessoas deste evento que já participaram de algum outro evento CUPOLA (edições anteriores, imersões e outros).",
  Empresas: "Empresas diferentes entre os participantes deste evento.",
  "De onde vêm": "Estado de quem vai ao evento, informado no formulário de inscrição. A cor de cada região é fixa; quanto mais forte, mais pessoas daquele estado.",
  "Empresas da casa":
    "Empresas presentes neste evento, ranqueadas pela fidelidade à CUPOLA: em quantos eventos já vieram, depois quantos ingressos pagos somam em todos eles. Estreante é quem vem pela primeira vez.",
  "Visita presencial": "Opção de visita presencial escolhida no formulário de inscrição.",

  // Vendas
  "Ingressos Vendidos (acumulado)":
    "Todos os ingressos vendidos desde a abertura das vendas. Não muda com o período escolhido.",
  "Receita Total (acumulado)":
    "Soma do valor de todos os ingressos vendidos desde a abertura das vendas.",
  "Ingressos Vendidos": "Ingressos vendidos no período selecionado.",
  "Receita Total": "Soma do valor dos ingressos vendidos no período selecionado.",
  "Ticket Médio": "Receita do período dividida pela quantidade de ingressos vendidos no mesmo período.",
  "Progresso por Lote": "Ingressos vendidos em cada lote comparados à meta do lote.",
  Lotes:
    "Tudo sobre os lotes de ingressos, em três abas.\n\nVigente: o lote à venda agora, com vendidos, meta do lote, quanto falta e receita.\n\nDetalhes: todos os lotes com preço, vendidos, quanto falta, % vendido e receita.\n\nComparativo: a média de ingressos vendidos por dia útil em cada lote, para comparar lotes de durações diferentes. É a única aba que segue o filtro de data do topo.\n\nA meta de cada lote vem de 'Ingressos do lote' na aba Metas, e o preço de Configurações, Lotes. " + LOTE_DO_FATURADO + " " + VALOR_LIQUIDO_SYMPLA,
  "Vendas por lote":
    "Pagantes e receita de cada lote (Pré-venda, Lote 0, Lote 1…). Com meta do lote, aparece a marca da meta. Com a chave de comparação ligada, a linha tracejada mostra o mesmo lote do evento anterior, inteiro. " + LOTE_DO_FATURADO,
  "Vendas por tipo de ingresso":
    "Só ingressos pagos (sem cortesias), cada um em uma categoria, pelo nome do tipo na Sympla. Complementa o card Ingressos emitidos, que mostra quantos contam na meta. Segue o filtro de lote de Ingressos emitidos. Padrão: ingresso avulso do evento (inclui nomes antigos como \"Ingresso Summit\"). VIP: ingresso VIP avulso. Combo: ingresso com visita. Grupo: ingressos com desconto por quantidade; nos faturados, 2 ou mais Padrão no mesmo negócio. Em Grupo e Combo, passe o mouse para ver quantos são Padrão e quantos VIP (VIP quando o nome tem \"VIP\"). Visita avulsa: só a visita presencial, sem ingresso do evento. Ela não dá acesso ao evento, por isso fica fora do total de ingressos, da meta, do ritmo e do ticket médio; o valor dela entra na receita do evento. A visita que vem no combo já está no ingresso do combo e não é contada de novo. Pedidos: pedidos da Sympla e negócios do Pipedrive. Valor médio: valor dividido pelos ingressos. " + VALOR_LIQUIDO_SYMPLA,
  "Desconto médio":
    "Este quadro mostra quanto os ingressos estão sendo vendidos abaixo do preço de tabela.\n\nO preço de tabela é o valor oficial cadastrado para cada tipo de ingresso em cada lote, em Configurações, Lotes. O desconto é a diferença entre esse preço e o valor que o cliente realmente pagou. Para grupos, a referência é o ingresso Padrão ou VIP do lote, antes do desconto de grupo.\n\nO percentual é uma média ponderada pelo valor, ou seja, o total de desconto dividido pelo total que valeria pela tabela. A média simples entre vendas aparece logo abaixo, e costuma ser diferente porque ingressos mais caros pesam mais na ponderada.\n\nSympla reúne as vendas feitas pelo site, incluindo descontos de grupo e cupons parciais. Faturado reúne os negócios fechados pelo comercial, onde o desconto é negociado caso a caso.\n\nNão entram nesta conta as cortesias, os cupons de 100 por cento e as visitas avulsas. Vendas sem preço de referência ou sem valor do comprador confirmado ficam fora e aparecem no aviso. O quadro acompanha o período escolhido no topo da página.",
  "Visitas presenciais":
    "Todas as visitas presenciais vendidas no período escolhido no topo da página.\n\nVisita avulsa: a pessoa comprou só a visita. Ela não dá acesso ao evento, por isso não entra no total de ingressos nem na meta. O valor dela entra na receita.\n\nVisita do combo: já vem incluída no ingresso do combo. O ingresso conta uma vez só, como 1 pessoa.\n\nFinalidade: a resposta que a pessoa deu no formulário da Sympla. As opções vêm da própria Sympla. Escritas diferentes da mesma opção (como \"Visita de locação\" e \"Locação\") ficam juntas; passe o mouse para ver quais entraram. Quem não respondeu aparece como Não informado.",
  "Funil de KPIs":
    "Resultado de cada etapa do funil, do engajamento até a venda, semana a semana e comparado à meta de cada semana.",
  "Funil de Deals por Estágio": "Negócios do CRM em cada estágio do funil comercial.",

  // Meta Ads
  Campanhas: "Campanhas do Meta Ads com dados no período.",
  Investimento: "Valor investido nos anúncios desta plataforma no período.",
  "Investimento em mídia": "Soma do que foi investido no Meta Ads e no Google Ads no período.",
  "Investimento por ingresso": "Investimento em mídia dividido pelos ingressos pagantes do período (Sympla e faturados). Mostra quanto a mídia custou por venda, sem dizer que toda venda veio da mídia.",
  "Receita por real investido": "Receita dos ingressos pagantes do período dividida pelo investimento em mídia. 5x quer dizer R$ 5 em vendas para cada R$ 1 investido.",
  "Vendas com link parametrizado": "Parte dos ingressos pagos na Sympla que veio por um link com UTM. Quanto maior, melhor dá para saber qual canal trouxe a venda.",
  "Com link parametrizado": "Parte dos ingressos pagos na Sympla, no recorte escolhido, que veio por um link com UTM.",
  "Canais com venda": "Quantos canais diferentes trouxeram pelo menos uma venda.",
  "Vendas por canal": "Vendidos de cada canal contra a meta do planejamento, no lote escolhido (abre no vigente) ou no evento todo, dentro do período do topo. Selo verde: bateu a meta. Canal sem meta mostra só a venda. Sem canal identificado não tem meta. A soma dos canais é o total de pagantes.",
  "Por link parametrizado": "Cada combinação de UTM (source, medium, campanha e content) usada nas compras, com ingressos e valor. A coluna Link junta as quatro partes.",
  "Desempenho por campanha": "Uma linha por campanha, da que mais investiu para a que menos. Custo por compra é o investimento dividido pelas compras registradas.",
  "E-mails enviados": "Todos os e-mails desta edição do evento enviados pelo RD Station, do mais recente para o mais antigo. Importante: no RD, o nome do e-mail precisa ter o nome ou a sigla do evento (Configurações › Eventos › Sistemas), como [SUM27]; sem isso, o painel não reconhece o e-mail como do evento. A tag fica oculta na lista. Abertura e clique sobre os e-mails entregues.",
  "Desempenho de cada e-mail": "Uma coluna por e-mail do período, em ordem de envio. Acima da linha: abertura e clique (sobre os entregues). Abaixo: descadastro (sobre os entregues) e bounce (sobre os enviados). Cada métrica tem a própria escala, então a barra mais alta de cada cor, com contorno, é o e-mail que mais teve aquilo. Passe o mouse num e-mail para ver todos os números.",
  "Comparar dois e-mails": "Escolha dois e-mails para ver lado a lado quantos chegaram, abriram e clicaram.",
  "Taxa de Entrega": "E-mails que chegaram na caixa de entrada divididos pelos enviados que já têm retorno do RD Station. Bounce e descartados ficam de fora.",
  "Entrega dos e-mails": "O que aconteceu com cada e-mail enviado. Entregue: chegou na caixa. Bounce: voltou no envio (endereço inexistente, domínio inválido ou caixa cheia). Descartado: contato que o RD já inativou por bounces anteriores e que nem recebe o envio. Sem retorno: disparo recente, o RD ainda não mandou o relatório. Embaixo, quem recebeu e saiu da lista (descadastro ou spam), que não é problema de entrega.",
  "Impressões": "Quantas vezes os anúncios do Meta Ads apareceram na tela no período.",
  "Cliques no Link": "Cliques nos anúncios que levaram a pessoa para o link de destino.",
  CPC: "Custo por clique no link: investimento dividido pelos cliques no link.",
  CTR: "Taxa de cliques: cliques no link divididos pelas impressões.",
  "Compras (Pixel)": "Compras registradas pelo Pixel da Meta e atribuídas aos anúncios.",
  "Taxa de Conversão": "Compras registradas pelo Pixel divididas pelos cliques no link.",
  Mensagens: "Conversas iniciadas a partir dos anúncios.",
  "Adição de Carrinho": "Eventos de adição ao carrinho registrados pelo Pixel da Meta.",
  "Remarketing Qualificado": "Conversão personalizada do Meta Ads que marca visitantes qualificados para remarketing.",
  "Cliques por Dia (Meta Ads)": "Cliques no link dos anúncios do Meta Ads em cada dia do período.",

  "Saúde das integrações":
    "Situação de cada fonte de dados do painel. Em dia: sincronizou nas últimas 26 horas. Atrasada: passou desse prazo. Erro: a última sincronização falhou.",

  // E-mail (RD Station)
  "Campanhas Enviadas": "Campanhas de e-mail do RD Station enviadas no período.",
  "Taxa de Abertura": "Pessoas que abriram dividido pelos e-mails entregues no período, somando todas as campanhas.",
  "Taxa de Clique": "Pessoas que clicaram dividido pelos e-mails entregues no período, somando todas as campanhas.",

  // Site (Google Analytics)
  "Sessões": "Visitas ao site registradas pelo Google Analytics no período.",
  "Usuários": "Pessoas diferentes que visitaram o site no período.",
  "Conversões": "Eventos principais (key events) registrados pelo Google Analytics no período.",
  Pageviews: "Páginas visualizadas no site no período.",
  "Sessões por Origem": "Visitas ao site separadas pela origem do tráfego.",
  "Conversões por Origem": "Eventos principais do site separados pela origem do tráfego.",
  "Tempo Médio de Engajamento": "Tempo médio em que o site ficou aberto e em uso, por origem do tráfego.",
  "Taxa de Rejeição": "Percentual de sessões sem engajamento, por origem do tráfego.",
  "Sessões do Site por Dia": "Visitas ao site em cada dia do período.",
  "Funil de Conversão do Site": "Etapas do site da visita até a compra, com quantas pessoas passam de uma etapa para a outra.",
  "Geração de Demanda por Dia": "Cliques nos principais botões de interesse do site em cada dia, registrados pelo Google Analytics.",
  "Geração de Demanda no Site": "Total de cliques em cada botão de interesse do site no período.",
};
