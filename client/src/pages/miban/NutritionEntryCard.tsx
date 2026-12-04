import { Link } from "wouter";
import { ArrowUpRight } from "lucide-react";
import { MIBAN_NUTRITION_PATH, getMibanNutrient } from "@shared/miban-nutrition-collections";
import "./NutritionSelection.css";

export function NutritionEntryCard() {
  const protein = getMibanNutrient("protein");
  if (!protein?.cardImage) return null;
  return (
    <Link
      href={`${MIBAN_NUTRITION_PATH}/protein`}
      className="nutrition-entry-card"
      data-testid="nutrition-entry-card"
      aria-label="查看蛋白质精选"
    >
      <img src={protein.cardImage} alt="鱼虾、牛肉、鸡肉、蛋奶、豆腐、杂豆与坚果的蛋白质食材静物" />
      <div className="nutrition-entry-shade" aria-hidden="true" />
      <div className="nutrition-entry-copy">
        <p className="nutrition-entry-kicker">人体七大营养 · 01</p>
        <h2>{protein.title}</h2>
        <p>{protein.short}</p>
        <span className="nutrition-entry-cta">
          查看蛋白质精选
          <ArrowUpRight size={15} aria-hidden="true" />
        </span>
      </div>
      <div className="nutrition-entry-index" aria-hidden="true">
        <span>PROTEIN</span>
        <strong>01</strong>
      </div>
    </Link>
  );
}
