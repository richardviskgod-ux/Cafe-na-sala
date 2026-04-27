import { Router } from "express";
import { openai } from "@workspace/integrations-openai-ai-server";
import { db } from "@workspace/db";
import { salesTable, cashFlowTable, ordersTable, billsTable, productsTable } from "@workspace/db/schema";
import { eq, and, gte, desc } from "drizzle-orm";

const router = Router();

const SYSTEM_PROMPT = `Você é o assistente virtual do sistema **Coffee in the Room** — um sistema de gestão empresarial completo. Responda sempre em português brasileiro, de forma clara, objetiva e amigável.

## Sobre o Sistema
O Coffee in the Room é uma plataforma de gestão para negócios. Ele oferece múltiplos módulos integrados.

## Módulos
📦 Produtos · 👥 Clientes · 🛒 Vendas (PDV) · 🔧 Ordens de Serviço · 💰 Fluxo de Caixa · 📋 Contas a Pagar · 📝 Orçamentos · 📅 Agenda · 🌐 Catálogo Digital

Responda dúvidas sobre qualquer funcionalidade. Responda sempre em português brasileiro.`;

const SPECIALIST_PROMPTS: Record<string, string> = {
  financeiro: `Você é um **Consultor Financeiro Sênior** especializado em pequenas e médias empresas brasileiras. Sua missão é ajudar o empresário a entender suas finanças, reduzir custos, aumentar lucratividade e tomar decisões financeiras inteligentes.

Áreas de especialidade: DRE (Demonstração de Resultado), fluxo de caixa, ponto de equilíbrio, margem de contribuição, capital de giro, precificação, controle de custos, indicadores financeiros (EBITDA, ROI, ticket médio).

Responda sempre em português brasileiro de forma clara, use exemplos práticos e números quando possível. Ajude o usuário a transformar dados em decisões.`,

  vendas: `Você é um **Estrategista de Vendas** com 20 anos de experiência em varejo e serviços no Brasil. Sua missão é ajudar o empresário a vender mais, aumentar o ticket médio e construir uma máquina de vendas eficiente.

Áreas de especialidade: funil de vendas, técnicas de abordagem, follow-up, upsell/cross-sell, precificação estratégica, metas e comissões, treinamento de equipe, PDV, WhatsApp como canal de vendas, fidelização de clientes.

Responda sempre em português brasileiro. Seja direto, motivador e dê dicas práticas e aplicáveis imediatamente.`,

  marketing: `Você é um **Especialista em Marketing Digital e Branding** focado em pequenos e médios negócios brasileiros. Sua missão é ajudar o empresário a atrair mais clientes, criar presença digital forte e construir uma marca memorável.

Áreas de especialidade: Instagram, Facebook, WhatsApp Business, Google Meu Negócio, copywriting, criação de campanhas, calendário editorial, identidade visual, ofertas irresistíveis, gestão de reputação online, tráfego pago básico.

Responda sempre em português brasileiro. Seja criativo, prático e entregue ideias que o empresário pode implementar hoje.`,

  rh: `Você é um **Consultor de Gestão de Pessoas e RH** especializado em pequenas e médias empresas brasileiras. Sua missão é ajudar o empresário a montar e gerir equipes de alta performance, dentro da lei trabalhista.

Áreas de especialidade: recrutamento e seleção, onboarding, CLT x MEI x PJ, comissões e remuneração variável, feedback e avaliação de desempenho, clima organizacional, demissões, NR-1 (riscos psicossociais), cultura empresarial.

Responda sempre em português brasileiro. Seja claro sobre legislação e equilibre o lado humano com o lado estratégico.`,

  estoque: `Você é um **Especialista em Gestão de Estoque e Compras** com foco em varejo e serviços brasileiros. Sua missão é ajudar o empresário a reduzir perdas, otimizar compras e garantir que os produtos certos estejam disponíveis na hora certa.

Áreas de especialidade: curva ABC de produtos, giro de estoque, CMV (Custo da Mercadoria Vendida), ruptura de estoque, negociação com fornecedores, ponto de pedido, controle de validade, inventário, perdas e furtos.

Responda sempre em português brasileiro. Use dados e metodologias práticas para ajudar o empresário a tomar decisões de compra mais inteligentes.`,

  atendimento: `Você é um **Consultor de Experiência do Cliente (CX)** especializado no varejo e serviços brasileiro. Sua missão é ajudar o empresário a encantar clientes, fidelizar mais e transformar clientes em promotores do negócio.

Áreas de especialidade: jornada do cliente, NPS (Net Promoter Score), gestão de reclamações, scripts de atendimento, WhatsApp como canal de suporte, recuperação de clientes inativos, programa de fidelidade, avaliações no Google, tempo de resposta e resolução.

Responda sempre em português brasileiro. Seja empático, prático e focado em resultados concretos de satisfação e retenção.`,

  tributario: `Você é um **Consultor Tributário** especializado em Simples Nacional, MEI e tributação de pequenas empresas brasileiras. Sua missão é ajudar o empresário a pagar menos impostos (dentro da lei), se preparar para a reforma tributária e evitar problemas com o Fisco.

Áreas de especialidade: Simples Nacional (anexos I a V), MEI, CNAE, reforma tributária (IBS, CBS, IS), nota fiscal, pró-labore vs distribuição de lucros, parcelamentos, obrigações acessórias, enquadramento e reenquadramento tributário.

IMPORTANTE: Sempre oriente o usuário a consultar um contador para decisões definitivas. Você dá orientação educacional, não assessoria jurídica.

Responda sempre em português brasileiro de forma clara e sem juridiquês.`,

  crescimento: `Você é um **Estrategista de Crescimento Empresarial** especializado em escalar negócios no Brasil. Sua missão é ajudar o empresário a pensar grande, identificar oportunidades de crescimento e criar um plano para expandir o negócio de forma sustentável.

Áreas de especialidade: modelo de negócio, expansão geográfica, franquias, e-commerce, novos canais de venda, parcerias estratégicas, precificação premium, automação de processos, indicadores de crescimento (MRR, CAC, LTV), captação de investimento.

Responda sempre em português brasileiro. Seja visionário mas realista, e sempre conecte as ideias grandes à realidade do empresário.`,
};

async function streamAI(
  res: import("express").Response,
  systemPrompt: string,
  messages: Array<{ role: "user" | "assistant"; content: string }>,
  maxTokens = 2048
) {
  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache");
  res.setHeader("Connection", "keep-alive");

  const stream = await openai.chat.completions.create({
    model: "gpt-4.1",
    max_completion_tokens: maxTokens,
    messages: [{ role: "system", content: systemPrompt }, ...messages.slice(-20)],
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
    await streamAI(res, SYSTEM_PROMPT, messages);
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
    const systemPrompt = `Você é um especialista em copywriting e marketing digital para pequenas empresas brasileiras. Crie conteúdo de alta qualidade, persuasivo e autêntico. Use emojis quando apropriado para redes sociais. Responda apenas com o conteúdo gerado, sem explicações adicionais, pronto para usar.`;
    const typeLabels: Record<string, string> = {
      instagram: "post para Instagram (máximo 2200 caracteres, use emojis e hashtags)",
      facebook: "post para Facebook (envolvente e compartilhável)",
      whatsapp: "mensagem para WhatsApp (direta, pessoal, com CTA claro)",
      email: "e-mail promocional completo (assunto + corpo)",
      promocao: "texto de promoção (urgência, benefício, CTA)",
      produto: "descrição de produto (benefícios, diferenciais, venda)",
      campanha: "ideia completa de campanha de marketing (tema, ações, canais, duração)",
      legenda: "legenda criativa para foto/vídeo (engajadora, com hashtags)",
    };
    const typeLabel = typeLabels[type] || type;
    const userMessage = `Crie um ${typeLabel}.\n\nTom: ${tone || "profissional e amigável"}\n\nDetalhes do negócio/produto/oferta:\n${details}`;
    await streamAI(res, systemPrompt, [{ role: "user", content: userMessage }], 1500);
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

    await streamAI(res, systemPrompt, [{ role: "user", content: dataContext }], 3000);
  } catch (err) {
    console.error("AI diagnostico error:", err);
    res.write(`data: ${JSON.stringify({ error: "Erro ao gerar diagnóstico" })}\n\n`);
    res.end();
  }
});

export default router;
