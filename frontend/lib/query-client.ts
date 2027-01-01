"use client";

import { QueryClient } from "@tanstack/react-query";
import { ApiClientError } from "@/services/api-client";

let browserQueryClient: QueryClient | null = null;

function createAppQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        // Mantém dados pessoais em cache até que uma mutação invalide as chaves afetadas.
        staleTime: Number.POSITIVE_INFINITY,
        gcTime: 30 * 60_000,
        refetchOnWindowFocus: false,
        refetchOnReconnect: false,
        retry: (failureCount, error) => {
          if (
            error instanceof ApiClientError &&
            error.status >= 400 &&
            error.status < 500
          ) {
            return false;
          }
          return failureCount < 1;
        },
      },
      mutations: {
        retry: false,
      },
    },
  });
}

export function getBrowserQueryClient(): QueryClient {
  if (typeof window === "undefined") {
    return createAppQueryClient();
  }
  if (!browserQueryClient) {
    browserQueryClient = createAppQueryClient();
  }
  return browserQueryClient;
}

/** Limpa todo o cache do React Query ao encerrar sessão ou detectar 401 definitivo. */
export function clearAppQueryCache(): void {
  if (browserQueryClient) {
    browserQueryClient.clear();
  }
}
