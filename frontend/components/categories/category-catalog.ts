import {
  ArrowLeftRight,
  Baby,
  Bike,
  BookOpen,
  Briefcase,
  Bus,
  Car,
  Coffee,
  Coins,
  CreditCard,
  Droplets,
  Dumbbell,
  Film,
  Flame,
  Fuel,
  Gamepad2,
  Gift,
  GraduationCap,
  Heart,
  HeartPulse,
  Home,
  Landmark,
  Laptop,
  Layers,
  Music,
  PawPrint,
  PiggyBank,
  Pill,
  Pizza,
  Plane,
  Receipt,
  Repeat,
  RotateCcw,
  Scissors,
  ShieldCheck,
  Shirt,
  ShoppingBag,
  ShoppingCart,
  Smartphone,
  Sparkles,
  Stethoscope,
  Tag,
  TrendingUp,
  Utensils,
  Wallet,
  Wifi,
  Wine,
  Wrench,
  Zap,
  type LucideIcon,
} from "lucide-react";

export type CategoryStatus = "ACTIVE" | "INACTIVE";

export interface CategoryIconMeta {
  key: string;
  label: string;
  icon: LucideIcon;
}

export const CATEGORY_ICON_OPTIONS: readonly CategoryIconMeta[] = [
  { key: "tag", label: "Etiqueta", icon: Tag },
  { key: "utensils", label: "Alimentação", icon: Utensils },
  { key: "shopping-cart", label: "Supermercado", icon: ShoppingCart },
  { key: "pizza", label: "Delivery / Restaurante", icon: Pizza },
  { key: "coffee", label: "Café / Lanches", icon: Coffee },
  { key: "wine", label: "Bares / Bebidas", icon: Wine },
  { key: "home", label: "Moradia", icon: Home },
  { key: "zap", label: "Energia / Utilidades", icon: Zap },
  { key: "droplets", label: "Água", icon: Droplets },
  { key: "flame", label: "Gás", icon: Flame },
  { key: "wifi", label: "Internet", icon: Wifi },
  { key: "smartphone", label: "Celular / Telefonia", icon: Smartphone },
  { key: "car", label: "Transporte", icon: Car },
  { key: "bus", label: "Transporte público", icon: Bus },
  { key: "fuel", label: "Combustível", icon: Fuel },
  { key: "bike", label: "Bicicleta", icon: Bike },
  { key: "plane", label: "Viagens", icon: Plane },
  { key: "heart-pulse", label: "Saúde", icon: HeartPulse },
  { key: "stethoscope", label: "Consultas médicas", icon: Stethoscope },
  { key: "pill", label: "Farmácia", icon: Pill },
  { key: "dumbbell", label: "Academia / Esportes", icon: Dumbbell },
  { key: "gamepad-2", label: "Lazer", icon: Gamepad2 },
  { key: "film", label: "Cinema / Streaming", icon: Film },
  { key: "music", label: "Música / Shows", icon: Music },
  { key: "book-open", label: "Livros / Leitura", icon: BookOpen },
  { key: "graduation-cap", label: "Educação", icon: GraduationCap },
  { key: "laptop", label: "Tecnologia", icon: Laptop },
  { key: "repeat", label: "Assinaturas", icon: Repeat },
  { key: "briefcase", label: "Salário / Trabalho", icon: Briefcase },
  { key: "coins", label: "Renda extra", icon: Coins },
  { key: "wallet", label: "Carteira / Dinheiro", icon: Wallet },
  { key: "credit-card", label: "Cartão de crédito", icon: CreditCard },
  { key: "landmark", label: "Banco / Impostos", icon: Landmark },
  { key: "piggy-bank", label: "Poupança", icon: PiggyBank },
  { key: "trending-up", label: "Investimentos", icon: TrendingUp },
  { key: "receipt", label: "Tarifas / Contas", icon: Receipt },
  { key: "arrow-left-right", label: "Transferências", icon: ArrowLeftRight },
  { key: "rotate-ccw", label: "Reembolsos", icon: RotateCcw },
  { key: "shield-check", label: "Seguros", icon: ShieldCheck },
  { key: "shopping-bag", label: "Compras", icon: ShoppingBag },
  { key: "shirt", label: "Vestuário", icon: Shirt },
  { key: "scissors", label: "Beleza / Cuidados", icon: Scissors },
  { key: "gift", label: "Presentes", icon: Gift },
  { key: "heart", label: "Doações / Família", icon: Heart },
  { key: "baby", label: "Filhos", icon: Baby },
  { key: "paw-print", label: "Pets", icon: PawPrint },
  { key: "wrench", label: "Serviços", icon: Wrench },
  { key: "sparkles", label: "Metas / Sonhos", icon: Sparkles },
  { key: "layers", label: "Outros", icon: Layers },
] as const;

const ICON_BY_KEY = new Map<string, LucideIcon>(
  CATEGORY_ICON_OPTIONS.map((item) => [item.key, item.icon]),
);

export const CATEGORY_STATUS_META: Record<
  CategoryStatus,
  { label: string; badgeVariant: "success" | "muted" }
> = {
  ACTIVE: {
    label: "Ativa",
    badgeVariant: "success",
  },
  INACTIVE: {
    label: "Inativa",
    badgeVariant: "muted",
  },
};

/**
 * Resolve o componente de ícone Lucide a partir da chave salva na categoria.
 */
export function resolveCategoryIconByKey(iconKey?: string | null): LucideIcon {
  if (!iconKey) return Tag;
  return ICON_BY_KEY.get(iconKey.trim().toLowerCase()) ?? Tag;
}
