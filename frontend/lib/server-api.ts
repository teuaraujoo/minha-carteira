import { cookies } from "next/headers";

import type {
  ApiSuccessEnvelope,
  QueryParamValue,
} from "@/services/api-client";

const SERVER_FETCH_TIMEOUT_MS = 4500;

function getBackendBaseUrl(): string {
  return (
    process.env.BACKEND_INTERNAL_URL?.trim() ||
    process.env.NEXT_PUBLIC_API_URL?.trim() ||
    "http://localhost:8080"
  ).replace(/\/+$/, "");
}

function buildServerUrl(
  path: string,
  query?: Record<string, QueryParamValue>,
): string {
  const normalizedPath = path.startsWith("/") ? path : `/${path}`;
  const baseUrl = getBackendBaseUrl();
  if (!query) return `${baseUrl}${normalizedPath}`;

  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value === undefined || value === null || value === "") continue;
    params.set(key, String(value));
  }

  const serialized = params.toString();
  return serialized
    ? `${baseUrl}${normalizedPath}?${serialized}`
    : `${baseUrl}${normalizedPath}`;
}

/**
 * Executa chamadas GET autenticadas no servidor (Server Components) encaminhando
 * os cookies HttpOnly da requisição atual diretamente ao backend, sem cache estático.
 */
export async function serverApiGet<TData, TMeta = undefined>(
  path: string,
  query?: Record<string, QueryParamValue>,
): Promise<ApiSuccessEnvelope<TData, TMeta>> {
  const cookieStore = await cookies();
  const cookieHeader = cookieStore
    .getAll()
    .map((cookie) => `${cookie.name}=${cookie.value}`)
    .join("; ");

  const response = await fetch(buildServerUrl(path, query), {
    method: "GET",
    cache: "no-store",
    headers: cookieHeader ? { cookie: cookieHeader } : undefined,
    signal: AbortSignal.timeout(SERVER_FETCH_TIMEOUT_MS),
  });

  if (!response.ok) {
    throw new Error(`Falha na pré-carga SSR (${response.status}) em ${path}`);
  }

  const payload = (await response.json()) as { data: TData; meta?: TMeta };
  return {
    data: payload.data,
    meta: payload.meta as TMeta,
  };
}
