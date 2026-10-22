---
name: Official product scope
description: User-stated business scope and delivery principles from the Plano Intermediário.
---

Café na Sala, desenvolvido pela Yuki Tecnologia, é um sistema de gestão comercial para pequenos e médios negócios. Seu objetivo inclui comercialização por assinatura mensal; não é um produto restrito a cafeterias. Isso não afirma que cobrança SaaS já esteja operacional.

**Why:** O usuário forneceu o documento oficial do Plano Intermediário e pediu que a evolução do sistema existente seja comparada a ele.

**How to apply:** Preservar funcionalidades e dados existentes; não reconstruir o sistema, substituir o banco ou duplicar estruturas adequadas sem justificativa. Planejar evolução em etapas pequenas, com integração entre módulos e critérios verificáveis. Não tratar cadastros, estados visuais ou integrações simuladas como execução real, nem declarar conclusão sem evidência no código ou em testes.

Na galeria de produtos, não impor limite fixo à quantidade de fotos por cadastro.

**Why:** O usuário pediu uma opção “ilimitada de anexar várias fotos em cada produto”.

**How to apply:** Preservar esse requisito em mudanças futuras de interface e API. Explicar separadamente limites reais de tamanho de arquivo e capacidade de armazenamento, sem confundi-los com uma cota de quantidade de fotos.

O usuário declarou que o cliente atual utiliza o Plano Avançado. Preservar sua assinatura, preço, permissões, funcionalidades, dados e configurações; não fazer downgrade nem migrá-lo para o Intermediário.

**Why:** Regra fundamental do documento de atualização fornecido em 2026-10-22.

**How to apply:** Desenvolver e validar separadamente, sem publicar ou reclassificar contratos automaticamente. Não presumir que um plano legado com outro nome corresponde ao Intermediário ou ao Avançado; esclarecer a correspondência antes de aplicar novas regras de assinatura.

O preço comercial solicitado para o Intermediário é R$ 200,00, sem alterar Básico, Avançado, contratos ativos ou cobranças históricas. A IA complementar pelo WhatsApp é para Intermediário e Avançado, não para Básico.

**Why:** Definição comercial e de acesso do documento de atualização.

**How to apply:** Centralizar o preço somente quando a identificação dos planos estiver estabelecida. Exigir integração autorizada e teste real para declarar atendimento automático pelo WhatsApp operacional.

Compartilhamento de produtos deve conter exclusivamente nome, preço de venda, modelo e foto; nunca custo, estoque, margem, série interna, fornecedores, clientes ou histórico.

**Why:** Lista explícita de campos autorizados no documento de atualização.

**How to apply:** Manter um DTO dedicado por lista permitida, sem espalhar o objeto do cadastro. Não incluir links privados no texto compartilhado; foto deve ser arquivo separado quando o destino permitir.
