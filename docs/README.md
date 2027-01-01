# Documentação — Minha Carteira

Escolha abaixo o guia conforme o que você está fazendo. Se tiver uma dúvida rápida, comece pelo [FAQ](FAQ.md).

## Usando a plataforma e documentos jurídicos

| Guia | Leia quando |
| :--- | :--- |
| [Perguntas Frequentes (FAQ)](FAQ.md) | Você tem uma dúvida rápida sobre custos, privacidade, PWA no celular, grupos ou funcionamento geral |
| [Política de Privacidade](PRIVACY.md) | Você quer saber quais dados são tratados, quais cookies são usados, como funciona o expurgo de 30 dias e seus direitos na LGPD |
| [Termos e Condições de Uso](TERMS.md) | Você quer conhecer as regras de uso, limitações de responsabilidade e licença da plataforma |
| [Política de Segurança](../SECURITY.md) | Você quer entender o modelo de segurança ou reportar uma vulnerabilidade de forma privada |

## Hospedando e configurando (Self-Hosting)

| Guia | Leia quando |
| :--- | :--- |
| [Self-Hosting e Deploy](SELF_HOSTING.md) | Você quer subir sua própria instância (PostgreSQL/Neon, Render, Vercel, Cloudflare R2, Resend, Google OAuth e cron externo de `/health`) |
| [Seed e reset de homologação](config/database/banco-seed-reset.md) | Você precisa popular ou limpar dados de demonstração em ambiente local ou de homologação |
| [`backend/.env.example`](../backend/.env.example) | Você quer consultar todas as variáveis de ambiente aceitas pela API |
| [`frontend/.env.example`](../frontend/.env.example) | Você quer consultar as variáveis de ambiente do frontend Next.js |

## Desenvolvendo e contribuindo

| Guia | Leia quando |
| :--- | :--- |
| [Guia de Contribuição](../CONTRIBUTING.md) | Antes de abrir seu primeiro Pull Request: setup com Yarn 4, convenções, migrations e validações |
| [Arquitetura do Sistema](ARCHITECTURE.md) | Você quer o mapa completo do monorepo, camadas do backend, proxy same-origin, cache no cliente e schedulers |
| [Guia da API REST e OpenAPI](API.md) | Você vai consumir ou alterar endpoints `/api/v1/*`, cookies, CSRF ou a documentação OpenAPI 3.1 (123 operações) |
| [Código de Conduta](../CODE_OF_CONDUCT.md) | Você quer conhecer as diretrizes de convivência da comunidade |
| [Especificação geral do produto](Gerenciador%20de%20Finan%C3%A7as%20-%20Minha%20Carteira.md) | Você precisa consultar o documento histórico completo de domínio e requisitos do projeto |
| [Specs por módulo (Backend)](../backend/.specs/README.md) | Você quer consultar requisitos, design e tarefas de cada feature implementada |
