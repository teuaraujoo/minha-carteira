import { QueryClient } from "@tanstack/react-query";

/**
 * Cria um QueryClient isolado por requisição no servidor para pré-carregar
 * dados em Server Components e hidratar o TanStack Query no cliente sem
 * compartilhar cache entre usuários diferentes.
 */
export function createServerQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 60_000,
        retry: false,
      },
    },
  });
}

/**
 * Executa pré-carregamento em melhor esforço no servidor: falhas transitórias ou
 * timeout não quebram a renderização SSR e permitem fallback automático no cliente.
 */
export async function safePrefetchQuery<TData>(
  queryClient: QueryClient,
  queryKey: readonly unknown[],
  queryFn: () => Promise<TData>,
): Promise<void> {
  try {
    await queryClient.prefetchQuery({
      queryKey,
      queryFn,
    });
  } catch {
    // Falhas na pré-carga SSR são absorvidas; o cliente reexecuta a query normalmente.
  }
}
