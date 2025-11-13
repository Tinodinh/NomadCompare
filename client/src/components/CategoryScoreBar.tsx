import { Progress } from "@/components/ui/progress";

interface CategoryScoreBarProps {
  category: string;
  score: number;
  showValue?: boolean;
}

export default function CategoryScoreBar({ category, score, showValue = true }: CategoryScoreBarProps) {
  const getScoreColor = (score: number) => {
    if (score >= 70) return "bg-green-600";
    if (score >= 40) return "bg-yellow-600";
    return "bg-red-600";
  };

  return (
    <div className="space-y-1" data-testid={`category-score-${category.toLowerCase()}`}>
      <div className="flex justify-between items-center">
        <span className="text-sm font-medium text-foreground">{category}</span>
        {showValue && (
          <span className="text-sm font-semibold text-muted-foreground">{score.toFixed(1)}</span>
        )}
      </div>
      <div className="relative h-2 bg-muted rounded-full overflow-hidden">
        <div
          className={`absolute top-0 left-0 h-full transition-all duration-500 ${getScoreColor(score)}`}
          style={{ width: `${score}%` }}
        />
      </div>
    </div>
  );
}
