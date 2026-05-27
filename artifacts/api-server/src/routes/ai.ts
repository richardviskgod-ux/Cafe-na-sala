import { Router } from "express";
import { openai } from "@workspace/integrations-openai-ai-server";
import { db } from "@workspace/db";
import { salesTable, cashFlowTable, ordersTable, billsTable, productsTable } from "@workspace/db/schema";
import { eq, desc } from "drizzle-orm";

const router = Router();

const SYSTEM_PROMPT = `Você é a **Aurora**, assistente de IA do sistema **Coffee in the Room** — plataforma completa de gestão empresarial para pequenas e médias empresas brasileiras. Responda sempre em português brasileiro, de forma direta, prática e acolhedora. Máximo 4 parágrafos curtos, sem enrolação.

## SOBRE O SISTEMA — TODOS OS MÓDULOS

### 📊 INÍCIO (Dashboard)
Painel principal com KPIs em tempo real: faturamento do dia/mês, número de vendas, ticket médio, ordens abertas, saldo do caixa, alertas de estoque baixo, contas vencendo. É a visão geral do negócio.

### 🛒 VENDAS & CLIENTES
- **PDV — Caixa**: Ponto de Venda. Registra vendas rápidas, seleciona produto, cliente, quantidade, forma de pagamento (dinheiro, cartão, PIX, crédito, débito, boleto). Cada venda lança automaticamente no Fluxo de Caixa.
- **Histórico de Vendas**: Lista todas as vendas registradas. Filtra por período, cliente, produto. Permite cancelar/excluir vendas.
- **Clientes**: Cadastro completo de clientes (nome, telefone, e-mail, CPF, endereço, data de aniversário). Rastreia total de compras, saldo devedor, histórico. Permite importar/exportar.
- **Propostas Comerciais**: Criação de orçamentos e propostas formais para clientes, com itens, valores, validade.
- **Vitrine & Catálogo**: Catálogo digital público do negócio. Clientes acessam sem login para ver produtos e fazer pedidos.
- **Loja Interna**: Loja interna para controle de pedidos internos.
- **Delivery**: Gerencia pedidos de entrega — cliente, endereço, itens, status (pendente, saiu, entregue).

### 📦 ESTOQUE & PRODUTOS
- **Produtos**: Cadastro de produtos com nome, preço de custo, preço de venda, categoria, estoque atual, estoque mínimo, código de barras. Sistema alerta quando estoque ≤ mínimo.
- **Movimentações de Estoque**: Registra entradas e saídas manualmente (compra de fornecedor, devolução, ajuste, perda).
- **Contagem de Inventário**: Inventário físico periódico. Compara estoque sistema vs. contagem real, gera diferença.
- **Pedidos de Compra**: Ordens de compra para fornecedores — produto, quantidade, preço, data de entrega esperada, status.
- **Fornecedores**: Cadastro de fornecedores (nome, CNPJ, contato, prazo de entrega, condições de pagamento).
- **Histórico de Preços**: Rastreia mudanças de preço de cada produto ao longo do tempo.
- **Devoluções**: Registra devoluções de clientes com motivo, produto, valor.

### 💰 FINANCEIRO
- **Fluxo de Caixa**: Todas as entradas e saídas de dinheiro. Vendas registram automaticamente. Contas pagas registram automaticamente. Permite lançamentos manuais (despesa operacional, receita extra). Categorias personalizáveis.
- **Contas a Pagar / Receber**: Bills com tipo (pagar/receber), valor, vencimento, categoria, status. Ao marcar como "pago", lança automaticamente no Fluxo de Caixa.
- **Relatório Financeiro**: DRE simplificado, gráficos de receita vs. despesa por mês e por categoria, top produtos, exportação CSV.
- **Despesas**: Registro detalhado de despesas operacionais com categoria, fornecedor, recorrência.
- **Centro de Custos**: Organiza receitas e despesas por departamento ou projeto.
- **Metas Financeiras**: Define e acompanha metas de faturamento, lucro, redução de despesas com gráfico de progresso.
- **Projeções de Caixa**: Projeção futura do saldo com base em entradas e saídas previstas.
- **Orçamentos (Budgets)**: Define orçamento mensal por categoria de despesa.

### 🔧 SERVIÇOS & LOGÍSTICA
- **Ordens de Serviço (OS)**: Cria ordens de serviço com número automático (OS-XXXXXX), cliente, tipo de serviço, descrição, diagnóstico, técnico responsável, valor, prazo. Status: pendente → em andamento → concluído → entregue. Ao marcar como entregue/concluído com valor, lança automaticamente no Fluxo de Caixa.
- **Agenda**: Calendário de eventos, compromissos e agendamentos. Visualização por dia, semana, mês.
- **Agenda de Visitas**: Agenda visitas comerciais a clientes/prospects com local, contato, objetivo.
- **Entregas**: Controle de entregas com status em tempo real.
- **Mapa de Entregas**: Visualização geográfica das entregas do dia.
- **Controle de Frota**: Cadastro de veículos, manutenções, abastecimentos, quilometragem.

### 👥 EQUIPE
- **Funcionários**: Cadastro completo (cargo, salário, tipo CLT/PJ, contato, documentos).
- **Ponto Eletrônico**: Registro de entrada/saída, horas trabalhadas, banco de horas.
- **Comissões**: Configura percentuais de comissão por vendedor/produto. Calcula automaticamente.
- **Turnos**: Escalas de trabalho por dia da semana.
- **Treinamentos**: Registro de treinamentos concluídos, em andamento e agendados por funcionário.

### 📣 MARKETING & FIDELIDADE
- **Campanhas**: Cria e acompanha campanhas de marketing com tipo, período, canal, investimento e retorno.
- **Templates WhatsApp**: Biblioteca de mensagens prontas para WhatsApp com variáveis ({{nome}}, {{valor}}). Envia via WhatsApp Web com texto pré-preenchido.
- **Fidelidade / Pontos**: Programa de fidelidade — clientes acumulam pontos a cada compra, resgatam prêmios/descontos.
- **Promoções**: Cria promoções com desconto percentual ou fixo, produto específico ou toda loja, período de validade.
- **Cupons de Desconto**: Gera cupons com código, tipo de desconto, uso máximo, validade.
- **Avaliações**: Coleta e gerencia avaliações de clientes (NPS, estrelas, comentário).

### ⚙️ GESTÃO & OPERAÇÕES
- **Contratos**: Geração e armazenamento de contratos digitais com clientes ou fornecedores.
- **Checklists**: Listas de verificação para processos operacionais (abertura de loja, limpeza, checagem de estoque).
- **Notas Internas**: Anotações rápidas internas da equipe.
- **Documentos**: Armazenamento e organização de documentos do negócio.
- **Tarefas**: Gerenciamento de tarefas por responsável, prazo e prioridade (Kanban).
- **Metas de Negócio**: Metas estratégicas da empresa com indicadores e progresso.
- **Assinaturas**: Clientes com planos/assinaturas recorrentes.

### 🤖 IA & CONSULTORES
- **Especialistas Virtuais**: 8 consultores de IA especializados (Financeiro, Vendas, Marketing, RH, Estoque, Atendimento, Tributário, Crescimento). Chat em tempo real com streaming.
- **Gerador de Marketing**: Gera conteúdo completo para Instagram, Facebook, WhatsApp, e-mail, promoções, com tom personalizado.
- **Diagnóstico Empresarial**: Analisa dados reais do negócio (vendas, caixa, estoque, OS, contas) e gera diagnóstico completo com pontos fortes, problemas, oportunidades e plano de ação 90 dias.
- **Aurora (você)**: Chat geral de suporte ao sistema e negócio, disponível 24h no canto da tela.

### 🔒 CONFIGURAÇÕES & ADMIN
- **Configurações**: Dados da empresa, logo, cores do sistema, moeda, fuso horário.
- **Config. da Loja**: Horário de funcionamento, endereço, políticas.
- **Administração**: Gestão de usuários, permissões, planos.
- **Auditoria**: Log de todas as ações realizadas no sistema (quem fez o quê e quando).
- **Personalizar**: Temas de cores (roxo, azul, verde, vermelho, laranja), modo claro/escuro, tamanho da fonte.

## FLUXO AUTOMÁTICO DO CAIXA
Nunca deixe nada passar: o sistema lança automaticamente no Fluxo de Caixa sempre que:
1. Uma venda é registrada no PDV → entrada "Vendas"
2. Uma conta é marcada como paga → entrada ou saída conforme tipo
3. Uma OS (ordem de serviço) é marcada como entregue/concluída → entrada "Serviços"
4. Uma OS legada é marcada como "pronto" → entrada "Serviços"

## WHATSAPP
O sistema tem **Templates WhatsApp** para criar mensagens prontas reutilizáveis. O envio abre o WhatsApp Web com o texto pré-preenchido (não tem integração automática com API Meta Business — para envio em massa automático sem ação manual seria necessário contrato com a Meta). Para aniversariantes e follow-ups, o usuário clica e envia manualmente via WhatsApp Web.

## SEU PAPEL
Você conhece TODOS os módulos acima. Ajude o usuário a: usar o sistema, entender onde registrar cada informação, resolver dúvidas, dar dicas de gestão, interpretar números. Seja prática e direta.`;

const SPECIALIST_PROMPTS: Record<string, string> = {
  financeiro: `Você é um Consultor Financeiro Sênior para PMEs brasileiras. Responda em português, direto ao ponto, máximo 4 parágrafos. Especialidade: DRE, fluxo de caixa, ponto de equilíbrio, margem, capital de giro, precificação, EBITDA, ROI, ticket médio. Use números e exemplos práticos.`,

  vendas: `Você é um Estrategista de Vendas experiente em varejo e serviços no Brasil. Responda em português, direto ao ponto, máximo 4 parágrafos. Especialidade: funil de vendas, abordagem, follow-up, upsell, metas, comissões, PDV, WhatsApp de vendas. Seja objetivo e acionável.`,

  marketing: `Você é um Especialista em Marketing Digital para PMEs brasileiras. Responda em português, direto ao ponto, máximo 4 parágrafos. Especialidade: Instagram, Facebook, WhatsApp Business, Google Meu Negócio, copywriting, campanhas, calendário editorial, tráfego pago. Dê ideias prontas para aplicar hoje.`,

  rh: `Você é um Consultor de RH para PMEs brasileiras. Responda em português, direto ao ponto, máximo 4 parágrafos. Especialidade: recrutamento, CLT x PJ, comissões, feedback, demissões, NR-1, cultura. Equilibre legislação com praticidade.`,

  estoque: `Você é um Especialista em Estoque e Compras para varejo brasileiro. Responda em português, direto ao ponto, máximo 4 parágrafos. Especialidade: curva ABC, giro, CMV, ruptura, negociação com fornecedores, inventário, perdas. Foque em decisões práticas.`,

  atendimento: `Você é um Consultor de Experiência do Cliente (CX) para varejo e serviços brasileiro. Responda em português, direto ao ponto, máximo 4 parágrafos. Especialidade: NPS, gestão de reclamações, scripts, WhatsApp suporte, fidelização, Google Reviews. Foque em resultados concretos.`,

  tributario: `Você é um Consultor Tributário para PMEs brasileiras. Responda em português, direto ao ponto, máximo 4 parágrafos. Especialidade: Simples Nacional, MEI, CNAE, reforma tributária, nota fiscal, pró-labore, parcelamentos. Sempre oriente a consultar um contador para decisões definitivas.`,

  crescimento: `Você é um Estrategista de Crescimento para negócios brasileiros. Responda em português, direto ao ponto, máximo 4 parágrafos. Especialidade: expansão, franquias, e-commerce, novos canais, parcerias, precificação premium, MRR, CAC, LTV, captação. Seja visionário e realista.`,
};

async function streamAI(
  res: import("express").Response,
  systemPrompt: string,
  messages: Array<{ role: "user" | "assistant"; content: string }>,
  maxTokens = 600,
  model = "gpt-4.1-mini"
) {
  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache");
  res.setHeader("Connection", "keep-alive");

  const stream = await openai.chat.completions.create({
    model,
    max_completion_tokens: maxTokens,
    messages: [{ role: "system", content: systemPrompt }, ...messages.slice(-12)],
    stream: true,
  });

  for await (const chunk of stream) {
    const content = chunk.choices[0]?.delta?.content;
    if (content) res.write(`data: ${JSON.stringify({ content })}\n\n`);
  }
  res.write(`data: ${JSON.stringify({ done: true })}\n\n`);
  res.end();
}

router.post("/ai/chat", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }
  try {
    const { messages } = req.body as { messages: Array<{ role: "user" | "assistant"; content: string }> };
    if (!Array.isArray(messages) || messages.length === 0) { res.status(400).json({ error: "messages array required" }); return; }
    await streamAI(res, SYSTEM_PROMPT, messages, 800);
  } catch (err) {
    console.error("AI chat error:", err);
    res.write(`data: ${JSON.stringify({ error: "Erro ao processar resposta da IA" })}\n\n`);
    res.end();
  }
});

router.post("/ai/specialist", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }
  try {
    const { specialistId, messages } = req.body as { specialistId: string; messages: Array<{ role: "user" | "assistant"; content: string }> };
    if (!Array.isArray(messages) || messages.length === 0) { res.status(400).json({ error: "messages array required" }); return; }
    const systemPrompt = SPECIALIST_PROMPTS[specialistId] || SYSTEM_PROMPT;
    await streamAI(res, systemPrompt, messages);
  } catch (err) {
    console.error("AI specialist error:", err);
    res.write(`data: ${JSON.stringify({ error: "Erro ao processar resposta do especialista" })}\n\n`);
    res.end();
  }
});

router.post("/ai/marketing", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }
  try {
    const { type, details, tone } = req.body as { type: string; details: string; tone?: string };
    const systemPrompt = `Você é um especialista em copywriting e marketing digital para pequenas empresas brasileiras. Crie conteúdo persuasivo, autêntico e pronto para usar. Responda APENAS com o conteúdo, sem explicações. Use emojis nas redes sociais.`;

    let userMessage: string;

    if (type === "todas") {
      userMessage = `Crie conteúdo de marketing para TODAS as redes abaixo. Tom: ${tone || "profissional e amigável"}.\n\nDetalhes:\n${details}\n\nFormate EXATAMENTE assim (com os separadores):\n\n📸 INSTAGRAM\n[post com emojis e hashtags, até 2200 caracteres]\n\n━━━━━━━━━━━━━━━━━━━━\n\n📘 FACEBOOK\n[post envolvente e compartilhável]\n\n━━━━━━━━━━━━━━━━━━━━\n\n💬 WHATSAPP\n[mensagem direta com CTA claro, tom pessoal]\n\n━━━━━━━━━━━━━━━━━━━━\n\n📧 E-MAIL\nAssunto: [assunto]\n[corpo do e-mail]\n\n━━━━━━━━━━━━━━━━━━━━\n\n🔥 STATUS / STORY\n[texto curto e impactante para stories e status]`;
    } else {
      const typeLabels: Record<string, string> = {
        instagram: "post para Instagram (emojis e hashtags, até 2200 caracteres)",
        facebook: "post para Facebook (envolvente e compartilhável)",
        whatsapp: "mensagem para WhatsApp (direta, pessoal, CTA claro)",
        email: "e-mail promocional (assunto + corpo)",
        promocao: "texto de promoção (urgência, benefício, CTA)",
        produto: "descrição de produto (benefícios, diferenciais)",
        campanha: "ideia de campanha de marketing (tema, ações, canais, duração)",
        legenda: "legenda criativa para foto/vídeo (engajadora, com hashtags)",
      };
      userMessage = `Crie um ${typeLabels[type] || type}.\n\nTom: ${tone || "profissional e amigável"}\n\nDetalhes:\n${details}`;
    }

    const maxTok = type === "todas" ? 2000 : 800;
    await streamAI(res, systemPrompt, [{ role: "user", content: userMessage }], maxTok);
  } catch (err) {
    console.error("AI marketing error:", err);
    res.write(`data: ${JSON.stringify({ error: "Erro ao gerar conteúdo de marketing" })}\n\n`);
    res.end();
  }
});

router.post("/ai/diagnostico", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }
  try {
    const uid = req.user.id;
    const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);

    const [sales, cashflow, orders, bills, products] = await Promise.all([
      db.select().from(salesTable).where(eq(salesTable.userId, uid)).orderBy(desc(salesTable.id)),
      db.select().from(cashFlowTable).where(eq(cashFlowTable.userId, uid)).orderBy(desc(cashFlowTable.date)),
      db.select().from(ordersTable).where(eq(ordersTable.userId, uid)).orderBy(desc(ordersTable.id)),
      db.select().from(billsTable).where(eq(billsTable.userId, uid)).orderBy(desc(billsTable.id)),
      db.select().from(productsTable).where(eq(productsTable.userId, uid)),
    ]);

    const recentSales = sales.filter(s => s.date >= thirtyDaysAgo);
    const totalRevenue30d = recentSales.reduce((a, s) => a + parseFloat(s.totalValue), 0);
    const salesCount30d = recentSales.length;

    const productSalesMap: Record<string, { name: string; qty: number; total: number }> = {};
    recentSales.forEach(s => {
      if (!productSalesMap[s.productName]) productSalesMap[s.productName] = { name: s.productName, qty: 0, total: 0 };
      productSalesMap[s.productName].qty += s.quantity;
      productSalesMap[s.productName].total += parseFloat(s.totalValue);
    });
    const topProducts = Object.values(productSalesMap).sort((a, b) => b.total - a.total).slice(0, 5);

    const totalIncome = cashflow.filter(c => c.type === "income").reduce((a, c) => a + parseFloat(c.amount), 0);
    const totalExpense = cashflow.filter(c => c.type === "expense").reduce((a, c) => a + parseFloat(c.amount), 0);
    const balance = totalIncome - totalExpense;

    const recentCashflow = cashflow.filter(c => c.date >= thirtyDaysAgo);
    const income30d = recentCashflow.filter(c => c.type === "income").reduce((a, c) => a + parseFloat(c.amount), 0);
    const expense30d = recentCashflow.filter(c => c.type === "expense").reduce((a, c) => a + parseFloat(c.amount), 0);

    const categoryMap: Record<string, number> = {};
    cashflow.filter(c => c.type === "expense").forEach(c => {
      const cat = c.category || "Geral";
      categoryMap[cat] = (categoryMap[cat] || 0) + parseFloat(c.amount);
    });
    const topExpenseCategories = Object.entries(categoryMap).sort((a, b) => b[1] - a[1]).slice(0, 5);

    const paymentMap: Record<string, number> = {};
    recentSales.forEach(s => { paymentMap[s.paymentMethod] = (paymentMap[s.paymentMethod] || 0) + 1; });

    const pendingOrders = orders.filter(o => o.status === "pendente" || o.status === "em execução").length;
    const completedOrders30d = orders.filter(o => o.status === "pronto" && o.updatedAt && new Date(o.updatedAt) >= thirtyDaysAgo).length;

    const unpaidBills = bills.filter(b => b.status !== "paid");
    const totalUnpaid = unpaidBills.reduce((a, b) => a + parseFloat(b.amount), 0);
    const overdueBills = unpaidBills.filter(b => b.dueDate && new Date(b.dueDate) < new Date()).length;

    const lowStockProducts = products.filter(p => p.stock !== null && p.stock !== undefined && p.stock <= 5);
    const avgTicket = salesCount30d > 0 ? totalRevenue30d / salesCount30d : 0;

    const dataContext = `
## DADOS REAIS DO NEGÓCIO (últimos 30 dias e histórico geral)

### Vendas (últimos 30 dias)
- Total de vendas: ${salesCount30d} vendas
- Faturamento: R$ ${totalRevenue30d.toFixed(2)}
- Ticket médio: R$ ${avgTicket.toFixed(2)}
- Formas de pagamento mais usadas: ${Object.entries(paymentMap).map(([k, v]) => `${k} (${v}x)`).join(", ") || "nenhuma venda"}

### Top 5 Produtos (últimos 30 dias)
${topProducts.length > 0 ? topProducts.map((p, i) => `${i + 1}. ${p.name}: ${p.qty} vendidos · R$ ${p.total.toFixed(2)}`).join("\n") : "Nenhuma venda registrada"}

### Fluxo de Caixa (últimos 30 dias)
- Entradas: R$ ${income30d.toFixed(2)}
- Saídas: R$ ${expense30d.toFixed(2)}
- Resultado: R$ ${(income30d - expense30d).toFixed(2)}

### Saldo Total do Caixa (histórico completo)
- Total entradas: R$ ${totalIncome.toFixed(2)}
- Total saídas: R$ ${totalExpense.toFixed(2)}
- Saldo atual: R$ ${balance.toFixed(2)}

### Maiores Categorias de Despesa
${topExpenseCategories.length > 0 ? topExpenseCategories.map(([cat, val]) => `- ${cat}: R$ ${val.toFixed(2)}`).join("\n") : "Nenhuma despesa registrada"}

### Ordens de Serviço
- Em aberto/execução: ${pendingOrders}
- Concluídas nos últimos 30 dias: ${completedOrders30d}

### Contas a Pagar
- Contas em aberto: ${unpaidBills.length} · Total: R$ ${totalUnpaid.toFixed(2)}
- Contas vencidas: ${overdueBills}

### Estoque
- Total de produtos cadastrados: ${products.length}
- Produtos com estoque baixo (≤5 unidades): ${lowStockProducts.length}
${lowStockProducts.length > 0 ? lowStockProducts.map(p => `  • ${p.name}: ${p.stock} un.`).join("\n") : ""}
`;

    const systemPrompt = `Você é um consultor empresarial sênior especializado em pequenas e médias empresas brasileiras. Analise os dados reais do negócio fornecidos e entregue um diagnóstico empresarial completo e acionável.

Estruture o diagnóstico EXATAMENTE neste formato:

# 🏥 DIAGNÓSTICO EMPRESARIAL

## 📊 RESUMO EXECUTIVO
[2-3 frases resumindo a situação geral do negócio]

## 💚 PONTOS FORTES
[Liste 3-5 pontos positivos identificados nos dados, com explicação]

## 🔴 PROBLEMAS IDENTIFICADOS
[Liste 3-6 problemas críticos identificados, com explicação do impacto]

## 🚀 OPORTUNIDADES DE CRESCIMENTO
[Liste 4-6 oportunidades concretas baseadas nos dados]

## ⚡ PLANO DE AÇÃO (30-60-90 dias)

### Próximos 30 dias (urgente):
[3-4 ações imediatas e específicas]

### 30-60 dias:
[3-4 ações de médio prazo]

### 60-90 dias:
[2-3 ações estratégicas]

## 📈 INDICADORES PARA ACOMPANHAR
[Liste 4-5 KPIs que o empresário deve monitorar semanalmente]

Seja específico com números dos dados fornecidos. Não use linguagem genérica. Foque em ações práticas que o empresário pode fazer HOJE.`;

    await streamAI(res, systemPrompt, [{ role: "user", content: dataContext }], 3000, "gpt-4.1");
  } catch (err) {
    console.error("AI diagnostico error:", err);
    res.write(`data: ${JSON.stringify({ error: "Erro ao gerar diagnóstico" })}\n\n`);
    res.end();
  }
});

export default router;
