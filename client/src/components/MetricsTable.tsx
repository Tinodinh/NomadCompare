import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { DetailedMetric } from "@shared/schema";

interface MetricsTableProps {
  metrics: DetailedMetric[];
  title?: string;
}

export default function MetricsTable({ metrics, title = "Detailed Metrics" }: MetricsTableProps) {
  const groupedMetrics = metrics.reduce((acc, metric) => {
    const category = metric.category || "Other";
    if (!acc[category]) {
      acc[category] = [];
    }
    acc[category].push(metric);
    return acc;
  }, {} as Record<string, DetailedMetric[]>);

  return (
    <Card data-testid="metrics-table">
      <CardHeader>
        <CardTitle>{title}</CardTitle>
      </CardHeader>
      <CardContent>
        <div className="space-y-6">
          {Object.entries(groupedMetrics).map(([category, categoryMetrics]) => (
            <div key={category}>
              <h3 className="text-sm font-semibold mb-2 text-muted-foreground uppercase">
                {category}
              </h3>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Metric</TableHead>
                    <TableHead className="text-right">Value</TableHead>
                    <TableHead className="text-right">Source</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {categoryMetrics.map((metric) => (
                    <TableRow key={metric.id}>
                      <TableCell className="font-medium">{metric.metricName}</TableCell>
                      <TableCell className="text-right">
                        {metric.metricValue?.toFixed(2)} {metric.metricUnit}
                      </TableCell>
                      <TableCell className="text-right text-muted-foreground text-sm">
                        {metric.source}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}
