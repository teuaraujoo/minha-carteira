import { AppLoadingScreen } from "@/components/ui/app-loading-screen";

export default function RootLoading() {
  return (
    <AppLoadingScreen
      variant="fullscreen"
      message="Carregando aplicação..."
    />
  );
}
