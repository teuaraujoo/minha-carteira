import type { Metadata } from "next";

import {
  LegalCallout,
  LegalDocumentLayout,
  LegalSection,
  type LegalSectionItem,
} from "@/components/legal/legal-document-layout";

export const metadata: Metadata = {
  title: "Política de Privacidade | Minha Carteira",
  description:
    "Política de Privacidade do Minha Carteira em conformidade com a LGPD (Lei nº 13.709/2018).",
};

const PRIVACY_SECTIONS: LegalSectionItem[] = [
  { id: "dados-coletados", label: "1. Dados coletados e finalidade" },
  { id: "privacidade-social-admin", label: "2. Recursos sociais e admin" },
  { id: "cookies-e-navegador", label: "3. Cookies e navegador" },
  { id: "suboperadores", label: "4. Compartilhamento e infraestrutura" },
  { id: "seguranca", label: "5. Segurança da informação" },
  { id: "retencao-e-exclusao", label: "6. Retenção e exclusão (30 dias)" },
  { id: "direitos-lgpd", label: "7. Seus direitos (Art. 18 LGPD)" },
  { id: "alteracoes-politica", label: "8. Alterações nesta Política" },
];

const DATA_CATEGORIES = [
  {
    category: "Identificação e cadastro",
    data: "Nome completo, nome de usuário (@username), e-mail, número de celular (+55) e foto de perfil (opcional).",
    purpose:
      "Criar e identificar sua conta, permitir busca por amigos (via nome e @username), enviar códigos/links de segurança e personalizar seu perfil.",
    legalBasis: "Execução de contrato (Art. 7º, V)",
  },
  {
    category: "Credenciais e autenticação",
    data: "Hash criptográfico da senha (bcrypt), identificadores de vínculo OAuth (sub imutável e e-mail verificado do Google, quando utilizado) e desafios temporários (MFA por e-mail, recuperação de senha e reativação).",
    purpose:
      "Autenticar seu acesso, prevenir invasões, vincular login social com segurança e permitir recuperação de conta.",
    legalBasis: "Execução de contrato (Art. 7º, V) e segurança/prevenção à fraude (Art. 7º, II/IX)",
  },
  {
    category: "Sessão e segurança",
    data: "Hash SHA-256 do refresh token, endereço IP, User-Agent, data de emissão/uso e registros de auditoria ou falhas operacionais.",
    purpose:
      "Manter sessões ativas, permitir revogação em logout, troca de senha ou desativação e investigar falhas técnicas ou abusos.",
    legalBasis: "Legítimo interesse e segurança (Art. 7º, IX)",
  },
  {
    category: "Dados financeiros declarados",
    data: "Contas (nome, tipo, instituição, bandeira, cor, saldo inicial/atual), categorias, movimentações, transferências internas, recorrências, orçamentos mensais, metas individuais e contribuições.",
    purpose:
      "Entregar as funcionalidades principais de controle financeiro pessoal, relatórios, alertas de limite e acompanhamento de metas.",
    legalBasis: "Execução de contrato (Art. 7º, V)",
  },
  {
    category: "Recursos sociais (opcionais)",
    data: "Lista de amizades, solicitações enviadas/recebidas, bloqueios, participação em grupos de economia e aportes registrados nesses grupos.",
    purpose:
      "Permitir economia colaborativa com pessoas escolhidas por você e controlar quem pode enviar convites.",
    legalBasis: "Execução de contrato (Art. 7º, V)",
  },
  {
    category: "Preferências e experiência",
    data: "Preferências de tema visual, ocultação de valores, categorias de notificações in-app, permissão de convites e progresso do guia inicial (onboarding).",
    purpose:
      "Personalizar sua experiência entre dispositivos e respeitar suas escolhas de privacidade e notificações.",
    legalBasis: "Execução de contrato (Art. 7º, V)",
  },
];

const ESSENTIAL_COOKIES = [
  {
    name: "__Secure-mc_access",
    purpose: "Token JWT de autenticação da sessão ativa.",
    duration: "15 minutos",
  },
  {
    name: "__Secure-mc_refresh",
    purpose:
      "Token de renovação contínua da sessão (armazenado apenas como hash SHA-256 no banco).",
    duration: "5 dias",
  },
  {
    name: "__Secure-mc_csrf",
    purpose: "Proteção contra ataques CSRF em requisições mutáveis.",
    duration: "Sessão",
  },
  {
    name: "__Secure-mc_onboarding",
    purpose:
      "Validação temporária de e-mail verificado durante o pré-cadastro (via MFA ou Google OAuth).",
    duration: "15 minutos",
  },
  {
    name: "__Secure-mc_oauth_state",
    purpose:
      "Proteção anti-CSRF (state), nonce e PKCE durante o redirecionamento do login com Google.",
    duration: "10 minutos",
  },
];

const SUBPROCESSORS = [
  {
    provider: "Vercel",
    role: "Hospedagem e entrega do frontend web (Next.js) e proxy same-origin.",
    data: "Requisições HTTP e cookies de sessão em trânsito (TLS/HTTPS).",
  },
  {
    provider: "Render",
    role: "Hospedagem do servidor da API backend (Node.js/Express).",
    data: "Processamento das requisições autenticadas da aplicação.",
  },
  {
    provider: "Neon (PostgreSQL)",
    role: "Banco de dados relacional gerenciado.",
    data: "Dados cadastrais, financeiros declarados, sessões e preferências.",
  },
  {
    provider: "Cloudflare R2",
    role: "Armazenamento de objetos compatível com S3.",
    data: "Exclusivamente imagens de foto de perfil enviadas voluntariamente pelo usuário.",
  },
  {
    provider: "Resend",
    role: "Envio de e-mails transacionais.",
    data: "Endereço de e-mail e conteúdo necessário para MFA, redefinição de senha, convites e reativação.",
  },
  {
    provider: "Google (OAuth 2.0 / OIDC)",
    role: "Provedor opcional de autenticação social.",
    data: "Utilizado apenas se você optar por entrar com Google; recebemos sub, nome e e-mail verificado.",
  },
];

export default function PrivacyPage() {
  return (
    <LegalDocumentLayout
      activePage="privacy"
      badge="Documento jurídico · LGPD (Lei nº 13.709/2018)"
      title="Política de Privacidade"
      lead={
        <>
          Esta Política de Privacidade explica de forma transparente quais dados pessoais são
          coletados, como são utilizados, com quem são compartilhados, por quanto tempo ficam
          armazenados e quais são os seus direitos ao utilizar o{" "}
          <strong className="font-semibold text-foreground">Minha Carteira</strong>, em
          conformidade com a Lei Geral de Proteção de Dados Pessoais (LGPD — Lei nº 13.709/2018).
        </>
      }
      updatedAt="01 de janeiro de 2027"
      responsibleLabel="Controlador"
      sections={PRIVACY_SECTIONS}
    >
      <LegalCallout title="Sobre instâncias hospedadas por terceiros (self-hosting)">
        <p>
          O Minha Carteira é um projeto de código aberto sob licença MIT. Esta política aplica-se à
          instância oficial disponível em{" "}
          <code className="rounded bg-muted px-1.5 py-0.5 text-xs">
            https://minhacart.vercel.app/
          </code>
          , operada por Mateus Araujo. Caso você utilize uma instância hospedada por terceiros ou
          em infraestrutura própria, o respectivo operador é o controlador exclusivo dos dados
          tratados naquela instância.
        </p>
      </LegalCallout>

      <LegalSection id="dados-coletados" number="1" title="Quais dados coletamos e por quê">
        <p>
          O Minha Carteira coleta apenas os dados necessários para operar a autenticação, organizar
          suas finanças pessoais e viabilizar recursos opcionais de colaboração.{" "}
          <strong className="font-semibold text-foreground">
            Não solicitamos credenciais bancárias nem realizamos integração automática com
            instituições financeiras
          </strong>{" "}
          — todos os saldos e lançamentos são declarados voluntariamente por você.
        </p>

        <div className="overflow-x-auto rounded-xl border border-border">
          <table className="w-full min-w-[640px] border-collapse text-left text-xs sm:text-[13px]">
            <thead className="bg-muted/70 text-foreground">
              <tr>
                <th className="border-b border-border px-3.5 py-2.5 font-semibold">Categoria</th>
                <th className="border-b border-border px-3.5 py-2.5 font-semibold">
                  Dados tratados
                </th>
                <th className="border-b border-border px-3.5 py-2.5 font-semibold">Finalidade</th>
                <th className="border-b border-border px-3.5 py-2.5 font-semibold">
                  Base legal (LGPD)
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {DATA_CATEGORIES.map((item) => (
                <tr key={item.category} className="align-top">
                  <td className="px-3.5 py-3 font-medium text-foreground">{item.category}</td>
                  <td className="px-3.5 py-3">{item.data}</td>
                  <td className="px-3.5 py-3">{item.purpose}</td>
                  <td className="px-3.5 py-3 text-foreground/90">{item.legalBasis}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </LegalSection>

      <LegalSection
        id="privacidade-social-admin"
        number="2"
        title="Privacidade em recursos sociais e no painel administrativo"
      >
        <p>A separação de dados privados é uma regra estrutural do sistema:</p>
        <ul className="list-disc space-y-2.5 pl-5">
          <li>
            <strong className="font-semibold text-foreground">
              Amigos e Grupos de Economia:
            </strong>{" "}
            suas contas financeiras, saldos, movimentações pessoais, orçamentos e metas individuais{" "}
            <strong className="font-semibold text-foreground">nunca</strong> são exibidos para
            outros usuários. Em um grupo compartilhado, os demais participantes visualizam apenas
            seu nome, <code className="rounded bg-muted px-1.5 py-0.5 text-xs">@username</code>, o
            valor e a data dos aportes feitos especificamente naquele grupo.
          </li>
          <li>
            <strong className="font-semibold text-foreground">Usuários bloqueados:</strong> se você
            bloquear um usuário, o bloqueio permanece visível apenas para você e impede novas
            solicitações de amizade ou convites.
          </li>
          <li>
            <strong className="font-semibold text-foreground">Administração da plataforma:</strong>{" "}
            administradores têm acesso restrito a métricas operacionais agregadas, convites de
            acesso, categorias padrão, central de falhas e gestão de status de conta —{" "}
            <strong className="font-semibold text-foreground">
              o painel administrativo não acessa saldos bancários, extratos nem movimentações
              financeiras privadas dos usuários
            </strong>
            .
          </li>
        </ul>
      </LegalSection>

      <LegalSection
        id="cookies-e-navegador"
        number="3"
        title="Cookies e armazenamento no navegador"
      >
        <p>
          O Minha Carteira utiliza{" "}
          <strong className="font-semibold text-foreground">
            exclusivamente cookies essenciais
          </strong>{" "}
          de segurança e sessão, todos configurados com proteção{" "}
          <code className="rounded bg-muted px-1.5 py-0.5 text-xs">HttpOnly</code> e{" "}
          <code className="rounded bg-muted px-1.5 py-0.5 text-xs">Secure</code>, impedindo acesso
          via JavaScript malicioso:
        </p>

        <div className="overflow-x-auto rounded-xl border border-border">
          <table className="w-full min-w-[520px] border-collapse text-left text-xs sm:text-[13px]">
            <thead className="bg-muted/70 text-foreground">
              <tr>
                <th className="border-b border-border px-3.5 py-2.5 font-semibold">Cookie</th>
                <th className="border-b border-border px-3.5 py-2.5 font-semibold">Finalidade</th>
                <th className="border-b border-border px-3.5 py-2.5 font-semibold">
                  Duração aproximada
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {ESSENTIAL_COOKIES.map((cookie) => (
                <tr key={cookie.name} className="align-top">
                  <td className="px-3.5 py-3">
                    <code className="rounded bg-muted px-1.5 py-0.5 text-xs text-foreground">
                      {cookie.name}
                    </code>
                  </td>
                  <td className="px-3.5 py-3">{cookie.purpose}</td>
                  <td className="px-3.5 py-3 whitespace-nowrap text-foreground/90">
                    {cookie.duration}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <p>
          Além dos cookies essenciais acima, o navegador armazena localmente apenas preferências de
          interface não sensíveis (como tema claro ou escuro, ocultação de valores na tela e estado
          de recolhimento do menu lateral) e cache temporário em memória durante a sessão ativa,
          que é limpo automaticamente ao sair da conta.{" "}
          <strong className="font-semibold text-foreground">
            Não comercializamos dados pessoais e não utilizamos cookies de publicidade
            comportamental ou rastreamento entre sites.
          </strong>
        </p>
      </LegalSection>

      <LegalSection
        id="suboperadores"
        number="4"
        title="Compartilhamento de dados e suboperadores"
      >
        <p>
          Não vendemos, alugamos nem cedemos seus dados pessoais a terceiros. Para operar a
          instância oficial, utilizamos provedores de infraestrutura estritamente necessários,
          atuando como operadores sob suas próprias políticas de segurança e privacidade:
        </p>

        <div className="overflow-x-auto rounded-xl border border-border">
          <table className="w-full min-w-[560px] border-collapse text-left text-xs sm:text-[13px]">
            <thead className="bg-muted/70 text-foreground">
              <tr>
                <th className="border-b border-border px-3.5 py-2.5 font-semibold">Provedor</th>
                <th className="border-b border-border px-3.5 py-2.5 font-semibold">
                  Papel na infraestrutura
                </th>
                <th className="border-b border-border px-3.5 py-2.5 font-semibold">
                  Dados trafegados
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {SUBPROCESSORS.map((sub) => (
                <tr key={sub.provider} className="align-top">
                  <td className="px-3.5 py-3 font-medium text-foreground">{sub.provider}</td>
                  <td className="px-3.5 py-3">{sub.role}</td>
                  <td className="px-3.5 py-3">{sub.data}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <p>
          Alguns desses provedores operam servidores fora do Brasil (como nos Estados Unidos e União
          Europeia), realizando transferência internacional de dados com base no Art. 33 da LGPD e
          sob criptografia em trânsito (HTTPS/TLS).
        </p>
      </LegalSection>

      <LegalSection id="seguranca" number="5" title="Segurança da informação">
        <p>
          Adotamos medidas técnicas e administrativas alinhadas às boas práticas de segurança de
          aplicações web:
        </p>
        <ul className="list-disc space-y-2 pl-5">
          <li>Criptografia em trânsito via HTTPS/TLS em todas as comunicações;</li>
          <li>
            Senhas armazenadas exclusivamente com hash{" "}
            <strong className="font-semibold text-foreground">bcrypt</strong> com salt individual;
          </li>
          <li>
            Tokens de sessão, códigos MFA e links de recuperação armazenados como hash{" "}
            <strong className="font-semibold text-foreground">SHA-256</strong> e com prazo curto de
            validade;
          </li>
          <li>
            Proteção contra CSRF (<em>double-submit</em> + validação estrita de{" "}
            <code className="rounded bg-muted px-1.5 py-0.5 text-xs">Origin</code>), cabeçalhos de
            segurança e validação rigorosa de entrada;
          </li>
          <li>
            Autenticação social com Google implementada com{" "}
            <strong className="font-semibold text-foreground">
              OAuth 2.0 + OIDC + PKCE (S256)
            </strong>
            , validação de <code className="rounded bg-muted px-1.5 py-0.5 text-xs">state</code> em
            tempo constante e verificação criptográfica{" "}
            <strong className="font-semibold text-foreground">RS256</strong> contra as chaves
            públicas oficiais do Google;
          </li>
          <li>
            Sanitização automática de logs para impedir o registro de senhas, tokens ou credenciais.
          </li>
        </ul>
      </LegalSection>

      <LegalSection
        id="retencao-e-exclusao"
        number="6"
        title="Retenção, desativação e exclusão definitiva de dados"
      >
        <ul className="list-disc space-y-2.5 pl-5">
          <li>
            <strong className="font-semibold text-foreground">Enquanto a conta estiver ativa:</strong>{" "}
            seus dados permanecem armazenados para disponibilização contínua da plataforma.
          </li>
          <li>
            <strong className="font-semibold text-foreground">Desativação voluntária:</strong> você
            pode desativar sua conta a qualquer momento em{" "}
            <strong className="font-semibold text-foreground">Configurações</strong>. Todas as
            sessões ativas são revogadas imediatamente e o acesso fica bloqueado.
          </li>
          <li>
            <strong className="font-semibold text-foreground">
              Janela de reativação e expurgo definitivo (30 dias):
            </strong>{" "}
            contas desativadas voluntariamente têm seus dados preservados por até{" "}
            <strong className="font-semibold text-foreground">30 dias corridos</strong> para
            permitir reativação por link enviado ao seu e-mail. Após esse prazo, uma rotina
            automática realiza a{" "}
            <strong className="font-semibold text-foreground">
              exclusão definitiva (expurgo)
            </strong>{" "}
            da conta e de todos os dados associados (incluindo contas financeiras, transações,
            orçamentos, metas, notificações, vínculos OAuth e foto de perfil no armazenamento).
          </li>
          <li>
            <strong className="font-semibold text-foreground">Suspensão administrativa:</strong>{" "}
            contas suspensas por violação aos Termos de Uso permanecem bloqueadas sem
            auto-reativação e sem expurgo automático até análise do responsável.
          </li>
        </ul>
      </LegalSection>

      <LegalSection
        id="direitos-lgpd"
        number="7"
        title="Seus direitos como titular (Art. 18 da LGPD)"
      >
        <p>Você pode exercer, a qualquer momento, os seguintes direitos previstos na LGPD:</p>
        <ol className="list-decimal space-y-2 pl-5">
          <li>Confirmação da existência de tratamento e acesso aos seus dados pessoais;</li>
          <li>
            Correção de dados incompletos, inexatos ou desatualizados (disponível diretamente em{" "}
            <strong className="font-semibold text-foreground">Configurações</strong>);
          </li>
          <li>Anonimização, bloqueio ou eliminação de dados desnecessários ou excessivos;</li>
          <li>
            Eliminação dos dados pessoais tratados, inclusive por meio da desativação/expurgo da
            conta ou solicitação direta;
          </li>
          <li>
            Informação sobre as entidades públicas e privadas com as quais o controlador realizou
            uso compartilhado de dados;
          </li>
          <li>
            Revogação de consentimentos quando aplicáveis (como preferências de notificações e
            convites).
          </li>
        </ol>

        <p>
          Para exercer qualquer direito ou esclarecer dúvidas sobre privacidade, envie um e-mail
          para{" "}
          <a
            href="mailto:empresarial.mateus25@gmail.com"
            className="font-medium text-[#015363] underline-offset-2 hover:underline dark:text-[#00C7C4]"
          >
            empresarial.mateus25@gmail.com
          </a>{" "}
          utilizando o mesmo endereço cadastrado na sua conta. As solicitações são respondidas em
          prazo razoável, respeitando os prazos legais da LGPD.
        </p>
      </LegalSection>

      <LegalSection id="alteracoes-politica" number="8" title="Alterações nesta Política">
        <p>
          Esta Política de Privacidade pode ser atualizada para refletir melhorias no software,
          novos provedores ou adequações legais. A data da última revisão aparecerá sempre no topo
          desta página. Quando houver alterações relevantes na forma como tratamos seus dados,
          comunicaremos de forma destacada na plataforma ou por e-mail.
        </p>
      </LegalSection>
    </LegalDocumentLayout>
  );
}
