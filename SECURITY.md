# Política de Segurança — Minha Carteira

A segurança dos dados financeiros e das credenciais dos usuários é prioridade no **Minha Carteira**. Este documento explica como reportar vulnerabilidades de forma responsável e detalha o modelo de segurança real implementado na plataforma.

---

## Versões suportadas

| Branch / Versão | Suporte a correções de segurança |
| :--- | :--- |
| `main` (produção — `https://minhacart.vercel.app/`) | Sim (suportada ativamente) |
| Branches antigas ou forks de terceiros | Não |

---

## Como reportar uma vulnerabilidade

**Por favor, não abra issues públicas nem Pull Requests públicos para falhas de segurança.**

Envie um relato privado para:
- **E-mail:** `empresarial.mateus25@gmail.com`
- **Assunto sugerido:** `[SECURITY] Breve resumo da vulnerabilidade`

Inclua no relato, sempre que possível:
1. Descrição clara do problema e qual rota, componente ou fluxo é afetado;
2. Passo a passo mínimo para reproduzir (ou prova de conceito);
3. Impacto estimado (ex.: quebra de isolamento entre usuários, bypass de CSRF/autenticação, XSS, vazamento de dados);
4. Sugestão de mitigação, caso já tenha identificado uma.

### O que esperar após o envio
- Confirmação de recebimento em até **72 horas**;
- Investigação e comunicação transparente sobre a correção;
- Correção priorizada na branch `main` antes de qualquer divulgação pública.

---

## Escopo

### Dentro do escopo
- Quebra de isolamento de dados entre usuários (IDOR em contas, transações, recorrências, orçamentos, metas, grupos, notificações ou arquivos);
- Bypass de autenticação, MFA por e-mail, Google OAuth (PKCE/`state`/`nonce`/validação de `id_token`), refresh token ou modo somente para convidados;
- Bypass de proteção CSRF (`x-csrf-token` e validação de `Origin`), privilégios administrativos (`/api/v1/admin/*`) ou bloqueios de contas `INACTIVE`/`ADMIN`;
- Injeção SQL, XSS, SSRF, Open Redirect em callbacks OAuth ou vazamento de segredos em logs/respostas HTTP;
- Condições de corrida em saldos bancários, transferências internas, estornos de contribuições ou consumo de convites.

### Fora do escopo
- Ataques de força bruta volumétricos ou DDoS contra a infraestrutura hospedada em produção;
- Engenharia social ou phishing contra usuários ou mantenedores;
- Vulnerabilidades em instâncias auto-hospedadas mal configuradas (ex.: `JWT_SECRET` fraco, HTTP sem TLS em produção ou exposição indevida de `NODE_ENV=development`);
- Relatórios automatizados sem impacto explorável demonstrado.

---

## Modelo de segurança

### O que o Minha Carteira faz
- **Cookies `HttpOnly` e `Secure` (`__Secure-mc_*`):** tokens JWT de acesso (15 min) e refresh tokens (5 dias) nunca ficam expostos ao `localStorage` nem ao JavaScript do cliente.
- **Refresh tokens revogáveis:** armazenados apenas como hash **SHA-256** no PostgreSQL, com revogação individual no logout e revogação em massa na troca de senha, desativação ou suspensão.
- **Senhas fortes com bcrypt:** senhas nunca são gravadas em texto puro; na redefinição de senha, a reutilização da última senha é bloqueada por comparação criptográfica (`bcrypt.compare`).
- **Proteção CSRF e `Origin`:** toda requisição mutável (`POST`, `PUT`, `PATCH`, `DELETE`) exige validação de origem permitida (`FRONTEND_ORIGINS`) e token CSRF *double-submit* (`__Secure-mc_csrf` + cabeçalho `x-csrf-token`).
- **OAuth 2.0 / OIDC nativo com PKCE:** o fluxo do Google utiliza `code_verifier`/`code_challenge` (`S256`), `state` verificado em tempo constante (`crypto.timingSafeEqual`), `nonce`, validação criptográfica **RS256** do `id_token` contra o JWKS oficial do Google e obrigatoriedade de `email_verified === true`. Todos os redirecionamentos derivam estritamente de `FRONTEND_URL`.
- **Concorrência e integridade financeira:** transferências entre contas ordenam locks deterministicamente por UUID para evitar deadlocks; exclusões de transações ligadas a metas/grupos executam estorno atômico com piso `0`; agendadores de recorrências e orçamentos usam travas de execução e restrições `UNIQUE`.
- **Isolamento de privacidade:** em grupos compartilhados, contas e saldos individuais nunca são expostos; o módulo `/api/v1/admin/*` aplica proteção em camadas (`proxy.ts` + layout + `requireAdmin`) e não expõe saldos ou extratos privados.
- **Higiene de erros, logs e cache:** cabeçalhos `Helmet`, sanitização automática de chaves sensíveis nos logs Pino (`password`, `passwordHash`, `token`, etc.), ocultação de stack traces em produção, Swagger/OpenAPI bloqueado com `404` em `production` e Service Worker sem cache de disco para `/api/v1/*`.

### O que o Minha Carteira não faz
- Não acessa contas bancárias reais nem armazena senhas bancárias ou chaves de Open Finance;
- Não aplica criptografia de ponta a ponta (*E2EE*) no banco de dados — os valores financeiros ficam armazenados no PostgreSQL gerenciado pelo operador da instância (com criptografia em trânsito via TLS e criptografia em repouso fornecida pelo provedor de banco);
- Não substitui auditoria de infraestrutura quando você faz *self-hosting* (quem hospeda é responsável por TLS, backups, rotação de `JWT_SECRET` e atualização de dependências).
