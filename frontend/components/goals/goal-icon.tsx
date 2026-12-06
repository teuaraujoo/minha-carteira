"use client";

import {
  Car,
  GraduationCap,
  Heart,
  Home,
  Laptop,
  PiggyBank,
  Plane,
  ShieldCheck,
  Sparkles,
  Target,
} from "lucide-react";

export function GoalIcon({
  name,
  className,
}: {
  name: string | null;
  className?: string;
}) {
  switch (name) {
    case "piggy-bank":
      return <PiggyBank className={className} />;
    case "shield-check":
      return <ShieldCheck className={className} />;
    case "plane":
      return <Plane className={className} />;
    case "home":
      return <Home className={className} />;
    case "car":
      return <Car className={className} />;
    case "laptop":
      return <Laptop className={className} />;
    case "graduation-cap":
      return <GraduationCap className={className} />;
    case "heart":
      return <Heart className={className} />;
    case "sparkles":
      return <Sparkles className={className} />;
    default:
      return <Target className={className} />;
  }
}
