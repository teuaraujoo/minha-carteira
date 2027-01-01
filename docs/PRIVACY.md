# Política de Privacidade — Minha Carteira

**Última atualização:** 01 de janeiro de 2027  
**Aplicação oficial:** https://minhacart.vercel.app/  
**Controlador / Responsável pelo tratamento:** Mateus Araujo  
**Contato de privacidade e proteção de dados:** `empresarial.mateus25@gmail.com`

Esta Política de Privacidade explica, de forma clara e transparente, quais dados pessoais são coletados, como são utilizados, com quem são compartilhados, por quanto tempo ficam armazenados e quais são os seus direitos ao utilizar o **Minha Carteira**, em conformidade com a **Lei Geral de Proteção de Dados Pessoais (LGPD — Lei nº 13.709/2018)**.

> **Sobre instâncias hospedadas por terceiros (self-hosting):** o Minha Carteira é um projeto de código aberto licenciado sob a licença MIT. Esta política aplica-se à instância oficial disponível em `https://minhacart.vercel.app/`, operada por Mateus Araujo. Caso você utilize uma instância hospedada por terceiros ou em infraestrutura própria, o respectivo operador é o controlador exclusivo dos dados tratados naquela instância.

---

## 1. Quais dados coletamos e por quê

O Minha Carteira coleta apenas os dados necessários para operar a autenticação, organizar suas finanças pessoais e viabilizar recursos opcionais de colaboração. **Não solicitamos credenciais bancárias nem realizamos integração automática com instituições financeiras** — todos os saldos e lançamentos são declarados voluntariamente por você.

| Categoria | Dados tratados | Finalidade | Base legal (LGPD) |
| :--- | :--- | :--- | :--- |
| **Identificação e cadastro** | Nome completo, nome de usuário (`@username`), e-mail, número de telefone celular (`+55`) e foto de perfil (opcional). | Criar e identificar sua conta, permitir busca por amigos (via nome e `@username`), enviar códigos/links de segurança e personalizar seu perfil. | Execução de contrato (Art. 7º, V) |
| **Credenciais e autenticação** | Hash criptográfico da senha (bcrypt, nunca armazenada em texto puro), identificadores de vínculo OAuth (`sub` imutável e e-mail verificado do Google, quando utilizado) e desafios temporários (MFA por e-mail, recuperação de senha e reativação). | Autenticar seu acesso, prevenir invasões, vincular login social com segurança e permitir recuperação de conta. | Execução de contrato (Art. 7º, V) e prevenção à fraude/segurança (Art. 7º, II/IX) |
| **Sessão e segurança** | Hash SHA-256 do refresh token, endereço IP, `User-Agent`, data de emissão/uso e registros de auditoria/falhas operacionais. | Manter sessões ativas, permitir revogação de sessões em logout, troca de senha ou desativação e investigar falhas técnicas ou abusos. | Legítimo interesse e segurança (Art. 7º, IX) |
| **Dados financeiros declarados** | Contas (nome, tipo, instituição, bandeira, cor, saldo inicial/atual), categorias, movimentações, transferências internas, recorrências, orçamentos mensais, metas individuais e contribuições. | Entregar as funcionalidades principais de controle financeiro pessoal, relatórios, alertas de limite e acompanhamento de metas. | Execução de contrato (Art. 7º, V) |
| **Recursos sociais (opcionais)** | Lista de amizades, solicitações enviadas/recebidas, bloqueios, participação em grupos de economia e aportes registrados nesses grupos. | Permitir economia colaborativa com pessoas escolhidas por você e controlar quem pode enviar convites. | Execução de contrato (Art. 7º, V) |
| **Preferências e experiência** | Preferências de tema visual, ocultação de valores, categorias de notificações in-app, permissão de convites e progresso do guia inicial (onboarding). | Personalizar sua experiência entre dispositivos e respeitar suas escolhas de privacidade e notificações. | Execução de contrato (Art. 7º, V) |

---

## 2. Privacidade em recursos sociais e no painel administrativo

A separação de dados privados é uma regra estrutural do sistema:

- **Amigos e Grupos de Economia:** suas contas financeiras, saldos, movimentações pessoais, orçamentos e metas individuais **nunca** são exibidos para outros usuários. Em um grupo compartilhado, os demais participantes visualizam apenas seu nome, `@username`, o valor e a data dos aportes feitos especificamente naquele grupo.
- **Usuários bloqueados:** se você bloquear um usuário, o bloqueio permanece visível apenas para você e impede novas solicitações de amizade ou convites.
- **Administração da plataforma:** administradores têm acesso restrito a métricas operacionais agregadas, convites de acesso, categorias padrão, central de falhas e gestão de status de conta — **o painel administrativo não acessa saldos bancários, extratos nem movimentações financeiras privadas dos usuários**.

---

## 3. Cookies e armazenamento no navegador

O Minha Carteira utiliza **exclusivamente cookies essenciais** de segurança e sessão, todos configurados com proteção `HttpOnly` e `Secure`, impedindo acesso via JavaScript malicioso:

| Cookie | Finalidade | Duração aproximada |
| :--- | :--- | :--- |
| `__Secure-mc_access` | Token JWT de autenticação da sessão ativa. | 15 minutos |
| `__Secure-mc_refresh` | Token de renovação contínua da sessão (armazenado apenas como hash SHA-256 no banco). | 5 dias |
| `__Secure-mc_csrf` | Proteção contra ataques CSRF (Cross-Site Request Forgery) em requisições mutáveis. | Sessão |
| `__Secure-mc_onboarding` | Validação temporária de e-mail verificado durante o pré-cadastro (via MFA ou Google OAuth). | 15 minutos |
| `__Secure-mc_oauth_state` | Proteção anti-CSRF (`state`), `nonce` e PKCE durante o redirecionamento do login com Google. | 10 minutos |

Além dos cookies essenciais acima, o navegador armazena localmente apenas preferências de interface não sensíveis (como tema claro/escuro, preferência de ocultar valores na tela e estado de recolhimento do menu lateral) e cache temporário em memória durante a sessão ativa, que é limpo automaticamente ao sair da conta.

**Não comercializamos dados pessoais e não utilizamos cookies de publicidade comportamental ou rastreamento entre sites.**

---

## 4. Compartilhamento de dados e suboperadores

Não vendemos, alugamos nem cedemos seus dados pessoais a terceiros. Para operar a instância oficial (`https://minhacart.vercel.app/`), utilizamos provedores de infraestrutura estritamente necessários, atuando como operadores sob suas próprias políticas de segurança e privacidade:

| Provedor | Papel na infraestrutura | Dados trafegados |
| :--- | :--- | :--- |
| **Vercel** | Hospedagem e entrega do frontend web (Next.js) e proxy same-origin. | Requisições HTTP e cookies de sessão em trânsito (TLS/HTTPS). |
| **Render** | Hospedagem do servidor da API backend (Node.js/Express). | Processamento das requisições autenticadas da aplicação. |
| **Neon (PostgreSQL)** | Banco de dados relacional gerenciado. | Dados cadastrais, financeiros declarados, sessões e preferências. |
| **Cloudflare R2** | Armazenamento de objetos compatível com S3. | Exclusivamente imagens de foto de perfil enviadas voluntariamente pelo usuário. |
| **Resend** | Envio de e-mails transacionais. | Endereço de e-mail e conteúdo estritamente necessário para MFA, redefinição de senha, convites e reativação de conta. |
| **Google (OAuth 2.0 / OIDC)** | Provedor opcional de autenticação social. | Utilizado apenas se você optar por clicar em *"Entrar com Google"*; recebemos `sub`, nome e e-mail verificado. |

Alguns desses provedores operam servidores fora do Brasil (como nos Estados Unidos e União Europeia), realizando transferência internacional de dados com base no Art. 33 da LGPD e sob criptografia em trânsito (HTTPS/TLS).

---

## 5. Segurança da informação

Adotamos medidas técnicas e administrativas alinhadas às boas práticas de segurança de aplicações web:

- Criptografia em trânsito via HTTPS/TLS em todas as comunicações;
- Senhas armazenadas exclusivamente com hash **bcrypt** com salt individual;
- Tokens de sessão, códigos MFA e links de recuperação armazenados como hash **SHA-256** e com prazo curto de validade;
- Proteção contra CSRF (`double-submit` + validação estrita de `Origin`), cabeçalhos de segurança (`Helmet`) e validação rigorosa de entrada (Zod);
- Autenticação social com Google implementada com **OAuth 2.0 + OIDC + PKCE (S256)**, validação de `state` em tempo constante e verificação criptográfica **RS256** contra as chaves públicas oficiais do Google;
- Sanitização automática de logs para impedir o registro de senhas, tokens ou credenciais.

Mais detalhes técnicos estão disponíveis em [`SECURITY.md`](../SECURITY.md).

---

## 6. Retenção, desativação e exclusão definitiva de dados

- **Enquanto a conta estiver ativa:** seus dados permanecem armazenados para disponibilização contínua da plataforma.
- **Desativação voluntária (`/settings`):** você pode desativar sua conta a qualquer momento. Todas as sessões ativas são revogadas imediatamente e o acesso fica bloqueado.
- **Janela de reativação e expurgo definitivo (30 dias):** contas desativadas voluntariamente têm seus dados preservados por até **30 dias corridos** para permitir reativação por link enviado ao seu e-mail. Após esse prazo, uma rotina automática realiza a **exclusão definitiva (expurgo)** da conta e de todos os dados associados (incluindo contas financeiras, transações, orçamentos, metas, notificações, vínculos OAuth e foto de perfil no armazenamento).
- **Suspensão administrativa:** contas suspensas por violação aos Termos de Uso permanecem bloqueadas sem auto-reativação e sem expurgo automático até análise do responsável.

---

## 7. Seus direitos como titular (Art. 18 da LGPD)

Você pode exercer, a qualquer momento, os seguintes direitos previstos na LGPD:

1. Confirmação da existência de tratamento e acesso aos seus dados pessoais;
2. Correção de dados incompletos, inexatos ou desatualizados (disponível diretamente em **Configurações**);
3. Anonimização, bloqueio ou eliminação de dados desnecessários ou excessivos;
4. Eliminação dos dados pessoais tratados, inclusive por meio da desativação/expurgo da conta ou solicitação direta;
5. Informação sobre as entidades públicas e privadas com as quais o controlador realizou uso compartilhado de dados;
6. Revogação de consentimentos quando aplicáveis (como preferências de notificações e convites).

Para exercer qualquer direito ou esclarecer dúvidas sobre privacidade, envie um e-mail para **`empresarial.mateus25@gmail.com`** utilizando o mesmo endereço cadastrado na sua conta. As solicitações são respondidas em prazo razoável, respeitando os prazos legais da LGPD.

---

## 8. Alterações nesta Política

Esta Política de Privacidade pode ser atualizada para refletir melhorias no software, novos provedores ou adequações legais. A data da última revisão aparecerá sempre no topo deste documento. Quando houver alterações relevantes na forma como tratamos seus dados, comunicaremos de forma destacada na plataforma ou por e-mail.
