import type { Metadata } from "next";
import Link from "next/link";

import {
  LegalCallout,
  LegalDocumentLayout,
  LegalSection,
  type LegalSectionItem,
} from "@/components/legal/legal-document-layout";

export const metadata: Metadata = {
  title: "Termos e Condições de Uso | Minha Carteira",
  description:
    "Termos e Condições de Uso do Minha Carteira — plataforma open-source de organização de finanças pessoais.",
};

const TERMS_SECTIONS: LegalSectionItem[] = [
  { id: "natureza-do-servico", label: "1. Natureza do serviço" },
  { id: "elegibilidade-e-acesso", label: "2. Elegibilidade, cadastro e acesso" },
  { id: "grupos-e-amizades", label: "3. Grupos de economia e amizades" },
  { id: "uso-aceitavel", label: "4. Regras de uso aceitável" },
  { id: "desativacao-e-suspensao", label: "5. Desativação e suspensão" },
  { id: "codigo-aberto", label: "6. Código aberto e propriedade" },
  { id: "disponibilidade-e-responsabilidade", label: "7. Disponibilidade e responsabilidade" },
  { id: "alteracoes-termos", label: "8. Alterações destes Termos" },
  { id: "legislacao-e-contato", label: "9. Legislação aplicável e contato" },
];

export default function TermsPage() {
  return (
    <LegalDocumentLayout
      activePage="terms"
      badge="Documento jurídico · Licença MIT"
      title="Termos e Condições de Uso"
      lead={
        <>
          Ao criar uma conta, acessar ou utilizar o{" "}
          <strong className="font-semibold text-foreground">Minha Carteira</strong>, você
          concorda integralmente com estes Termos e Condições de Uso e com a nossa{" "}
          <Link
            href="/privacy"
            className="font-medium text-[#015363] underline underline-offset-2 dark:text-[#00C7C4]"
          >
            Política de Privacidade
          </Link>
          . Caso não concorde com qualquer disposição, não utilize a plataforma.
        </>
      }
      updatedAt="01 de janeiro de 2027"
      responsibleLabel="Responsável"
      sections={TERMS_SECTIONS}
    >
      <LegalSection id="natureza-do-servico" number="1" title="Natureza do serviço">
        <p>
          O <strong className="font-semibold text-foreground">Minha Carteira</strong> é uma
          aplicação web de código aberto destinada à{" "}
          <strong className="font-semibold text-foreground">
            organização e ao acompanhamento de finanças pessoais
          </strong>
          , permitindo registrar contas, categorias, receitas, despesas, transferências internas,
          lançamentos recorrentes, orçamentos mensais, metas individuais e grupos de economia
          compartilhados.
        </p>

        <LegalCallout title="O Minha Carteira NÃO é:">
          <ul className="list-disc space-y-1 pl-5">
            <li>
              Uma instituição financeira, banco, cooperativa de crédito, instituição de pagamento
              ou corretora de valores;
            </li>
            <li>
              Um serviço de consultoria financeira, tributária, contábil ou recomendação de
              investimentos;
            </li>
            <li>
              Um sistema conectado diretamente a contas bancárias reais ou ao Open Finance.
            </li>
          </ul>
        </LegalCallout>

        <p>
          Todos os saldos, movimentações, metas e aportes exibidos na plataforma são{" "}
          <strong className="font-semibold text-foreground">
            declarados manualmente pelo próprio usuário
          </strong>{" "}
          para fins exclusivos de organização pessoal.
        </p>
      </LegalSection>

      <LegalSection
        id="elegibilidade-e-acesso"
        number="2"
        title="Elegibilidade, cadastro e acesso"
      >
        <ul className="list-disc space-y-2.5 pl-5">
          <li>
            <strong className="font-semibold text-foreground">Elegibilidade:</strong> para
            utilizar a plataforma, você deve ser maior de 18 anos ou possuir autorização de seu
            responsável legal, comprometendo-se a fornecer informações verdadeiras, completas e
            atualizadas (nome, <code className="rounded bg-muted px-1.5 py-0.5 text-xs">@username</code>,
            e-mail e telefone).
          </li>
          <li>
            <strong className="font-semibold text-foreground">
              Acesso somente para convidados:
            </strong>{" "}
            durante períodos de lançamento controlado ou manutenção, novos cadastros podem estar
            restritos a e-mails previamente convidados pela administração, com convites de validade
            temporária.
          </li>
          <li>
            <strong className="font-semibold text-foreground">Métodos de entrada:</strong> o acesso
            ocorre por e-mail e senha com verificação em duas etapas (MFA por e-mail) ou, quando
            habilitado, por autenticação social via Google OAuth 2.0.
          </li>
          <li>
            <strong className="font-semibold text-foreground">Segurança da conta:</strong> você é
            responsável pela guarda de sua senha, pela segurança da sua conta de e-mail ou Google
            vinculada e por todas as ações executadas a partir de suas sessões autenticadas. Caso
            suspeite de uso indevido, altere sua senha imediatamente e entre em contato pelo e-mail{" "}
            <a
              href="mailto:empresarial.mateus25@gmail.com"
              className="font-medium text-[#015363] underline-offset-2 hover:underline dark:text-[#00C7C4]"
            >
              empresarial.mateus25@gmail.com
            </a>
            .
          </li>
        </ul>
      </LegalSection>

      <LegalSection
        id="grupos-e-amizades"
        number="3"
        title="Grupos de economia e amizades"
      >
        <ul className="list-disc space-y-2.5 pl-5">
          <li>
            O recurso de <strong className="font-semibold text-foreground">Amigos</strong> e{" "}
            <strong className="font-semibold text-foreground">Grupos de Economia</strong> serve
            apenas como painel colaborativo de acompanhamento de objetivos conjuntos.
          </li>
          <li>
            <strong className="font-semibold text-foreground">
              Sem custódia ou movimentação real de dinheiro:
            </strong>{" "}
            o Minha Carteira não recolhe, guarda, transfere nem garante valores entre participantes
            de um grupo. Qualquer acordo financeiro real entre integrantes ocorre fora da
            plataforma e é de responsabilidade exclusiva dos envolvidos.
          </li>
          <li>
            <strong className="font-semibold text-foreground">Privacidade:</strong> cada integrante
            visualiza apenas o progresso do grupo e os aportes registrados nele; contas bancárias,
            saldos e transações pessoais permanecem estritamente privados.
          </li>
        </ul>
      </LegalSection>

      <LegalSection id="uso-aceitavel" number="4" title="Regras de uso aceitável">
        <p>
          Ao utilizar o Minha Carteira, você concorda em{" "}
          <strong className="font-semibold text-foreground">não</strong>:
        </p>
        <ol className="list-decimal space-y-2 pl-5">
          <li>
            Utilizar a plataforma para fins ilícitos, fraudulentos ou em violação à legislação
            brasileira;
          </li>
          <li>
            Enviar spam, assediar ou enviar convites abusivos a outros usuários por meio dos
            recursos de amizade e grupos;
          </li>
          <li>
            Tentar contornar mecanismos de autenticação, proteção CSRF, limites de requisição (
            <em>rate limit</em>), modo somente para convidados ou restrições de acesso entre
            contas;
          </li>
          <li>
            Executar varreduras automatizadas agressivas, ataques de negação de serviço (DoS) ou
            enviar arquivos maliciosos no upload de foto de perfil;
          </li>
          <li>
            Criar contas com dados falsos de terceiros ou se passar por outra pessoa.
          </li>
        </ol>
      </LegalSection>

      <LegalSection
        id="desativacao-e-suspensao"
        number="5"
        title="Desativação voluntária, suspensão e encerramento"
      >
        <ul className="list-disc space-y-2.5 pl-5">
          <li>
            <strong className="font-semibold text-foreground">Desativação voluntária:</strong> você
            pode desativar sua conta a qualquer momento em{" "}
            <strong className="font-semibold text-foreground">Configurações</strong>. O acesso é
            encerrado imediatamente, seus dados ficam preservados por até{" "}
            <strong className="font-semibold text-foreground">30 dias</strong> para eventual
            reativação por e-mail e, após esse prazo, são{" "}
            <strong className="font-semibold text-foreground">excluídos definitivamente</strong>{" "}
            de forma irreversível.
          </li>
          <li>
            <strong className="font-semibold text-foreground">Suspensão administrativa:</strong>{" "}
            reservamo-nos o direito de suspender ou restringir contas que violem estes Termos,
            comprometam a segurança da plataforma ou pratiquem abuso contra outros usuários. Contas
            suspensas pela administração não possuem auto-reativação e podem ser contestadas via{" "}
            <a
              href="mailto:empresarial.mateus25@gmail.com"
              className="font-medium text-[#015363] underline-offset-2 hover:underline dark:text-[#00C7C4]"
            >
              empresarial.mateus25@gmail.com
            </a>
            .
          </li>
        </ul>
      </LegalSection>

      <LegalSection
        id="codigo-aberto"
        number="6"
        title="Código aberto e propriedade intelectual"
      >
        <ul className="list-disc space-y-2.5 pl-5">
          <li>
            <strong className="font-semibold text-foreground">Código-fonte:</strong> o código do
            Minha Carteira é distribuído como software livre sob a{" "}
            <strong className="font-semibold text-foreground">Licença MIT</strong>, disponível no{" "}
            <a
              href="https://github.com/teuaraujoo/minha-carteira/blob/main/LICENSE"
              target="_blank"
              rel="noopener noreferrer"
              className="font-medium text-[#015363] underline-offset-2 hover:underline dark:text-[#00C7C4]"
            >
              repositório oficial
            </a>
            . Você pode estudar, modificar, distribuir e hospedar sua própria instância (
            <em>self-hosting</em>) respeitando os avisos de copyright da licença.
          </li>
          <li>
            <strong className="font-semibold text-foreground">Conteúdo do usuário:</strong> os
            dados financeiros e arquivos de perfil inseridos por você continuam pertencendo
            exclusivamente a você. Você concede ao operador apenas a permissão técnica necessária
            para armazenar, processar e exibir esses dados para o funcionamento da sua conta.
          </li>
          <li>
            <strong className="font-semibold text-foreground">Identidade do projeto:</strong> o uso
            da licença MIT no código-fonte não implica endosso oficial para instâncias mantidas por
            terceiros.
          </li>
        </ul>
      </LegalSection>

      <LegalSection
        id="disponibilidade-e-responsabilidade"
        number="7"
        title="Disponibilidade, alterações e limitação de responsabilidade"
      >
        <ul className="list-disc space-y-2.5 pl-5">
          <li>
            O Minha Carteira (em sua instância oficial gratuita em{" "}
            <code className="rounded bg-muted px-1.5 py-0.5 text-xs">
              https://minhacart.vercel.app/
            </code>
            ) é fornecido{" "}
            <strong className="font-semibold text-foreground">
              &ldquo;no estado em que se encontra&rdquo; (as is)
            </strong>
            , sem garantia de disponibilidade ininterrupta, ausência absoluta de falhas ou
            adequação a um propósito específico.
          </li>
          <li>
            Podemos atualizar, modificar, suspender temporariamente ou descontinuar funcionalidades
            para manutenção, evolução técnica ou segurança, buscando comunicar mudanças relevantes
            com antecedência razoável.
          </li>
          <li>
            <strong className="font-semibold text-foreground">Decisões financeiras:</strong>{" "}
            cálculos de saldos, resumos mensais, alertas de orçamento, projeções de metas e
            lançamentos recorrentes são ferramentas de apoio baseadas exclusivamente nos dados
            inseridos por você. O responsável pelo projeto não se responsabiliza por decisões
            financeiras, atrasos de pagamento, perdas indiretas ou inconsistências decorrentes de
            dados informados incorretamente pelo usuário.
          </li>
          <li>
            Recomendamos que o usuário mantenha controle complementar de obrigações financeiras
            críticas e não utilize a plataforma como única fonte oficial para fins fiscais ou
            bancários.
          </li>
        </ul>
      </LegalSection>

      <LegalSection id="alteracoes-termos" number="8" title="Alterações destes Termos">
        <p>
          Estes Termos podem ser atualizados periodicamente para acompanhar novas funcionalidades
          ou requisitos legais. A versão vigente estará sempre disponível nesta página com a data
          da última atualização. O uso contínuo da plataforma após a publicação de alterações
          representa sua concordância com os novos termos.
        </p>
      </LegalSection>

      <LegalSection
        id="legislacao-e-contato"
        number="9"
        title="Legislação aplicável e contato"
      >
        <p>
          Estes Termos são regidos pelas leis da{" "}
          <strong className="font-semibold text-foreground">
            República Federativa do Brasil
          </strong>
          . Em caso de dúvidas, sugestões ou solicitações relacionadas a estes Termos ou à sua
          conta, entre em contato pelo e-mail{" "}
          <a
            href="mailto:empresarial.mateus25@gmail.com"
            className="font-medium text-[#015363] underline-offset-2 hover:underline dark:text-[#00C7C4]"
          >
            empresarial.mateus25@gmail.com
          </a>
          .
        </p>
      </LegalSection>
    </LegalDocumentLayout>
  );
}
