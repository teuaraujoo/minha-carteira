# Design Técnico Frontend — Acesso para Convidados

## 1. Arquivos Impactados

1. **`frontend/app/login/page.tsx`:**
   - Receber `searchParams: Promise<{ email?: string | string[] }>` no Server Component (padrão Next.js 16 App Router);
   - Extrair e normalizar `initialEmail` (primeira string não vazia, `trim()`, máximo 255 caracteres) e repassar via `<SmokeLogin defaultTheme="light" initialEmail={initialEmail} />`.

2. **`frontend/components/ui/smoke-login.tsx`:**
   - Adicionar prop opcional `initialEmail?: string` em `SmokeLoginProps`;
   - Inicializar `defaultValues.email` do `useForm` com `initialEmail ?? ""`;
   - Manter estado estruturado `accessRestriction: { title: string; message: string } | null` (limpo ao tentar novamente ou editar o fluxo);
   - No `catch` de `submitForm` para `error instanceof ApiClientError && error.status === 403 && step === "email"`:
     - Checar `details.reason === "ACCOUNT_INACTIVE"` primeiro (fluxo existente para `/reactivate-account`);
     - Checar `details.reason === "INVITE_ONLY"` → preencher `accessRestriction` com título `"Apenas convidados"` e `error.message`;
     - Checar `details.reason === "INVITE_EXPIRED"` → preencher `accessRestriction` com título `"Convite expirado"` e `error.message`;
   - Renderizar `accessRestriction` como bloco de alerta acessível (`role="alert"`) com ícone `Lock` / `Clock` (Lucide), contraste adequado em tema claro e escuro, e layout limpo sem quebra em `360px`.

3. **`frontend/components/ui/smoke-register.tsx`:**
   - Conferir tratamento de `ApiClientError` `403` no submit de cadastro para garantir que `error.message` (em `INVITE_ONLY` / `INVITE_EXPIRED`) seja exibida claramente ao usuário.
