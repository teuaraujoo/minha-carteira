"use client";

import { useEffect, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { useCurrentUserQuery } from "@/hooks/use-app-queries";

export default function AdminLayout({ children }: { children: ReactNode }) {
  const router = useRouter();
  const { data: currentUser, isLoading } = useCurrentUserQuery();

  useEffect(() => {
    if (!isLoading && currentUser && currentUser.role !== "ADMIN") {
      router.replace("/");
    }
  }, [currentUser, isLoading, router]);

  if (isLoading || !currentUser || currentUser.role !== "ADMIN") {
    return (
      <div className="space-y-4" aria-busy="true" aria-label="Verificando permissão administrativa">
        <div className="h-8 w-56 animate-pulse rounded-lg bg-muted" />
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 4 }, (_, index) => (
            <div key={index} className="h-28 animate-pulse rounded-xl bg-muted" />
          ))}
        </div>
        <div className="h-64 animate-pulse rounded-xl bg-muted" />
      </div>
    );
  }

  return <>{children}</>;
}
