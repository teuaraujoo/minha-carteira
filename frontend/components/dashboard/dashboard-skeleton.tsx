import { Card, CardContent, CardHeader } from "@/components/ui/card";

function SkeletonBar({ className }: { className: string }) {
  return (
    <div
      className={`animate-pulse rounded-md bg-muted ${className}`}
      aria-hidden="true"
    />
  );
}

export function DashboardSkeleton() {
  return (
    <div
      aria-busy="true"
      aria-label="Carregando dashboard financeiro"
      className="space-y-6"
    >
      {/* 4 KPIs */}
      <div className="grid grid-cols-1 gap-4 @[640px]:grid-cols-2 @[1024px]:grid-cols-4">
        {[0, 1, 2, 3].map((index) => (
          <Card key={index} size="sm">
            <CardContent className="space-y-3">
              <div className="flex items-center justify-between">
                <SkeletonBar className="h-3.5 w-28" />
                <SkeletonBar className="size-8 rounded-lg" />
              </div>
              <SkeletonBar className="h-7 w-40" />
              <SkeletonBar className="h-4 w-32" />
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Linha analítica: Fluxo Mensal (8 cols) + Saldo por Conta (4 cols) */}
      <div className="grid grid-cols-1 gap-6 @[960px]:grid-cols-12">
        <Card className="@[960px]:col-span-8">
          <CardHeader className="space-y-2">
            <SkeletonBar className="h-5 w-36" />
            <SkeletonBar className="h-4 w-64" />
          </CardHeader>
          <CardContent>
            <SkeletonBar className="h-[240px] w-full rounded-xl sm:h-[270px]" />
          </CardContent>
        </Card>

        <Card className="@[960px]:col-span-4">
          <CardHeader className="space-y-2">
            <SkeletonBar className="h-5 w-36" />
            <SkeletonBar className="h-4 w-44" />
          </CardHeader>
          <CardContent className="space-y-3">
            {[0, 1, 2, 3].map((row) => (
              <div key={row} className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <SkeletonBar className="h-8 w-1.5 rounded-full" />
                  <div className="space-y-1.5">
                    <SkeletonBar className="h-4 w-28" />
                    <SkeletonBar className="h-3 w-20" />
                  </div>
                </div>
                <SkeletonBar className="h-4 w-20" />
              </div>
            ))}
          </CardContent>
        </Card>
      </div>

      {/* Linha operacional: Orçamentos (6 cols) + Compromissos Pendentes (6 cols) */}
      <div className="grid grid-cols-1 gap-6 @[960px]:grid-cols-12">
        {[0, 1].map((col) => (
          <Card key={col} className="@[960px]:col-span-6">
            <CardHeader className="space-y-2">
              <SkeletonBar className="h-5 w-44" />
              <SkeletonBar className="h-4 w-56" />
            </CardHeader>
            <CardContent className="space-y-3">
              <SkeletonBar className="h-12 w-full rounded-xl" />
              {[0, 1, 2].map((row) => (
                <SkeletonBar key={row} className="h-10 w-full rounded-lg" />
              ))}
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Últimas Movimentações */}
      <Card>
        <CardHeader className="space-y-2">
          <SkeletonBar className="h-5 w-48" />
          <SkeletonBar className="h-4 w-64" />
        </CardHeader>
        <CardContent className="space-y-3">
          {[0, 1, 2, 3].map((row) => (
            <SkeletonBar key={row} className="h-11 w-full rounded-lg" />
          ))}
        </CardContent>
      </Card>
    </div>
  );
}
