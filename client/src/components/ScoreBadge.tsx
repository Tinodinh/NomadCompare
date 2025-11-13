import { Badge } from "@/components/ui/badge";

interface ScoreBadgeProps {
  score: number;
  size?: "sm" | "md" | "lg";
  showLabel?: boolean;
}

export default function ScoreBadge({ score, size = "md", showLabel = true }: ScoreBadgeProps) {
  const getScoreColor = (score: number) => {
    if (score >= 70) return "bg-green-600 text-white border-green-700";
    if (score >= 40) return "bg-yellow-600 text-white border-yellow-700";
    return "bg-red-600 text-white border-red-700";
  };

  const sizeClasses = {
    sm: "text-xs px-2 py-0.5",
    md: "text-sm px-3 py-1",
    lg: "text-lg px-4 py-1.5 font-semibold",
  };

  return (
    <Badge 
      className={`${getScoreColor(score)} ${sizeClasses[size]} border`}
      data-testid={`badge-score-${score}`}
    >
      {showLabel && <span className="mr-1">Score:</span>}
      {score.toFixed(1)}
    </Badge>
  );
}
