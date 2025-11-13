import { Card } from "@/components/ui/card";
import type { QualityMetrics } from "@shared/schema";
import { CATEGORY_LABELS } from "@shared/schema";

interface RadarChartProps {
  metrics: QualityMetrics | null;
  cityName: string;
  size?: "sm" | "md" | "lg";
}

export default function RadarChart({ metrics, cityName, size = "md" }: RadarChartProps) {
  if (!metrics) {
    return (
      <Card className="p-6">
        <p className="text-center text-muted-foreground">No data available</p>
      </Card>
    );
  }

  const categories = [
    { key: 'economic', value: metrics.economicScore ?? 0 },
    { key: 'housing', value: metrics.housingScore ?? 0 },
    { key: 'health', value: metrics.healthScore ?? 0 },
    { key: 'safety', value: metrics.safetyScore ?? 0 },
    { key: 'education', value: metrics.educationScore ?? 0 },
    { key: 'transportation', value: metrics.transportationScore ?? 0 },
    { key: 'environment', value: metrics.environmentScore ?? 0 },
    { key: 'culture', value: metrics.cultureScore ?? 0 },
    { key: 'governance', value: metrics.governanceScore ?? 0 },
    { key: 'infrastructure', value: metrics.infrastructureScore ?? 0 },
  ];

  const sizeMap = {
    sm: { width: 250, height: 250, radius: 90 },
    md: { width: 300, height: 300, radius: 110 },
    lg: { width: 400, height: 400, radius: 150 },
  };

  const { width, height, radius } = sizeMap[size];
  const centerX = width / 2;
  const centerY = height / 2;
  const numCategories = categories.length;
  const angleStep = (2 * Math.PI) / numCategories;

  const getPoint = (index: number, value: number) => {
    const angle = (index * angleStep) - (Math.PI / 2);
    const r = (value / 100) * radius;
    return {
      x: centerX + r * Math.cos(angle),
      y: centerY + r * Math.sin(angle),
    };
  };

  const gridLines = [25, 50, 75, 100];
  
  const dataPoints = categories.map((cat, i) => getPoint(i, cat.value));
  const pathData = dataPoints.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x} ${p.y}`).join(' ') + ' Z';

  return (
    <div className="flex flex-col items-center" data-testid="radar-chart">
      <svg width={width} height={height} className="overflow-visible">
        {gridLines.map((gridValue) => {
          const gridPoints = categories.map((_, i) => getPoint(i, gridValue));
          const gridPath = gridPoints.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x} ${p.y}`).join(' ') + ' Z';
          
          return (
            <path
              key={gridValue}
              d={gridPath}
              fill="none"
              stroke="hsl(var(--border))"
              strokeWidth="1"
              opacity="0.3"
            />
          );
        })}

        {categories.map((_, i) => {
          const point = getPoint(i, 100);
          return (
            <line
              key={i}
              x1={centerX}
              y1={centerY}
              x2={point.x}
              y2={point.y}
              stroke="hsl(var(--border))"
              strokeWidth="1"
              opacity="0.3"
            />
          );
        })}

        <path
          d={pathData}
          fill="hsl(var(--primary) / 0.2)"
          stroke="hsl(var(--primary))"
          strokeWidth="2"
        />

        {dataPoints.map((point, i) => (
          <circle
            key={i}
            cx={point.x}
            cy={point.y}
            r="4"
            fill="hsl(var(--primary))"
          />
        ))}

        {categories.map((cat, i) => {
          const labelPoint = getPoint(i, 115);
          const label = CATEGORY_LABELS[cat.key as keyof typeof CATEGORY_LABELS];
          
          return (
            <text
              key={i}
              x={labelPoint.x}
              y={labelPoint.y}
              textAnchor="middle"
              dominantBaseline="middle"
              className="text-xs font-medium fill-foreground"
            >
              {label}
            </text>
          );
        })}
      </svg>
    </div>
  );
}
