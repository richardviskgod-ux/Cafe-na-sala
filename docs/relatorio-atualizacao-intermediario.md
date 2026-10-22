# Café na Sala — primeira entrega e diagnóstico do Plano Intermediário

Data: 22/10/2026. Referência: documento “PROJETO DE ATUALIZAÇÃO — CAFÉ NA SALA”, enviado pelo usuário.

## Escopo e proteção do Avançado

Esta é uma entrega parcial e verificável, **não a conclusão do Plano Intermediário**.

- Não foram alterados planos, contratos, preços, identidades, permissões ou configurações dos clientes.
- Não foi executada publicação.
- Não houve migração, substituição do banco, criação de tabelas de negócio ou atualização de registros financeiros existentes.
- A auditoria de dados descrita abaixo é do banco **de desenvolvimento**, não de produção.
- Os testes financeiros usam esquema PostgreSQL temporário isolado, sem copiar registros dos clientes.
- O usuário informou que o cliente atual está no Avançado. Isso foi preservado como requisito, mas a assinatura em produção e sua correspondência com o “Plano Pro” legado **não foram verificadas**.

## Arquitetura encontrada

- Monorepositório pnpm/TypeScript.
- Frontend: React/Vite, React Query, Tailwind, componentes existentes e roteamento Wouter.
- Backend: Express 5, autenticação Clerk e identificação local preservada pelo middleware `requireAuth`.
- Persistência: PostgreSQL/Drizzle. Estruturas existentes incluem `products`, `product_images`, `bills`, `cash_flow`, `sales`, `clients`, `suppliers`, `subscriptions`, compras, inventário, marketing e metas.
- Fotos: App Storage e metadados existentes; nenhuma cópia de fotos em novas tabelas.
- APIs usam identificação do proprietário. Isso não equivale a autorização por plano: não foi encontrada aplicação geral das três faixas comerciais solicitadas.

## A — implementações desta entrega e seus limites de validação

### Produtos

- Nome completo, com quebra de linha, sem `truncate`.
- Alerta de estoque em posição que não sobrepõe o nome.
- Compartilhar ao lado de Editar, sem retirar impressão, edição ou venda rápida.
- Consulta atualizada do produto ao preparar o compartilhamento.
- DTO explícito com **somente nome, preço, modelo e foto**. Nunca envia o registro completo à API nativa de compartilhamento.
- Texto em reais com duas casas decimais, sem série, custo, estoque, margem, fornecedor, cliente ou link interno.
- Compartilhamento nativo quando disponível; tentativa de anexar foto somente se o dispositivo declarar suporte.
- Alternativas: copiar texto, abrir WhatsApp, preparar e-mail e baixar foto separadamente.
- A imagem compartilhada é recodificada: não carrega o nome original do arquivo nem metadados embutidos. Não são compartilhados URLs privados no texto.
- Sem foto ou modelo, os campos são omitidos, não preenchidos com informações inventadas.

**Limitação real:** a tabela geral de produtos não possui campo de modelo. Não foi criada migração nesta entrega. O compartilhamento aceita modelo quando fornecido pela estrutura futura, mas não inventa o modelo a partir do nome ou SKU.

### Contas a pagar e receber

- Vencimento calculado por dia de calendário em `America/Sao_Paulo`, em vez de comparar também o horário.
- Conta paga não é classificada como vencida.
- Novo cadastro conserva o dia escolhido independentemente do fuso do navegador.
- Somatórios em centavos inteiros, evitando a soma direta de frações monetárias.
- Separação de valores a pagar, a receber, vencidos a pagar, a pagar dentro do prazo e pagamentos registrados.
- O total vencido a pagar não mistura recebíveis vencidos.
- Filtro por período de vencimento e por situação, com aviso de período inválido.
- Totais identificados como resumo do período; os filtros de situação afetam a lista.
- Data do pagamento visível e confirmação explícita para pagamento manual ou estorno.
- Exclusão de conta paga indisponível na interface; proteção equivalente já existia no backend.
- Falha no carregamento não é apresentada como saldo zero. Atualização periódica enquanto a tela está aberta.

## B — existente, mas incompleto ou sem homologação integral

| Área | Evidência e limite |
| --- | --- |
| Compartilhamento por arquivo, download e clipboard | Implementados no código, mas ainda não homologados: não houve foto no ensaio de interface e a verificação do clipboard expirou. Não se afirma sucesso em aplicativos reais de destino. |
| Produtos, clientes e vendas | APIs e estruturas existentes. O núcleo financeiro foi testado; nem todos os fluxos de cada módulo foram homologados nesta entrega. |
| Estoque e venda rápida | Núcleo transacional existente com teste de concorrência, estorno e falha atômica. Compras, inventário e devoluções ainda precisam de testes cruzados antes de afirmar consistência completa. |
| Fornecedores, compras e inventário | Cadastros e rotas presentes; presença de CRUD não comprova recebimento de compras ou ajuste de estoque correto. |
| Histórico de preços, devoluções, vendedores, propostas e comissões | Há estruturas e módulos existentes; não foram declarados concluídos apenas pela presença de telas ou arquivos. |
| Fluxo de caixa e contas | Pagamento e estorno utilizam vínculo com movimento financeiro e transação. Persistência, repetição, concorrência e falha foram testadas no núcleo isolado. |
| Contas — edição | A implementação auditada não tem rota nem formulário de edição de conta. Ainda precisa de regras de concorrência e bloqueio de alteração indevida de contas pagas. |
| Contas — pagamentos parciais | Não há estrutura de parcelas de pagamento/saldo residual no módulo auditado. Não foram simulados pagamentos parciais. |
| Contas — forma de pagamento | O núcleo atual registra pagamento de conta como “Dinheiro”; ainda não há escolha persistida na tela auditada. |
| Contas — emissão | `created_at` existe no banco, mas a emissão/cadastro não é exposta de forma completa na resposta e na interface auditadas. |
| Duplicidades | Repetir pagamento da mesma conta é idempotente. Duplicar o cadastro da própria conta ainda é possível; são problemas diferentes. |
| Despesas e relatórios | Movimentação de caixa foi testada no núcleo; equivalência integral com todos os relatórios e o módulo separado de despesas permanece pendente. |
| Permissões por perfil | Autenticação e isolamento por proprietário não substituem uma política completa de perfis e planos para todas as APIs. |

## C — visual, simulado ou insuficiente

- **Campanhas:** `artifacts/api-server/src/routes/campaigns.ts`, operação `/campaigns/:id/send`, calcula uma contagem e marca campanha como enviada sem chamar serviço WhatsApp. Isso é simulação, **não envio real**. Não foi marcado como funcional nem alterado nesta entrega; exige correção controlada e revisão dos registros históricos.
- Templates WhatsApp abrem `wa.me`: envio manual, não robô de atendimento.
- **Contratação:** a auditoria encontrou “Plano Pro” por R$ 110 em `AssinarPlano.tsx`. Após autorização expressa do usuário, o preço comercial dessa tela foi atualizado para R$ 200,00, inclusive no valor embutido no QR Pix. O nome legado e as assinaturas ativas não foram modificados. A geração de um QR não comprova pagamento bancário nem provisionamento de acesso.
- **Assinaturas:** o CRUD atual registra planos recorrentes dos clientes da empresa. Não deve ser convertido automaticamente em assinatura SaaS do proprietário.

## D — pendente para o Plano Intermediário comercializável

1. Esclarecer a correspondência entre o “Plano Pro” legado e o Avançado informado pelo usuário.
2. Estabelecer o catálogo comercial de Básico/Intermediário/Avançado. A tela atual já usa a constante única de R$ 200,00 após autorização; isso não identifica nem migra contratos legados.
3. Separar contrato comercial, confirmação de pagamento e autorização de recursos. Não reprecificar contratos ativos.
4. Implementar autorização por recurso nas APIs e rotas, mantendo o acesso dos clientes atuais.
5. Configurar integração autorizada de WhatsApp, recebimento e envio reais, validação de webhook, proteção de credenciais, ativação/desativação e transferência ao humano.
6. Restringir a IA WhatsApp aos planos Intermediário/Avançado e usar somente informações comerciais autorizadas.
7. Homologar individualmente os módulos de estoque, compras, inventário, devoluções, comissões, descontos, cupons, metas e relatórios.
8. Acrescentar modelo ao cadastro geral, edição segura de contas, método de pagamento e pagamentos parciais quando aprovados, reaproveitando as estruturas atuais.

## Auditoria de dados — somente leitura

Resultado no desenvolvimento antes dos testes de interface:

- Contas: 5.
- Marcadas como pagas: 2.
- Pagas sem vínculo com movimento de caixa: 2.
- Valores não positivos ou tipos inválidos: 0.
- Vínculos de caixa órfãos ou de outro proprietário: 0.
- Vínculos de caixa duplicados entre contas: 0.

Os dois pagamentos antigos não foram vinculados por suposição. O núcleo existente bloqueia estorno inseguro de histórico sem vínculo confiável. É necessária conciliação com evidência, não alteração automática baseada em descrição ou valor.

## Testes executados

- TypeScript do frontend: aprovado.
- TypeScript do backend: aprovado.
- 17 cenários financeiros existentes em PostgreSQL isolado: aprovados.
- 5 novos testes de compartilhamento, somatórios e datas: aprovados.
- O executor reportou 23 testes contando o teste-pai do conjunto financeiro.
- Cobertura inclui pagamento concorrente idempotente, reversão, rollback em falha, isolamento de proprietário, centavos, conta de hoje e troca de dia em São Paulo.
- Os testes de DTO conferem lista exata de campos e ausência de valores privados no texto.
- Interface autenticada com o mecanismo suportado de teste do Clerk, sem desabilitar autenticação: desktop e 390×844.
- O nome completo e os valores salvos na edição foram conferidos. O teste inicial encontrou sobreposição do ícone e falha de clique no fechamento da edição; ambos foram corrigidos.
- Rechecagem pontual final: ícone pequeno ao lado do título sem sobreposição e fechamento por clique real do mouse aprovados em 390×844. Não houve ensaio separado de evento de toque.
- Texto autorizado e parâmetros dos links WhatsApp/e-mail foram conferidos: sem custo, estoque, série ou links internos. Nenhuma mensagem foi enviada.
- O diálogo de compartilhamento ficou acima da navegação e da Aurora no celular.
- Clipboard: tentativa expirou por limitação do ensaio; conteúdo copiado não foi confirmado.
- Foto: upload, download e compartilhamento nativo com arquivo não foram executados nesse ensaio. A ausência de foto foi validada; não se afirma homologação do caminho com foto.
- Contas na interface: conta de teste sem lançamentos; filtros, estado vazio, resumos zerados correspondentes e aviso de intervalo inválido conferidos. Pagamento, estorno e apresentação de uma conta paga na interface **não** foram executados; o núcleo financeiro foi validado nos testes isolados.
- Somente produtos temporários do próprio usuário de teste foram criados e removidos pelo teste de interface, sem alterar registros existentes.
- Não houve envio real por WhatsApp/e-mail, confirmação bancária, teste de cobrança externa ou verificação de contratos de produção.

Observação de ambiente: o provedor de cotações retornou HTTP 429 nos logs. Não é evidência de falha dos cálculos de contas e não foi alterado nesta entrega.

## Arquivos de aplicação modificados ou criados

- `artifacts/coffee-in-the-room/src/pages/Products.tsx`
- `artifacts/coffee-in-the-room/src/pages/AssinarPlano.tsx` (atualização comercial posterior autorizada para R$ 200,00)
- `artifacts/coffee-in-the-room/src/features/products/ShareProductDialog.tsx`
- `artifacts/coffee-in-the-room/src/features/products/product-sharing.ts`
- `artifacts/coffee-in-the-room/src/features/products/product-sharing.test.ts`
- `artifacts/coffee-in-the-room/src/pages/Contas.tsx`
- `artifacts/coffee-in-the-room/src/components/ui/dialog.tsx`
- `artifacts/coffee-in-the-room/src/features/bills/summary.ts`
- `artifacts/api-server/src/routes/bills.ts`
- `artifacts/api-server/src/lib/bill-dates.ts`
- `artifacts/api-server/src/lib/bill-dates.test.ts`

## Próximas etapas pequenas e verificáveis

1. **Definição dos planos:** confirmar nomes/contratos legados sem modificar valores. Critério: correspondência validada e acesso atual preservado.
2. **Preço comercial:** configuração única do Intermediário em R$ 200. Critério: cartão, contratação e resumo concordam; contratos ativos não mudam.
3. **Autorização:** testes de cada recurso por plano e proprietário, inclusive API direta; estratégia de preservação do Avançado antes de qualquer migração.
4. **Financeiro:** edição de conta não paga, escolha de método, auditoria e eventual pagamento parcial com testes de concorrência, caixa e relatórios.
5. **Estoque:** compra/recebimento, inventário, venda, devolução e substituição com testes de saldo exato e repetição.
6. **WhatsApp:** serviço autorizado e credenciais pelo mecanismo seguro, webhook validado, entrada/saída testadas com destinatário autorizado, passagem ao humano e restrição de planos.
7. **Homologação final:** relatório de cada requisito, migrações reversíveis quando necessárias e publicação somente após aprovação.

## Riscos a controlar

- Associar o “Plano Pro” ao plano errado e retirar recursos do Avançado.
- Cobrar R$ 200 sem um contrato/provisionamento coerentes.
- Duplicar saídas ao tentar corrigir pagamentos antigos.
- Tratar campanha simulada como mensagem entregue.
- Criar tabelas paralelas para estoque, contas ou assinaturas já existentes.
- Alterar estruturas sem recuperação e sem migração reversível.
- Confundir validação do desenvolvimento com homologação de produção.
