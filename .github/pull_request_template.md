### O que foi feito e por quê

Descreva de forma objetiva o problema resolvido ou a funcionalidade implementada e o motivo técnico da abordagem escolhida.

### Escopo alterado

- [ ] Backend (API / Domínio / Prisma)
- [ ] Frontend (UI / Serviços / Cache)
- [ ] Documentação / Configuração

### Como foi validado

Descreva os comandos executados (testes, tipagem, lint, build) e os fluxos verificados em desktop/mobile.

### Checklist

- [ ] Título e descrição do PR escritos em português brasileiro
- [ ] Mensagens de commit em inglês seguindo Conventional Commits
- [ ] Erros, logs, comentários e textos de interface em português brasileiro
- [ ] Nenhum segredo, token ou arquivo `.env` incluído no diff
- [ ] Se houve alteração de banco: migration inclui `BEGIN; ... COMMIT;`, registro idempotente em `_prisma_migrations` e `down.sql`
- [ ] Se houve alteração de rota/contrato HTTP: OpenAPI 3.1 e `swagger.routes.test.ts` atualizados
- [ ] Branch de origem configurada para remoção após merge
