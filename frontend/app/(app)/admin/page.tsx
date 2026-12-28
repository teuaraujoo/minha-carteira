"use client";

import { ShieldCheck } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export default function AdminOverviewPlaceholderPage() {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <ShieldCheck className="size-5 text-primary" aria-hidden="true" />
          Painel Administrativo
        </CardTitle>
        <CardDescription>
          Ambiente administrativo protegido pronto para os módulos operacionais.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <p className="text-sm text-muted-foreground">
          A visão geral operacional completa será implementada no próximo bloco.
        </p>
      </CardContent>
    </Card>
  );
}
