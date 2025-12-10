import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Progress } from "@/components/ui/progress";
import { 
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { useQuery } from "@tanstack/react-query";
import { 
  Plane,
  Briefcase,
  Building2,
  Heart,
  TrendingUp,
  Clock,
  DollarSign,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Info,
  Globe,
  Users,
  GraduationCap,
  Laptop,
  Palmtree,
  Landmark,
  ExternalLink
} from "lucide-react";

interface VisaType {
  name: string;
  duration: string;
  requirements: string[];
  investmentRequired?: string;
  incomeRequired?: string;
  ageRequirement?: string;
  pathToResidency: boolean;
  pathToCitizenship: boolean;
  processingTime: string;
}

interface CountryVisaData {
  country: string;
  touristVisaFree: string[];
  touristVisaOnArrival: string[];
  touristStayLength: string;
  visaTypes: {
    tourist?: VisaType;
    digitalNomad?: VisaType;
    skilledWorker?: VisaType;
    unskilledWorker?: VisaType;
    retiree?: VisaType;
    investor?: VisaType;
    entrepreneur?: VisaType;
  };
  welcomeScore: number;
  scoreBreakdown: {
    touristEase: number;
    nomadFriendly: number;
    investorFriendly: number;
    retireeFriendly: number;
    pathToResidency: number;
  };
  highlights: string[];
  warnings: string[];
  officialSource: string;
  lastUpdated: string;
}

interface ConvenienceOfEntryProps {
  cityName: string;
  country?: string;
}

const VISA_TYPE_ICONS: Record<string, React.ReactNode> = {
  tourist: <Plane className="w-4 h-4" />,
  digitalNomad: <Laptop className="w-4 h-4" />,
  skilledWorker: <Briefcase className="w-4 h-4" />,
  unskilledWorker: <Users className="w-4 h-4" />,
  retiree: <Palmtree className="w-4 h-4" />,
  investor: <TrendingUp className="w-4 h-4" />,
  entrepreneur: <Building2 className="w-4 h-4" />,
};

const VISA_TYPE_LABELS: Record<string, string> = {
  tourist: "Tourist",
  digitalNomad: "Digital Nomad",
  skilledWorker: "Skilled Worker",
  unskilledWorker: "Unskilled Worker",
  retiree: "Retiree",
  investor: "Investor",
  entrepreneur: "Entrepreneur",
};

const SCORE_LABELS: Record<string, string> = {
  touristEase: "Tourist Access",
  nomadFriendly: "Digital Nomad",
  investorFriendly: "Investor",
  retireeFriendly: "Retiree",
  pathToResidency: "Path to Residency",
};

const SCORE_ICONS: Record<string, React.ReactNode> = {
  touristEase: <Plane className="w-3 h-3" />,
  nomadFriendly: <Laptop className="w-3 h-3" />,
  investorFriendly: <TrendingUp className="w-3 h-3" />,
  retireeFriendly: <Palmtree className="w-3 h-3" />,
  pathToResidency: <Landmark className="w-3 h-3" />,
};

function getScoreColor(score: number): string {
  if (score >= 80) return "text-green-600 dark:text-green-400";
  if (score >= 60) return "text-yellow-600 dark:text-yellow-400";
  if (score >= 40) return "text-orange-600 dark:text-orange-400";
  return "text-red-600 dark:text-red-400";
}

function getScoreLabel(score: number): string {
  if (score >= 90) return "Excellent";
  if (score >= 75) return "Very Good";
  if (score >= 60) return "Good";
  if (score >= 40) return "Moderate";
  if (score >= 25) return "Restrictive";
  return "Very Restrictive";
}

function getProgressColor(score: number): string {
  if (score >= 80) return "bg-green-500";
  if (score >= 60) return "bg-yellow-500";
  if (score >= 40) return "bg-orange-500";
  return "bg-red-500";
}

export default function ConvenienceOfEntry({ cityName, country }: ConvenienceOfEntryProps) {
  const { data: visaData, isLoading, error } = useQuery<CountryVisaData>({
    queryKey: ['/api/visa', cityName, country],
    queryFn: async () => {
      const params = new URLSearchParams();
      if (country) params.set('country', country);
      const url = `/api/visa/${encodeURIComponent(cityName)}${params.toString() ? '?' + params.toString() : ''}`;
      const res = await fetch(url);
      if (!res.ok) {
        if (res.status === 404) return null;
        throw new Error('Failed to fetch visa data');
      }
      return res.json();
    },
  });

  if (isLoading) {
    return (
      <Card data-testid="convenience-of-entry">
        <CardHeader>
          <CardTitle className="text-lg">Convenience of Entry</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {[1, 2, 3, 4].map(i => (
            <Skeleton key={i} className="h-12 w-full" />
          ))}
        </CardContent>
      </Card>
    );
  }

  if (error || !visaData) {
    return (
      <Card data-testid="convenience-of-entry">
        <CardHeader>
          <CardTitle className="text-lg">Convenience of Entry</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex items-center gap-2 text-muted-foreground">
            <Info className="w-4 h-4" />
            <span>Visa data not available for this location</span>
          </div>
        </CardContent>
      </Card>
    );
  }

  const visaTypes = Object.entries(visaData.visaTypes).filter(([_, v]) => v !== undefined);

  return (
    <Card data-testid="convenience-of-entry">
      <CardHeader>
        <div className="flex flex-wrap justify-between items-start gap-4">
          <div>
            <CardTitle className="text-lg flex items-center gap-2">
              <Globe className="w-5 h-5" />
              Convenience of Entry
            </CardTitle>
            <p className="text-sm text-muted-foreground mt-1">
              Immigration & visa options for {visaData.country}
            </p>
          </div>
          
          <div className="text-right">
            <div className={`text-3xl font-bold ${getScoreColor(visaData.welcomeScore)}`} data-testid="welcome-score">
              {visaData.welcomeScore}
            </div>
            <Badge variant={visaData.welcomeScore >= 70 ? "default" : "secondary"}>
              {getScoreLabel(visaData.welcomeScore)}
            </Badge>
          </div>
        </div>

        {visaData.scoreBreakdown && (
          <div className="mt-4 grid grid-cols-5 gap-2" data-testid="score-breakdown">
            {Object.entries(visaData.scoreBreakdown).map(([key, score]) => (
              <div key={key} className="text-center" data-testid={`score-${key}`}>
                <div className="flex justify-center mb-1 text-muted-foreground">
                  {SCORE_ICONS[key]}
                </div>
                <div className={`text-sm font-semibold ${getScoreColor(score ?? 0)}`}>
                  {score ?? 0}
                </div>
                <div className="text-[10px] text-muted-foreground leading-tight">
                  {SCORE_LABELS[key] || key}
                </div>
              </div>
            ))}
          </div>
        )}

        {visaData.highlights && visaData.highlights.length > 0 && (
          <div className="mt-4 flex flex-wrap gap-1">
            {visaData.highlights.map((highlight, i) => (
              <Badge key={i} variant="outline" className="text-xs">
                <CheckCircle2 className="w-3 h-3 mr-1 text-green-500" />
                {highlight}
              </Badge>
            ))}
          </div>
        )}

        {visaData.warnings && visaData.warnings.length > 0 && (
          <div className="mt-2 flex flex-wrap gap-1">
            {visaData.warnings.slice(0, 2).map((warning, i) => (
              <Badge key={i} variant="outline" className="text-xs border-amber-500/30">
                <AlertTriangle className="w-3 h-3 mr-1 text-amber-500" />
                {warning}
              </Badge>
            ))}
          </div>
        )}
      </CardHeader>

      <CardContent>
        <div className="mb-4 p-3 bg-muted/50 rounded-lg">
          <div className="flex items-center gap-2 mb-2">
            <Plane className="w-4 h-4 text-primary" />
            <span className="font-medium text-sm">Tourist Entry</span>
          </div>
          <p className="text-sm text-muted-foreground">{visaData.touristStayLength || "Contact embassy for details"}</p>
          {visaData.touristVisaFree && visaData.touristVisaFree.length > 0 && (
            <p className="text-xs text-muted-foreground mt-1">
              Visa-free: {visaData.touristVisaFree.slice(0, 5).join(", ")}
              {visaData.touristVisaFree.length > 5 && ` +${visaData.touristVisaFree.length - 5} more`}
            </p>
          )}
        </div>

        <Accordion type="multiple" className="w-full">
          {visaTypes.map(([type, visa]) => {
            if (!visa) return null;
            return (
              <AccordionItem key={type} value={type} data-testid={`visa-type-${type}`}>
                <AccordionTrigger className="hover:no-underline">
                  <div className="flex items-center gap-3 text-left">
                    <div className="text-muted-foreground">
                      {VISA_TYPE_ICONS[type]}
                    </div>
                    <div>
                      <div className="font-medium text-sm">{VISA_TYPE_LABELS[type]}</div>
                      <div className="text-xs text-muted-foreground">{visa.name}</div>
                    </div>
                  </div>
                </AccordionTrigger>
                <AccordionContent>
                  <div className="space-y-3 pt-2">
                    <div className="grid grid-cols-2 gap-3 text-sm">
                      <div className="flex items-center gap-2">
                        <Clock className="w-4 h-4 text-muted-foreground" />
                        <div>
                          <div className="text-xs text-muted-foreground">Duration</div>
                          <div className="font-medium">{visa.duration}</div>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <Clock className="w-4 h-4 text-muted-foreground" />
                        <div>
                          <div className="text-xs text-muted-foreground">Processing</div>
                          <div className="font-medium">{visa.processingTime}</div>
                        </div>
                      </div>
                    </div>

                    {(visa.investmentRequired || visa.incomeRequired) && (
                      <div className="flex items-start gap-2 text-sm">
                        <DollarSign className="w-4 h-4 text-muted-foreground mt-0.5" />
                        <div>
                          <div className="text-xs text-muted-foreground">Financial Requirement</div>
                          <div className="font-medium">
                            {visa.investmentRequired || visa.incomeRequired}
                          </div>
                        </div>
                      </div>
                    )}

                    {visa.ageRequirement && (
                      <div className="flex items-center gap-2 text-sm">
                        <Users className="w-4 h-4 text-muted-foreground" />
                        <div>
                          <div className="text-xs text-muted-foreground">Age Requirement</div>
                          <div className="font-medium">{visa.ageRequirement}</div>
                        </div>
                      </div>
                    )}

                    <div className="flex gap-2">
                      {visa.pathToResidency ? (
                        <Badge variant="outline" className="text-xs border-green-500/30">
                          <CheckCircle2 className="w-3 h-3 mr-1 text-green-500" />
                          Path to Residency
                        </Badge>
                      ) : (
                        <Badge variant="outline" className="text-xs border-red-500/30">
                          <XCircle className="w-3 h-3 mr-1 text-red-500" />
                          No Residency Path
                        </Badge>
                      )}
                      {visa.pathToCitizenship ? (
                        <Badge variant="outline" className="text-xs border-green-500/30">
                          <CheckCircle2 className="w-3 h-3 mr-1 text-green-500" />
                          Path to Citizenship
                        </Badge>
                      ) : (
                        <Badge variant="outline" className="text-xs border-red-500/30">
                          <XCircle className="w-3 h-3 mr-1 text-red-500" />
                          No Citizenship Path
                        </Badge>
                      )}
                    </div>

                    <div className="text-xs text-muted-foreground">
                      <div className="font-medium mb-1">Requirements:</div>
                      <ul className="list-disc list-inside space-y-0.5">
                        {visa.requirements.map((req, i) => (
                          <li key={i}>{req}</li>
                        ))}
                      </ul>
                    </div>
                  </div>
                </AccordionContent>
              </AccordionItem>
            );
          })}
        </Accordion>

        <div className="mt-4 pt-3 border-t text-xs text-muted-foreground flex items-center justify-between">
          <span>Source: {visaData.officialSource}</span>
          <span>Updated: {visaData.lastUpdated}</span>
        </div>
      </CardContent>
    </Card>
  );
}
