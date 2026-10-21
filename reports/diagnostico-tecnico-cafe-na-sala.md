# Café na Sala — Diagnóstico técnico do projeto existente

**Etapa 1 · Plano Intermediário · Yuki Tecnologia**  
**Data da análise:** 21/10/2026.  
**Resultado:** base real e reutilizável, com implementação parcial do Plano Intermediário. Não há evidência para declarar o plano integralmente concluído.

## 1. Escopo, método e limites

Esta auditoria não implementou funcionalidades, não corrigiu os problemas encontrados, não alterou tabelas nem registros e não substituiu componentes do sistema. Os únicos arquivos de entrega são este relatório e sua versão HTML.

Referência de requisitos: `attached_assets/Pasted-PROJETO-OFICIAL-DE-DESENVOLVIMENTO-CAF-NA-SALA-Plano-In_1792588030677.txt`, com 579 linhas disponíveis. O texto termina truncado em “Não apresentar como concluí”; a análise cobre os requisitos legíveis, sem inventar a continuação.

Evidências obtidas nesta etapa:

- Inspeção de código, roteamento, contratos, dependências e pontos de persistência.
- Consulta somente de leitura ao catálogo do PostgreSQL de desenvolvimento: tabelas, colunas, restrições, índices e configuração de RLS. Não foi necessário consultar valores de credenciais ou dados pessoais.
- `pnpm run typecheck`: concluído sem erros no backend, frontend, bibliotecas e sandbox.
- HTTP sem autenticação: `/` e `/api/healthz` retornaram 200; `/api/products`, `/api/settings` e `/api/traceability/workspaces` retornaram 401.
- Confirmação de autenticação Clerk gerenciada, sem alteração de configuração.
- Revisão estática complementar dos fluxos financeiros, PDV, compras, inventário, devoluções, portal e pagamentos.

**Não executado nesta etapa:** novos testes de navegador; suites que criam dados; cobranças Pix/cartão; emissão fiscal; envio de WhatsApp; teste de restauração; teste de carga; varredura automatizada de segurança; homologação de impressoras ou câmera física; auditoria do ambiente publicado.

**Evidência anterior desta conversa, não repetida nesta auditoria:** suites de consistência financeira e rastreabilidade passaram após as respectivas correções. Um teste de navegador verificou recebimento, instalação, vínculo cliente–OS, baixa de estoque, persistência, bloqueio/liberação, CSV e layout móvel da rastreabilidade. Esses resultados não validam os demais módulos.

### Convenção de referências

- `WEB/` = `artifacts/coffee-in-the-room/src/`.
- `API/` = `artifacts/api-server/src/`.
- `DB/` = `lib/db/src/schema/`.
- Linhas referem-se à versão examinada. Podem mudar em etapas futuras.
- “Código” significa evidência estática; “teste anterior” não significa nova execução.

## 2. Arquitetura atual

```text
React + Vite + TypeScript
  Wouter / Tailwind / shadcn / Framer Motion / React Query
  Clerk no navegador
      |
      | HTTP no mesmo domínio /api
      v
Express 5 + TypeScript + Clerk middleware
  requireAuth -> conta local canônica
  rotas -> serviços transacionais ou CRUD direto
      |
      v
Drizzle ORM + node-postgres -> PostgreSQL

Bibliotecas compartilhadas:
  OpenAPI -> Orval -> cliente React e validadores Zod
  operações manuais convivem com operações geradas

Integrações:
  Clerk / OpenAI via integração de IA / App Storage
  adaptadores Efí Pix e Mercado Pago / cotações AwesomeAPI
```

### Organização

| Área | Localização | Situação |
|---|---|---|
| Aplicação principal | `artifacts/coffee-in-the-room` | React/Vite, frontend funcional existente |
| API | `artifacts/api-server` | Express 5, routers registrados em `API/routes/index.ts` |
| Banco | `lib/db` | PostgreSQL/Drizzle; banco existente preservado |
| Contrato | `lib/api-spec` | OpenAPI com geração Orval |
| Cliente compartilhado | `lib/api-client-react` | Hooks gerados e operações manuais |
| Validação | `lib/api-zod` | Validadores gerados; várias rotas adicionais validam manualmente |
| Sandbox | `artifacts/mockup-sandbox` | Preview de componentes; não é um segundo sistema comercial |
| Ferramentas | `scripts`, pnpm workspace | TypeScript, build esbuild/Vite e scripts auxiliares |

Versões declaradas: Node 24, TypeScript 5.9, Express 5, React/Vite, PostgreSQL e Drizzle. A aplicação não precisa ser reconstruída para evoluir.

O inventário estático encontrou **217 declarações de operações de router** e **21 operações no OpenAPI principal**; 196 declarações não encontraram correspondência nessa comparação textual de método e caminho. Isso evidencia cobertura contratual limitada, não uma medida de cobertura funcional ou de testes.

O roteamento principal importa muitas páginas diretamente. Existem também oito arquivos de páginas não importados pelo roteador principal: `Calendar`, `ServiceOrders`, `Relatorios`, `Fidelidade`, `Fornecedores`, `GestaoAssinaturas`, `Metas` e `OrcamentoCompras`. São candidatos a legado/alternativas, não autorização para apagá-los.

## 3. Banco de dados real

Foram confirmadas **61 tabelas no schema público do banco de desenvolvimento**:

| Grupo | Tabelas existentes |
|---|---|
| Identidade e configurações | `users`, `auth_identities`, `sessions`, `settings`, `profiles` |
| Produtos e estoque | `products`, `stock_movements`, `inventory_counts`, `price_history` |
| Rastreabilidade | `trace_parts`, `trace_lots`, `trace_units`, `trace_events`, `trace_invoices`, `trace_vehicles`, `trace_memberships`, `trace_requests` |
| Comercial | `clients`, `sales`, `sellers`, `commissions`, `quotes`, `coupons`, `promotions`, `showcase_items` |
| Financeiro e metas | `cash_flow`, `bills`, `expenses`, `budgets`, `financial_goals`, `cashflow_projections`, `cost_centers`, `goals`, `business_goals` |
| Compras | `suppliers`, `purchase_orders` |
| Serviços e documentos | `orders`, `service_orders`, `returns`, `contracts`, `documents`, `subscriptions` |
| Operação e logística | `calendar_events`, `tasks`, `checklists`, `internal_notes`, `visits`, `deliveries`, `delivery_orders`, `fleet` |
| Equipe | `employees`, `time_clock`, `shifts`, `trainings`, `reviews` |
| Relacionamento e auditoria | `campaigns`, `whatsapp_templates`, `loyalty`, `client_segments`, `feedback`, `audit_logs` |

### Constatações estruturais

- A separação de dados é majoritariamente feita por `user_id`, correspondente ao proprietário da conta/negócio. Não há uma entidade de empresa e associação geral de vários usuários a empresas com papéis globais.
- A rastreabilidade possui compartilhamento próprio por `trace_memberships`. Esse compartilhamento não autoriza automaticamente acesso ao financeiro ou a todos os outros módulos.
- As 61 tabelas consultadas estavam sem RLS habilitada. Isso não torna toda consulta pública: a autorização depende da aplicação. Porém, uma rota que esqueça o filtro de proprietário fica sem essa segunda camada de proteção.
- Foram confirmados índices únicos de requisição de venda, operação de caixa, códigos/séries/lotes/documentos e vínculos da rastreabilidade. A verificação incluiu índices, não apenas restrições `UNIQUE`.
- As relações da rastreabilidade possuem chaves estrangeiras. Grande parte das tabelas comerciais/financeiras mais antigas não possui FKs ou CHECKs no banco; a aplicação assume a maior parte da integridade.
- `products` possui uma única `image_url`, não uma galeria. Seu cadastro geral não tem todos os campos do plano. Marca, modelo, fabricante, GTIN e localização individual existem na extensão de rastreabilidade, não universalmente em produtos.
- `sales` não tem vínculo com vendedor nem uma estrutura completa de carrinho e divisão de pagamentos. Preserva quantidade e valor da operação; não há custo histórico de aquisição por item vendido.
- `purchase_orders.items`, `inventory_counts.items_json` e `quotes.items` armazenam itens em texto/JSON. Antes de normalizar, é necessário inspecionar e preservar os dados legados.
- `commissions` já existe: implementar persistência de comissões não justifica criar outra tabela equivalente.
- `orders` e `service_orders`, assim como `deliveries` e `delivery_orders`, coexistem. Podem conter fluxos ou históricos distintos; não devem ser fundidos ou excluídos por semelhança de nome.
- Não foi comprovado que o schema publicado é idêntico ao desenvolvimento.

## 4. Autenticação e permissões

**Implementado:** Clerk no frontend e backend, provisionamento de conta local, mapeamento de identidades antigas e uso da conta canônica em `requireAuth`. O cache de consultas é limpo quando muda o usuário Clerk. Fontes: `WEB/App.tsx:167–179`, `API/middlewares/requireAuth.ts`.

**Limites:**

- `requireAuth` comprova login e determina o proprietário; não é um sistema geral de autorização por funcionário/perfil.
- Cargos e PINs de funcionários não constituem, por si, identidades autenticadas com permissões de API.
- Abas ocultas/bloqueadas e PIN da interface não substituem autorização no servidor.
- A rastreabilidade é a exceção mais completa: proprietário, gerente, técnico e consulta, com verificação de associação e de privilégios nas operações.
- O portal público apresenta uma falha específica de isolamento descrita em P01.
- Recuperação de conta integra o provedor de login, mas não foi exercitada nesta auditoria. Não é possível homologar o fluxo apenas pela existência do componente Clerk.

## 5. Comparação com o Plano Intermediário

### Critérios

**A — Implementado e funcionando no recorte indicado:** há persistência/comportamento real demonstrável em código e/ou teste. Não significa homologação integral do módulo.  
**B — Implementado parcialmente:** há uma base real, mas faltam requisitos ou integração.  
**C — Existe visualmente ou funciona incorretamente:** a ação aparenta um efeito que não realiza, perde o estado ou executa regra incompatível.  
**D — Ainda não implementado:** não foi localizada implementação operacional no projeto examinado.

### A. Capacidades reais a preservar

| Capacidade delimitada | Evidência |
|---|---|
| Login e identificação da conta local | Clerk + `requireAuth`; endpoints privados retornaram 401 sem sessão nesta auditoria |
| CRUD básico de produtos, clientes, fornecedores e vendedores | Páginas ligadas a rotas que persistem nas respectivas tabelas; evidência de código, sem novo teste de todos os formulários |
| Registro/cancelamento de venda individual com atomicidade e repetição protegida | `API/lib/financial-operations.ts`; testes anteriores de concorrência, rollback e idempotência |
| Pagamento/desfazimento de contas com vínculo ao lançamento | Mesmo serviço financeiro, `bills.cash_entry_id` e `cash_flow.operation_key`; testes anteriores |
| Rastreabilidade física e instalação automotiva | `API/lib/trace-*.ts`, `WEB/features/traceability`; testes anteriores e verificação de navegador |
| Histórico e exportação CSV de unidades/eventos rastreáveis | `API/lib/trace-queries.ts`; CSV e contexto de instalação verificados anteriormente |
| Cadastro de notas fiscais de entrada como metadados | `trace_invoices` vinculado a `documents` e fornecedores; não equivale a autorização fiscal |
| Comprovante não fiscal e impressão simples de listagem/cardápio | `WEB/pages/NotaFiscal.tsx` e `Products.tsx`; código real de impressão, sem homologação física nesta etapa |

### B. Estado dos módulos exigidos no plano

| Seção do plano / módulo | Estado real e lacuna principal |
|---|---|
| 1. Identidade e responsividade | **B.** Tema escuro/roxo e componentes responsivos existem. Há nomenclatura Coffee Room/Coffee in the Room/Café na Sala e estilos variáveis. Rastreabilidade foi verificada em 390×844; todas as outras telas não foram homologadas em celular/tablet. |
| 2. Entrada cinematográfica | **D para a abertura especificada.** Existe login e onboarding opcional da Aurora, não a sequência de logo/frases/transição e configuração descrita no documento. |
| 3. Dashboard/KPIs | **B.** Usa dados reais de vendas, caixa, estoque, despesas e metas. O “lucro” é receita menos despesas, sem custo das mercadorias; vendedor não está corretamente vinculado. |
| 4. PDV | **B**, com defeitos **C** em desconto e conclusão multiitem. Carrinho, quantidades, cupom e pagamento têm UI real, mas o backend registra uma venda por item, sem atomicidade do carrinho ou pagamento dividido. |
| 5. Produtos | **B.** Cadastro, preço, custo, estoque, mínimo, categoria, SKU e foto única existem. Faltam campos gerais e galeria. O formulário geral grava partes do cadastro em mais de uma requisição. |
| 6. Impressão/etiquetas | **B para impressão simples; D para etiquetas completas.** Não foi localizado fluxo por produto/lote selecionado com dimensões, margens, quantidade, código de barras e prévia configuráveis. |
| 7. GTIN, séries e QR | **B.** Série interna exclusiva, série do fabricante, validação de GTIN e QR existem na rastreabilidade. Busca automática em base comercial e integração com etiquetas não existem. Câmera depende do navegador; não foi testada fisicamente. |
| 8. Estoque, compras e fornecedores | **B**, com defeitos **C** no recebimento de compra e finalização de inventário. Há cadastros e movimentações, mas os eventos de conclusão não integram os saldos exigidos. |
| 9. Rastreabilidade e financeiro | **B.** Rastreabilidade física é real, mas não há venda rastreada pelo PDV nem conciliação automática de compra, custo histórico unitário, perda/garantia e financeiro. PDV genérico de produto rastreável é bloqueado por segurança. |
| 10. Clientes | **B.** CPF, nome, telefone, aniversário e saldos existem. Faltam campos gerais de e-mail, endereço e observações no modelo; consulta de compras ainda depende de vínculos/legado. Portal público é inseguro. |
| 11. Financeiro | **B.** Caixa, despesas, contas, metas e projeções persistem. Existem falhas de sincronização de despesas, regras incompletas de recebimento/parcelas/pagamentos parciais e integrações de compras/OS. |
| 12. Marketing e WhatsApp | **B** para cadastros, promoções, cupons e abertura manual; **C** para “Enviar campanha”, que simula envio. Consentimento e envio automático real não estão completos. |
| 13. IA complementar | **B.** Há chamadas reais ao provedor e diagnóstico com dados do proprietário. O chat não dispõe de ferramentas completas para consultar todos os módulos; o diagnóstico lê `orders`, não o módulo ativo `service_orders`, e não inclui as novas unidades rastreáveis. |
| 14. Vendedores/comissões/propostas | **B** nos cadastros/propostas; **C** nas comissões e identificação de vendedor na venda. O status pago da comissão fica em memória da tela. |
| 15. Relatórios | **B.** Há cálculos e exportações reais, inclusive rastreabilidade. Parte dos resultados herda erros de origem, conceitos financeiros divergentes e ausência de atribuição de vendedor. Não há homologação integral dos filtros e formatos. |
| 16. Configuração, segurança e multiempresa | **B**, com bloqueadores críticos. Isolamento por proprietário existe, mas faltam RBAC geral, equipe autenticada multiempresa e ensaio documentado de recuperação; portal e credenciais precisam de correção prioritária. |
| 17. Sincronização automática | **B.** Há transações robustas em serviços específicos e invalidação local de consultas; não existe garantia uniforme entre todos os módulos, nem atualização simultânea entre sessões demonstrada. |
| 18. Entrega e validação | **B.** Typecheck passa, há duas suites e teste anterior de rastreabilidade. Falta matriz de aceitação completa para o plano, testes dos fluxos legados, restauração, integrações e dispositivos físicos. |

### Módulos adicionais já existentes

| Módulos/telas | Diagnóstico delimitado |
|---|---|
| Tarefas, calendário, notas, checklists | Cadastro/alteração persistidos nas tabelas correspondentes. Não são apenas telas; automações e permissões detalhadas não foram homologadas. |
| Contratos e gestão de documentos | Cadastro real; URL de documento não equivale a upload/gestão completa de arquivo ou assinatura digital. |
| Funcionários, ponto, treinamentos e avaliações | Rotas e persistência reais. Cadastro de cargo não implementa login de funcionário/RBAC geral; folha e certificação de treinamento não estão demonstradas. |
| Caixa/turnos | Tabela e abertura/fechamento existentes. Conciliação uniforme com todos os tipos de operação precisa de teste específico. |
| Agenda de visitas, entregas, mapa e frota | Cadastros e estados reais. Não foi demonstrado rastreamento GPS contínuo ou sincronização dos dois modelos de entrega. |
| Metas, orçamento e centros de custo | Estruturas persistentes existentes; há modelos de metas diferentes. Não unificar antes de esclarecer o significado de cada um. |
| Vitrine, loja e catálogo | Produtos/ofertas e interfaces de pedido existem. Não há evidência suficiente para homologar toda a jornada de compra, pagamento e estoque como ecommerce pronto. |
| Fidelidade, gamificação, aniversariantes e segmentação | Há dados reais e cálculos; cashback do cliente, pontos de fidelidade e pontos do proprietário são conceitos diferentes, não duplicatas automaticamente. Integração completa por venda precisa de validação. |
| Assinaturas da loja | CRUD real de planos/recorrências dos clientes. Não confundir com assinatura de acesso ao Café na Sala. |
| Auditoria, administração e configurações | Telas e endpoints reais, mas proteção por perfil e abrangência dos eventos ainda são parciais. Reset genérico é bloqueado quando há histórico de rastreabilidade. |

### C. Controles que não entregam o efeito aparente

| Controle | O que o código realmente faz | Evidência |
|---|---|---|
| Marketing: enviar campanha | Marca como enviada e conta destinatários sem chamar API de WhatsApp; registra ao menos 1 envio mesmo com lista vazia | `API/routes/campaigns.ts:40–71` |
| Assinar plano: confirmar Pix | Apenas muda estado React; não confirma liquidação, contrato ou autorização SaaS | `WEB/pages/AssinarPlano.tsx:205–219` |
| Comissões: marcar pago | Altera um `Set` local; perde estado ao recarregar e não grava `commissions` | `WEB/pages/Comissoes.tsx:49,107–113,205` |
| PDV: aplicar cupom/desconto e finalizar | O total visual descontado não é o valor que o serviço registra para cada item | `WEB/pages/PDV.tsx:140–142,191–225` |
| Pedido de compra: avançar para recebido | Atualiza status/data, sem recebimento transacional de estoque/contas | `API/routes/purchase_orders.ts:42–51` |
| Inventário: finalizar contagem | Salva contagem/status, sem aplicar e auditar ajustes de estoque | `API/routes/inventory_counts.ts:31–38` |
| Devolução: resolver/concluir | Atualiza o registro, sem efetivar estoque e estorno financeiro correspondentes | `API/routes/returns.ts:33–41` |
| OS: entregar pela interface | UI usa `delivered`; condição financeira do servidor usa `entregue`/`concluído` | `WEB/pages/OrdensServico.tsx:34–48`; `API/routes/service_orders.ts:74–87` |
| Bloquear aba/PIN como permissão | Restringe navegação, não a mesma operação chamada diretamente na API | `WEB/pages/DashboardLayout.tsx:323–336`; `API/routes/admin.ts` |

Não foi classificado como “botão falso” um controle apenas por não possuir `onClick`: submits, links, componentes e gatilhos de diálogo podem funcionar de outra forma. Por exemplo, o sino usa o componente `AlertsBell`, não um ícone necessariamente inerte.

### D. Ausências relevantes

- Abertura cinematográfica completa, com as mensagens oficiais, pular e movimento reduzido.
- Galeria persistente de várias fotos por produto e escolha de principal.
- Etiquetas configuráveis, impressão múltipla e código de barras integrado à identificação.
- Consulta real de informações de GTIN/EAN em fonte externa configurada.
- Checkout completo com operação única, desconto autorizado no servidor e vários pagamentos.
- Fluxo comercial de venda de unidades rastreadas associado ao financeiro.
- Empresa/equipe/permissões uniformes em todos os módulos.
- Cobrança e renovação SaaS verificadas por provedor, com controle real de assinatura.
- Automação real de WhatsApp, consentimento e confirmação de envio.
- Consulta oficial/autorizada de recall e validação oficial automática de certificação; a tela atual informa corretamente indisponibilidade e dados declarados.
- Rotina de backup/restauração comprovada por ensaio no escopo auditado. Não foi avaliada eventual capacidade da infraestrutura fora do repositório.

## 6. Principais problemas técnicos, por prioridade

### P01 — Crítico: portal sem autenticação e sem escopo de empresa

`API/routes/portal.ts:7–33` consulta apenas o código numérico e devolve dados pessoais e saldos. `API/routes/clients.ts:61–65` gera código de quatro dígitos sem unicidade verificada. Um código pode ser enumerado ou colidir entre contas; a primeira correspondência não é uma autorização válida.

**Ação futura:** acesso autenticado ou token seguro e limitado, escopo de empresa, resposta mínima e limitação de tentativas. Não foi feita enumeração de clientes nesta auditoria.

### P02 — Alto: exposição desnecessária de credenciais e TLS inseguro

`API/routes/settings.ts:30–45` inclui segredos de pagamento na resposta enviada ao navegador autenticado. O modelo armazena esses campos sem criptografia de aplicação identificada; isso não permite concluir como o provedor protege o disco. `API/routes/efi_pix.ts:11–17` desabilita validação TLS.

**Ação futura:** respostas mascaradas, segredos somente no servidor, proteção por perfil e transporte validado. Avaliar com o responsável se as credenciais precisam ser substituídas. Nenhum valor foi copiado para este relatório.

### P03 — Alto: carrinho sem atomicidade e desconto não conciliado

`WEB/pages/PDV.tsx:191–225` conclui os itens por requisições separadas. Uma falha no segundo item não desfaz o primeiro. A proteção transacional por venda individual não transforma essas requisições em checkout atômico. O desconto visual/cupom não é refletido de forma equivalente no registro financeiro por item.

**Ação futura:** um comando de checkout com chave de repetição, regra de desconto e pagamento calculadas no servidor, e gravação única de todos os efeitos.

### P04 — Alto: despesas se separam do caixa

`API/routes/expenses.ts:32–55` cria despesa e lançamento de caixa separadamente. PATCH e DELETE, nas linhas 58–73, alteram/excluem a despesa sem alterar/reverter o caixa de origem.

**Ação futura:** vínculo estável entre despesa e lançamento, transação e estorno explícito; não reconciliar por texto da descrição.

### P05 — Alto: compras, inventário e devoluções são cadastros sem efetivação integrada

Os três controles da categoria C não realizam o evento de negócio completo. Recarregar o dashboard não resolve ausência de gravação no banco.

**Ação futura:** operações explícitas de receber, finalizar e devolver, com vínculo aos produtos/unidades, validação, movimento, documento financeiro aplicável e idempotência.

### P06 — Alto: estados e contabilização de ordens de serviço divergentes

O estado usado na UI não corresponde aos estados reconhecidos para gerar receita no servidor. Além disso, a atualização da OS ocorre antes da gravação financeira e fora da mesma transação. Alternar estados reconhecidos pelo backend pode repetir receita.

**Ação futura:** vocabulário único de estados e evento financeiro idempotente. Preservar o vínculo cliente–OS já corrigido e os contextos de instalação.

### P07 — Alto: autorização por perfil não é uniforme

Login não substitui autorização da ação. Os bloqueios visuais não protegem diretamente os endpoints. Os papéis da rastreabilidade não devem ser ampliados silenciosamente para conceder acesso a outros dados.

**Ação futura:** matriz servidor/perfil/ação, associação explícita do funcionário autenticado e testes por empresa.

### P08 — Alto: saída HTML de impressão sem escape consistente

`WEB/pages/Products.tsx:205–230` interpola nome de produto em `document.write`. Comprovantes também usam construção de HTML em `PDV.tsx` e `NotaFiscal.tsx`. Há superfície para interpretação de conteúdo cadastrado como HTML; não foi executado payload de exploração.

**Ação futura:** escape obrigatório de valores ou renderização segura, incluindo testes com caracteres especiais e entradas maliciosas.

### P09 — Alto: recebimento, dívida e concorrência de pagamentos

`API/lib/financial-operations.ts:78–103` aumenta saldo devido do cliente e lança entrada integral no caixa, sem atualizar o total pago conforme a liquidação. `API/routes/clients.ts:91–111` faz leitura/alteração/gravação de pagamento fora de transação e lock. Pagamentos concorrentes podem perder atualização de saldo.

**Ação futura:** definir formalmente venda a prazo versus recebimento efetivo, controlar parcelas/pagamentos e tornar o comando de recebimento atômico e repetível sem duplicação.

### P10 — Médio/alto: indicadores, comissões e histórico de custo

`WEB/pages/Dashboard.tsx:108–128` depende de vendedor ausente e calcula lucro sem custo dos produtos. Comissões não têm atribuição real de vendas. Usar custo atual do produto para resultado de vendas antigas também não seria uma solução correta.

**Ação futura:** vendedor e regras de comissão persistentes, custo/valor praticados preservados por operação e definições financeiras consistentes.

### P11 — Médio: cache, modelos paralelos e auditoria incompleta

Há consultas com chaves como `clients` e também `/api/clients`; alterações locais não invalidam necessariamente todas as dependências. Dashboard tem atualização periódica e rastreabilidade consulta a cada 30 segundos, mas isso não oferece sincronização uniforme entre sessões.

O diagnóstico de IA usa `orders`, enquanto o módulo ativo usa `service_orders`. Páginas legadas e modelos distintos precisam de mapa de uso antes de qualquer fusão.

A existência de `audit_logs` não prova que todas as alterações de todos os módulos tenham antes/depois, usuário efetivo e rollback de auditoria. Financeiro central e rastreabilidade possuem proteção mais forte que vários CRUDs.

### P12 — Médio: validação, contratos e crescimento

Muitas rotas recebem `req.body` e `parseFloat` com validação limitada; o contrato gerado cobre só parte da API. Há listagens sem paginação e cálculos completos no navegador. O roteador importa páginas de forma antecipada. São limitações de manutenção, volume de dados e desempenho móvel, não prova de falha de carga já medida.

## 7. Integrações externas: código não equivale a homologação

| Integração | O que existe | Limite comprovado nesta auditoria |
|---|---|---|
| Clerk | Login no frontend/backend e continuidade de conta local | Configuração gerenciada confirmada; recuperação e provedores não testados agora |
| OpenAI via integração de IA | Streaming e diagnóstico de dados do proprietário | Não foi feita nova chamada paga; contexto não cobre todo o plano nem rastreabilidade |
| App Storage | Código de upload/consulta e foto principal do produto | Não comprova galeria; upload não foi retestado agora |
| Efí Pix | Adaptador de autenticação/cobrança/consulta, dependente de configuração | Sem cobrança de homologação nesta etapa; TLS precisa de correção |
| Mercado Pago | Adaptador de operações/consulta de cartão | Sem teste financeiro real; não comprova conciliação end-to-end com checkout |
| AwesomeAPI | Consulta real de cotações com estado de indisponibilidade | Disponibilidade externa não garantida; não foi usada para certificar cálculos financeiros |
| WhatsApp | Links de conversa e modelos | Não há envio automático real no botão de campanha analisado |
| Assinatura SaaS | QR Pix estático e confirmação local | Não há liquidação e renovação automáticas comprovadas |
| SEFAZ / base GTIN / recall | Não localizada integração operacional correspondente | Cadastro de documento, checksum GTIN e dados declarados não são consulta oficial |

O fato de não haver conectores adicionais declarados na lista do ambiente não significa ausência de integrações HTTP no código.

## 8. Dependências entre módulos

| Evento | Dependências e invariantes necessárias |
|---|---|
| Editar produto | Cadastro → pesquisa/PDV/vitrine/relatórios/etiquetas; não alterar vendas históricas |
| Receber compra | Fornecedor + pedido + documento → produto/unidade + movimento → conta/despesa aplicável + auditoria |
| Concluir venda | Carrinho + preço/desconto + cliente + vendedor → estoque + venda + recebimentos/recebíveis + comissão + auditoria |
| Cancelar/devolver | Operação original + autorização → movimento inverso e estorno/ajuste aplicável, uma única vez |
| Finalizar inventário | Contagem + saldo de referência → diferença justificada + movimentos + unidades rastreadas + auditoria |
| Instalar peça | Unidade/lote desbloqueados + OS + veículo/cliente + técnico → baixa + evento histórico; financeiro depende da natureza da OS |
| Editar/pagar despesa | Despesa + estado de pagamento + lançamento vinculado → caixa e relatórios consistentes |
| Gerar indicador/IA | Consumir fontes corretas e mesma definição de realizado/previsto; não corrigir dados de origem apenas no gráfico |
| Compartilhar equipe | Identidade autenticada + empresa/vínculo + perfil → autorização de API e escopo de consulta |
| Cobrar assinatura SaaS | Contrato da empresa + provedor + confirmação verificável → direito de uso e renovação; não confundir com assinatura de cliente da loja |

## 9. Alterações de banco necessárias — proposta, não execução

1. **Integridade primeiro:** mapear referências órfãs e criar índices, unicidades e FKs adequados por proprietário. Não adicionar restrição antes de analisar o legado e definir a correção dos conflitos.
2. **Empresa e equipe:** reaproveitar `users`, `auth_identities`, `employees`, `settings` e o conceito de compartilhamento existente. Criar/evoluir associação empresa–usuário apenas onde faltar. Preservar IDs locais e não converter permissões específicas de rastreabilidade em acesso global sem autorização.
3. **Venda completa:** preservar `sales` e sua história; definir agrupamento transacional do carrinho, vendedor, descontos autorizados e pagamentos alocados. Decidir o modelo de cabeçalho/linhas antes de criar tabelas de itens. Não manter dois livros de venda concorrentes.
4. **Financeiro:** estender vínculos estáveis de origem já usados por `bills`/`cash_flow` para despesas, compras, devoluções e OS; acrescentar eventos/chaves de repetição. Modelar parcelas e pagamentos parciais sem tratar previsão como caixa realizado.
5. **Estoque/compras:** aproveitar `products`, `stock_movements`, `purchase_orders`, `inventory_counts` e tabelas `trace_*`. Evoluir referências de produto, origem, destino, responsável e efetivação. Normalizar itens de compra/contagem somente com estratégia de migração dos JSONs.
6. **Rastreabilidade financeira:** acrescentar vínculos a venda, compra e eventos financeiros e preservar custo histórico de aquisição por unidade/entrada quando exigido. Não alterar retroativamente os eventos físicos já gravados.
7. **Produtos completos:** completar atributos gerais sem manter a mesma informação com valores divergentes em `products` e `trace_parts`. Manter a extensão rastreável e seus vínculos. Planejar campo/unidade de medida, fornecedor e localização de produto não rastreado.
8. **Galeria:** preservar `products.image_url` como foto principal legada; adicionar coleção relacionada de imagens com ordem e principal apenas se não houver estrutura equivalente. Reutilizar o armazenamento persistente existente.
9. **Comissões:** utilizar a tabela `commissions`, relacionar a venda ao vendedor e registrar regras/estado de pagamento. Não criar um segundo cadastro de comissões.
10. **Credenciais, portal e assinatura:** retirar segredos das respostas; planejar armazenamento protegido e tokens de acesso do portal. Tratar a assinatura da empresa como contrato de uso distinto das assinaturas dos clientes.

As mudanças só devem ser aplicadas após aprovação da etapa correspondente, inventário do legado, cópia recuperável e ensaio em ambiente controlado.

## 10. Plano técnico em etapas pequenas e verificáveis

| Etapa | Entrega delimitada | Testes e critério de aceite | Dependência |
|---|---|---|---|
| 1. Fechar exposição de dados | Portal com autorização/escopo; settings sem segredos na resposta; TLS validado; saída de impressão segura | Tentar acesso sem sessão/token e de outra empresa; payloads especiais; confirmar que credenciais não chegam ao navegador; não fazer cobranças reais | Diagnóstico aprovado |
| 2. Formalizar papéis e empresa | Matriz de ações e vínculo autenticado; preservar contas existentes | Proprietário/gerente/operador/consulta; leitura e escrita cruzadas; acesso direto à API; revogação de acesso | Etapa 1 |
| 3. Corrigir recebimentos e despesas | Comando de pagamento atômico; estados realizado/previsto; despesa–caixa e estornos vinculados | Duas requisições concorrentes; repetição; falha entre gravações; alteração/exclusão; comparação dos saldos | Etapa 2 |
| 4. Completar checkout | Um comando para todo o carrinho, desconto autorizado e valores persistidos iguais ao recebido; vendedor | Carrinho com dois itens e falha no segundo; última unidade concorrente; cupom; repetição após reload; pagamento dividido/pendente | Etapa 3 |
| 5. Efetivar compras e inventário | Recebimento e ajuste com movimentos e histórico; vínculo a produto/documento | Receber duas vezes; recebimento parcial; fornecedor de outra empresa; contagem concorrente; peça bloqueada; saldo inicial existente | Etapas 2–4 |
| 6. Concluir devoluções e OS | Estados únicos e estornos/receitas sem duplicidade, sem perder instalações | Entregar/reabrir/entregar; cancelar; devolver parcialmente; falha financeira; garantia/substituição; histórico preservado | Etapas 3–5 |
| 7. Completar produto e galeria | Campos do plano e várias fotos persistentes; compatibilidade com produtos rastreados | Criar/editar/recarregar; substituir foto; negar exclusão não autorizada; editar preço sem mudar vendas antigas | Etapa 5 |
| 8. Integrar rastreabilidade ao comercial | Venda de unidades identificadas e documentos financeiros/custos relacionados | Bloqueio, vencimento, série duplicada, seleção de unidades, venda/cancelamento/devolução, exportação por período | Etapas 4–7 |
| 9. Etiquetas e identificação externa | Prévia A4/etiqueta, tamanho/campos/quantidade e fonte GTIN real opcional | Leitura de QR/código impresso; permissões; margem/tamanho real; câmera física; fonte indisponível sem inventar resposta | Etapas 7–8 |
| 10. Unificar consultas e indicadores | Mesmas fontes e definições para dashboard, relatórios e IA; comissões persistentes | Conferir somas com o banco; filtros/meia-noite/fuso; custo histórico; vendedor; cache em duas sessões | Etapas 3–8 |
| 11. Homologar integrações comerciais | Pix/cartão, WhatsApp autorizado e assinatura SaaS verificável, cada integração separadamente | Sandbox primeiro; callback duplicado/fora de ordem; falha após pagamento; cancelamento/reembolso; consentimento; nunca confirmar manualmente como liquidação automática | Segurança + checkout estável |
| 12. Entrada e aceite final | Abertura oficial substituindo onboarding inicial, responsividade e recuperação documentada | Pular abertura; movimento reduzido; IA fora do ar; login sem loop; matriz por tela/dispositivo; restauração; carga representativa e regressão | Núcleo estabilizado |

Cada etapa deve ter um objetivo, uma alteração de schema justificada quando necessária e uma demonstração repetível de aceitação. “Typecheck passou” não substitui o teste de negócio.

## 11. Riscos de modificar o projeto atual

- **Perda de propriedade de dados:** trocar IDs canônicos durante mudanças de autenticação pode separar o usuário de seus registros.
- **Legado financeiro ambíguo:** registros antigos sem vínculo estável não podem ser conciliados por nome, descrição ou coincidência de valor. Exigir reconciliação explícita.
- **Venda já registrada:** a correção do checkout/desconto não autoriza reescrever valores históricos.
- **Dupla contagem:** ativar integração de compras/estoque/caixa sobre cadastros antigos pode repetir recebimentos já registrados manualmente.
- **Estoque rastreado:** qualquer novo caminho de estoque precisa respeitar unidades/lotes e o bloqueio do produto rastreável; remover as proteções para “fazer o botão funcionar” seria regressão.
- **Dados e páginas paralelas:** tabelas ou arquivos de nomes semelhantes podem ter usuários/históricos diferentes. Catalogar consumidores antes de consolidar.
- **Integrações bancárias:** qualquer homologação pode envolver dinheiro e efeitos externos. Separar sandbox/produção e exigir autorização para operações reais.
- **Alterações de schema:** adicionar FKs, NOT NULL ou unicidades pode falhar com dados existentes. Fazer backfill verificável, sem substituição do banco.
- **Segurança da equipe:** ampliar um compartilhamento restrito para todos os módulos pode expor finanças e dados de clientes.
- **Ambiente publicado:** esta auditoria confirma desenvolvimento e código, não certifica infraestrutura, schema, usuários ou disponibilidade de produção.
- **Backup:** existência de um mecanismo de cópia não demonstra restauração. Definir objetivo de recuperação e provar o procedimento antes das mudanças de maior risco.

## 12. Conclusão

O Café na Sala não é somente uma demonstração: há banco real, muitas rotas de persistência e dois núcleos com proteção transacional mais madura. Entretanto, o Plano Intermediário ainda está parcialmente atendido. Há também simulação confirmada de envio de campanha e confirmação apenas local de assinatura, que não devem ser apresentadas como automações reais.

Recomenda-se preservar a arquitetura e os dados, corrigir primeiro exposição de informações e consistência financeira, e depois completar os fluxos em etapas pequenas. Não se recomenda declarar o plano integralmente concluído ou a cobrança SaaS automatizada pronta neste estado.

**Nenhuma das correções ou funcionalidades propostas neste relatório foi implementada nesta etapa.**
