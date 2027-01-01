# Perguntas Frequentes (FAQ) — Minha Carteira

## Geral e acesso

### O Minha Carteira é gratuito e open-source?
Sim. O código-fonte é aberto sob a **Licença MIT** no GitHub (`https://github.com/teuaraujoo/minha-carteira`), permitindo estudar, contribuir ou hospedar sua própria instância. A instância oficial está disponível em [minhacart.vercel.app](https://minhacart.vercel.app/).

### Por que a tela de login pode exibir "Apenas convidados" sem o botão do Google?
Durante períodos de acesso controlado, o administrador pode ativar o modo **somente para convidados** (`invite_only_enabled`). Nesse modo, contas já cadastradas continuam entrando normalmente com e-mail e senha, novos cadastros exigem um convite enviado por e-mail (válido por 24 horas) e o botão de entrada com Google fica oculto automaticamente na tela de login.

### Posso usar o Minha Carteira como aplicativo no celular?
Sim. O app é um **PWA instalável**:
- No **Android / Chrome / Edge**, acesse **Configurações → Instalar aplicativo** ou toque no ícone de instalação do navegador.
- No **iPhone / iPad (Safari)**, toque em **Compartilhar → Adicionar à Tela de Início**.

---

## Privacidade e dados bancários

### O Minha Carteira se conecta ao meu banco ou pede minha senha bancária?
**Não.** O Minha Carteira não integra com Open Finance nem solicita credenciais bancárias. Todos os saldos, contas e lançamentos são declarados manualmente por você.

### Quando participo de um Grupo de Economia, meus amigos veem meu saldo ou minhas contas?
**Não.** Suas contas financeiras, saldos, movimentações pessoais, orçamentos e metas individuais permanecem estritamente privados. Os demais integrantes do grupo veem apenas o seu nome, `@username` e os aportes feitos especificamente naquele grupo.

### O administrador consegue ver quanto dinheiro eu tenho ou minhas transações?
**Não.** O painel administrativo (`/admin`) exibe apenas métricas operacionais agregadas, falhas técnicas, convites e gestão de status de conta — sem acesso a saldos bancários ou extratos privados.

### O que acontece se eu desativar minha conta?
Todas as sessões são encerradas imediatamente e o acesso fica bloqueado. Seus dados ficam preservados por até **30 dias** caso você decida reativar a conta pelo link enviado ao seu e-mail. Após 30 dias sem reativação, a conta e todos os dados associados são excluídos definitivamente.

---

## Finanças e recursos

### Uma transferência interna entre duas contas conta como receita ou despesa?
**Não.** Transferências internas (`TRANSFER`) debitam a conta de origem e creditam a conta de destino atomicamente, mas são isoladas dos totais de receitas, despesas, gráficos de fluxo mensal e orçamentos para não distorcer seu resultado do mês.

### Posso acompanhar uma meta sem debitar o saldo de nenhuma conta bancária?
Sim. Ao registrar um aporte em uma meta individual, você pode escolher entre **Despesa em conta**, **Transferência entre contas** ou **Somente registro na meta** (que registra o progresso e permite estorno direto na própria tela da meta sem alterar saldos bancários).

### Os orçamentos duram 1 mês? Preciso recriar todo mês?
Sim, cada orçamento é mensal por categoria. Porém, você pode ativar a opção **"Repetir todo mês"** ao criar ou editar um orçamento para que ele seja renovado automaticamente na virada do mês (ou usar o botão **"Copiar mês anterior"**).

---

## Hospedagem própria e suporte

### Posso rodar o Minha Carteira no meu próprio servidor?
Sim. Siga o passo a passo completo em [`docs/SELF_HOSTING.md`](SELF_HOSTING.md).

### Onde relato um bug ou uma vulnerabilidade de segurança?
- **Bugs ou sugestões:** abra uma issue em [GitHub Issues](https://github.com/teuaraujoo/minha-carteira/issues).
- **Segurança ou privacidade:** envie um e-mail privado para `empresarial.mateus25@gmail.com` (consulte [`SECURITY.md`](../SECURITY.md) e [`docs/PRIVACY.md`](PRIVACY.md)).
