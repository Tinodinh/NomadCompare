import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Users, Plane, Briefcase, Home, User } from "lucide-react";

interface VisitorBreakdown {
  tourists: number;
  digitalNomads: number;
  retirees: number;
  longTermVisitors: number;
  other: number;
}

interface VisitorStatisticsProps {
  cityName: string;
  annualVisitors: number;
  residentPopulation: number;
  breakdown: VisitorBreakdown;
}

export default function VisitorStatistics({
  cityName,
  annualVisitors,
  residentPopulation,
  breakdown,
}: VisitorStatisticsProps) {
  const visitorToResidentRatio = (annualVisitors / residentPopulation).toFixed(2);
  
  const visitorTypes = [
    { 
      label: "Tourists", 
      count: breakdown.tourists, 
      icon: <Plane className="w-4 h-4" />,
      color: "bg-blue-600 text-white"
    },
    { 
      label: "Digital Nomads", 
      count: breakdown.digitalNomads, 
      icon: <Briefcase className="w-4 h-4" />,
      color: "bg-purple-600 text-white"
    },
    { 
      label: "Retirees", 
      count: breakdown.retirees, 
      icon: <Home className="w-4 h-4" />,
      color: "bg-orange-600 text-white"
    },
    { 
      label: "Long-term Visitors", 
      count: breakdown.longTermVisitors, 
      icon: <User className="w-4 h-4" />,
      color: "bg-green-600 text-white"
    },
    { 
      label: "Other", 
      count: breakdown.other, 
      icon: <Users className="w-4 h-4" />,
      color: "bg-gray-600 text-white"
    },
  ];

  const sortedTypes = [...visitorTypes].sort((a, b) => b.count - a.count);
  const maxCount = sortedTypes[0].count;

  const getPercentage = (count: number): number => {
    return (count / annualVisitors) * 100;
  };

  return (
    <Card data-testid="visitor-statistics">
      <CardHeader className="pb-3">
        <CardTitle className="text-lg">Annual Visitor Statistics</CardTitle>
        <div className="flex flex-wrap gap-3 mt-2">
          <div className="flex items-center gap-2">
            <span className="text-2xl font-bold text-primary">
              {(annualVisitors / 1000000).toFixed(1)}M
            </span>
            <span className="text-sm text-muted-foreground">visitors/year</span>
          </div>
          <Badge variant="outline" className="text-sm">
            Ratio: {visitorToResidentRatio}:1
          </Badge>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="space-y-3">
          {sortedTypes.map((type, index) => {
            const percentage = getPercentage(type.count);
            const barWidth = (type.count / maxCount) * 100;
            
            return (
              <div key={type.label} className="space-y-1">
                <div className="flex justify-between items-center">
                  <div className="flex items-center gap-2">
                    <div className={`p-1.5 rounded ${type.color}`}>
                      {type.icon}
                    </div>
                    <span className="text-sm font-medium">{type.label}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-semibold">
                      {(type.count / 1000).toFixed(0)}K
                    </span>
                    <span className="text-xs text-muted-foreground w-12 text-right">
                      {percentage.toFixed(1)}%
                    </span>
                  </div>
                </div>
                <div className="relative h-2 bg-muted rounded-full overflow-hidden">
                  <div
                    className={`absolute top-0 left-0 h-full transition-all duration-500 ${type.color}`}
                    style={{ width: `${barWidth}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>

        <div className="pt-3 border-t">
          <div className="grid grid-cols-2 gap-4 text-sm">
            <div>
              <p className="text-muted-foreground">Residents</p>
              <p className="text-lg font-semibold">
                {(residentPopulation / 1000000).toFixed(2)}M
              </p>
            </div>
            <div>
              <p className="text-muted-foreground">Total Visitors</p>
              <p className="text-lg font-semibold">
                {(annualVisitors / 1000000).toFixed(2)}M
              </p>
            </div>
          </div>
        </div>

        {sortedTypes[0].label === "Digital Nomads" && (
          <div className="mt-3 p-3 bg-purple-50 dark:bg-purple-950/20 border border-purple-200 dark:border-purple-800 rounded-lg">
            <p className="text-sm font-medium text-purple-900 dark:text-purple-100">
              🚀 Top Digital Nomad Destination
            </p>
            <p className="text-xs text-purple-700 dark:text-purple-300 mt-1">
              This city is attracting the highest influx of digital nomads
            </p>
          </div>
        )}

        {sortedTypes[0].label === "Retirees" && (
          <div className="mt-3 p-3 bg-orange-50 dark:bg-orange-950/20 border border-orange-200 dark:border-orange-800 rounded-lg">
            <p className="text-sm font-medium text-orange-900 dark:text-orange-100">
              🏡 Popular Retirement Destination
            </p>
            <p className="text-xs text-orange-700 dark:text-orange-300 mt-1">
              This city is attracting the highest influx of retirees
            </p>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
