import { Apple, Bean, Beef, Droplets, Fish, Leaf, Wheat } from "lucide-react";
import type { MibanNutrientIcon } from "@shared/miban-nutrition-collections";

const NUTRIENT_ICONS = {
  protein: Beef,
  fat: Fish,
  carbs: Wheat,
  vitamins: Apple,
  minerals: Leaf,
  water: Droplets,
  fiber: Bean,
} satisfies Record<MibanNutrientIcon, typeof Beef>;

export function NutrientIcon({
  icon,
  size = 20,
  strokeWidth = 1.7,
}: {
  icon: MibanNutrientIcon;
  size?: number;
  strokeWidth?: number;
}) {
  const Icon = NUTRIENT_ICONS[icon];
  return <Icon size={size} strokeWidth={strokeWidth} aria-hidden="true" />;
}
