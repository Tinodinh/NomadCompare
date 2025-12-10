export interface VisaType {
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

export interface CountryVisaData {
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

const VISA_DATA: Record<string, CountryVisaData> = {
  "Thailand": {
    country: "Thailand",
    touristVisaFree: ["USA", "UK", "Canada", "Australia", "Germany", "France", "Japan", "South Korea", "Singapore"],
    touristVisaOnArrival: ["China", "India", "Taiwan"],
    touristStayLength: "60 days visa-free (extendable to 90)",
    visaTypes: {
      tourist: {
        name: "Tourist Visa Exemption",
        duration: "60 days, extendable 30 days",
        requirements: ["Passport valid 6+ months", "Proof of onward travel", "Proof of funds"],
        pathToResidency: false,
        pathToCitizenship: false,
        processingTime: "On arrival"
      },
      digitalNomad: {
        name: "Destination Thailand Visa (DTV)",
        duration: "5 years, 180 days per entry",
        requirements: ["Remote work proof", "500,000 THB (~$13,600) savings", "Age 20+"],
        incomeRequired: "$13,600 bank balance",
        pathToResidency: false,
        pathToCitizenship: false,
        processingTime: "4-8 weeks"
      },
      skilledWorker: {
        name: "Non-Immigrant B Visa",
        duration: "1 year, renewable",
        requirements: ["Job offer from Thai company", "Work permit required", "Bachelor's degree preferred"],
        pathToResidency: true,
        pathToCitizenship: true,
        processingTime: "2-4 weeks"
      },
      retiree: {
        name: "Non-Immigrant O (Retirement)",
        duration: "1 year, renewable indefinitely",
        requirements: ["Age 50+", "800,000 THB (~$22,000) in Thai bank OR 65,000 THB/month income"],
        ageRequirement: "50+",
        investmentRequired: "$22,000 bank deposit",
        pathToResidency: true,
        pathToCitizenship: true,
        processingTime: "2-4 weeks"
      },
      investor: {
        name: "Long-Term Resident (LTR) Visa",
        duration: "10 years",
        requirements: ["High income professional OR wealthy global citizen", "$80,000+ annual income OR $1M+ assets"],
        investmentRequired: "$250,000+ in Thai investment (optional)",
        pathToResidency: true,
        pathToCitizenship: true,
        processingTime: "3-4 months"
      }
    },
    welcomeScore: 92,
    scoreBreakdown: {
      touristEase: 95,
      nomadFriendly: 95,
      investorFriendly: 85,
      retireeFriendly: 95,
      pathToResidency: 80
    },
    highlights: [
      "5-year digital nomad visa (DTV) launched 2024",
      "Very affordable retirement visa ($22k deposit)",
      "10-year LTR visa for high earners",
      "Visa-free for most Western countries"
    ],
    warnings: [
      "90-day reporting required for long stays",
      "Work permit needed for any paid work in Thailand",
      "Citizenship requires 5+ years and Thai language"
    ],
    officialSource: "Thai Ministry of Foreign Affairs",
    lastUpdated: "2024-12"
  },

  "United Arab Emirates": {
    country: "United Arab Emirates",
    touristVisaFree: ["USA", "UK", "EU countries", "Canada", "Australia", "Japan", "South Korea", "Singapore"],
    touristVisaOnArrival: ["China (Hainan)", "Russia"],
    touristStayLength: "30-90 days depending on nationality",
    visaTypes: {
      tourist: {
        name: "Tourist Visa",
        duration: "30-90 days",
        requirements: ["Valid passport", "Return ticket", "Hotel booking"],
        pathToResidency: false,
        pathToCitizenship: false,
        processingTime: "On arrival for most"
      },
      digitalNomad: {
        name: "Virtual Working Programme",
        duration: "1 year, renewable",
        requirements: ["$5,000/month income proof", "Health insurance", "Employment contract from foreign company"],
        incomeRequired: "$5,000/month",
        pathToResidency: false,
        pathToCitizenship: false,
        processingTime: "5-10 days"
      },
      skilledWorker: {
        name: "Employment Visa",
        duration: "2-3 years",
        requirements: ["Job offer from UAE company", "Degree attestation", "Medical fitness test"],
        pathToResidency: true,
        pathToCitizenship: false,
        processingTime: "2-4 weeks"
      },
      retiree: {
        name: "Retirement Visa (5-year)",
        duration: "5 years, renewable",
        requirements: ["Age 55+", "AED 1M property OR AED 1M savings OR AED 15k/month income"],
        ageRequirement: "55+",
        investmentRequired: "$272,000 (property or savings)",
        pathToResidency: true,
        pathToCitizenship: false,
        processingTime: "2-4 weeks"
      },
      investor: {
        name: "Golden Visa (10-year)",
        duration: "10 years",
        requirements: ["AED 2M+ property investment OR business investment"],
        investmentRequired: "$545,000 minimum",
        pathToResidency: true,
        pathToCitizenship: false,
        processingTime: "~3 months"
      },
      entrepreneur: {
        name: "Entrepreneur Golden Visa",
        duration: "5-10 years",
        requirements: ["Tech/innovation business", "AED 500k+ project value", "Incubator approval"],
        investmentRequired: "$136,000 project value",
        pathToResidency: true,
        pathToCitizenship: false,
        processingTime: "3-4 months"
      }
    },
    welcomeScore: 88,
    scoreBreakdown: {
      touristEase: 95,
      nomadFriendly: 85,
      investorFriendly: 95,
      retireeFriendly: 80,
      pathToResidency: 70
    },
    highlights: [
      "10-year Golden Visa for investors",
      "No income tax",
      "100% business ownership allowed",
      "Fast processing times"
    ],
    warnings: [
      "No path to citizenship (except rare cases)",
      "High cost of living",
      "Higher investment thresholds than some alternatives"
    ],
    officialSource: "UAE Government Portal (u.ae)",
    lastUpdated: "2024-12"
  },

  "Portugal": {
    country: "Portugal",
    touristVisaFree: ["USA", "UK", "Canada", "Australia", "EU/Schengen"],
    touristVisaOnArrival: [],
    touristStayLength: "90 days per 180-day period (Schengen)",
    visaTypes: {
      tourist: {
        name: "Schengen Tourist",
        duration: "90 days per 180 days",
        requirements: ["Valid passport", "Travel insurance", "Proof of accommodation"],
        pathToResidency: false,
        pathToCitizenship: false,
        processingTime: "Visa-free for many"
      },
      digitalNomad: {
        name: "D8 Digital Nomad Visa",
        duration: "2 years, renewable",
        requirements: ["€3,480/month income", "Remote work contract", "€10,000+ savings"],
        incomeRequired: "€3,480/month (~$3,800)",
        pathToResidency: true,
        pathToCitizenship: true,
        processingTime: "~6 months"
      },
      skilledWorker: {
        name: "Work Visa",
        duration: "1-2 years, renewable",
        requirements: ["Job offer from Portuguese employer", "Qualifications", "Labor market test"],
        pathToResidency: true,
        pathToCitizenship: true,
        processingTime: "2-3 months"
      },
      retiree: {
        name: "D7 Passive Income Visa",
        duration: "2 years, renewable",
        requirements: ["€8,460/year passive income", "Pension/dividends/rental income"],
        incomeRequired: "€705/month (~$770)",
        pathToResidency: true,
        pathToCitizenship: true,
        processingTime: "~9 months"
      },
      investor: {
        name: "Golden Visa",
        duration: "2 years, renewable",
        requirements: ["€250k-€500k investment fund/donation", "Real estate no longer qualifies"],
        investmentRequired: "€250,000 - €500,000",
        pathToResidency: true,
        pathToCitizenship: true,
        processingTime: "8-12 months"
      }
    },
    welcomeScore: 85,
    scoreBreakdown: {
      touristEase: 90,
      nomadFriendly: 85,
      investorFriendly: 75,
      retireeFriendly: 95,
      pathToResidency: 90
    },
    highlights: [
      "Excellent D7 retiree visa (only €705/month required)",
      "Path to EU citizenship in 5 years",
      "Schengen zone access",
      "English widely spoken"
    ],
    warnings: [
      "Real estate Golden Visa discontinued (2023)",
      "Long processing times (6-12 months)",
      "Proposed 10-year citizenship wait for Golden Visa (2025)"
    ],
    officialSource: "SEF / Portuguese Immigration",
    lastUpdated: "2024-12"
  },

  "Japan": {
    country: "Japan",
    touristVisaFree: ["USA", "UK", "Canada", "Australia", "EU countries", "South Korea", "Singapore"],
    touristVisaOnArrival: [],
    touristStayLength: "90 days visa-free",
    visaTypes: {
      tourist: {
        name: "Tourist Visa Waiver",
        duration: "90 days",
        requirements: ["Valid passport", "Return ticket", "Proof of funds"],
        pathToResidency: false,
        pathToCitizenship: false,
        processingTime: "Visa-free"
      },
      digitalNomad: {
        name: "Digital Nomad Visa",
        duration: "6 months (non-renewable)",
        requirements: ["¥10M/year income (~$68,000)", "¥10M insurance coverage", "From treaty country"],
        incomeRequired: "$68,000/year",
        pathToResidency: false,
        pathToCitizenship: false,
        processingTime: "2-4 weeks"
      },
      skilledWorker: {
        name: "Engineer/Specialist Visa",
        duration: "1-5 years",
        requirements: ["University degree OR 10 years experience", "Job offer", "¥200k+/month salary"],
        pathToResidency: true,
        pathToCitizenship: true,
        processingTime: "1-3 months"
      },
      investor: {
        name: "Business Manager Visa",
        duration: "1-5 years",
        requirements: ["¥5M investment (~$34,000) OR 2 employees", "Physical office in Japan"],
        investmentRequired: "$34,000 (increasing to $200,000 in 2025)",
        pathToResidency: true,
        pathToCitizenship: true,
        processingTime: "1-3 months"
      },
      entrepreneur: {
        name: "Startup Visa",
        duration: "6 months - 2 years",
        requirements: ["Business plan", "Municipal approval", "Innovative sector"],
        pathToResidency: true,
        pathToCitizenship: true,
        processingTime: "2-3 months"
      }
    },
    welcomeScore: 65,
    scoreBreakdown: {
      touristEase: 95,
      nomadFriendly: 50,
      investorFriendly: 60,
      retireeFriendly: 40,
      pathToResidency: 60
    },
    highlights: [
      "Easy tourist access (90 days visa-free)",
      "New startup visa expanding nationwide (2025)",
      "High quality of life"
    ],
    warnings: [
      "Digital nomad visa only 6 months, high income requirement",
      "No dedicated retiree visa",
      "Investor visa requirements increasing 2025",
      "Citizenship requires renouncing other nationalities"
    ],
    officialSource: "Japan Ministry of Foreign Affairs",
    lastUpdated: "2024-12"
  },

  "United States": {
    country: "United States",
    touristVisaFree: ["UK", "Germany", "France", "Japan", "Australia", "South Korea"],
    touristVisaOnArrival: [],
    touristStayLength: "90 days (ESTA) or up to 6 months (B1/B2)",
    visaTypes: {
      tourist: {
        name: "B1/B2 Visitor Visa / ESTA",
        duration: "Up to 6 months per visit",
        requirements: ["DS-160 form", "Interview at embassy", "Proof of ties to home country"],
        pathToResidency: false,
        pathToCitizenship: false,
        processingTime: "2-6 weeks (varies greatly)"
      },
      digitalNomad: {
        name: "No Digital Nomad Visa",
        duration: "N/A",
        requirements: ["No specific visa - remote work on tourist visa is gray area"],
        pathToResidency: false,
        pathToCitizenship: false,
        processingTime: "N/A"
      },
      skilledWorker: {
        name: "H-1B Specialty Occupation",
        duration: "3 years, extendable to 6",
        requirements: ["Bachelor's degree in specialty field", "Employer sponsorship", "Lottery selection"],
        pathToResidency: true,
        pathToCitizenship: true,
        processingTime: "3-6 months (lottery in March)"
      },
      unskilledWorker: {
        name: "H-2B Temporary Worker",
        duration: "Up to 1 year",
        requirements: ["Employer petition", "Seasonal/temporary need", "From eligible country"],
        pathToResidency: false,
        pathToCitizenship: false,
        processingTime: "2-4 months"
      },
      investor: {
        name: "EB-5 Immigrant Investor",
        duration: "Permanent (Green Card)",
        requirements: ["$800,000 (TEA) or $1,050,000 investment", "Create 10+ jobs", "Lawful source of funds"],
        investmentRequired: "$800,000 - $1,050,000",
        pathToResidency: true,
        pathToCitizenship: true,
        processingTime: "~71 months (extremely slow)"
      },
      entrepreneur: {
        name: "E-2 Treaty Investor",
        duration: "2-5 years, renewable",
        requirements: ["Treaty country citizen", "Substantial investment in US business", "Active management"],
        investmentRequired: "$100,000+ typical",
        pathToResidency: false,
        pathToCitizenship: false,
        processingTime: "2-4 months"
      }
    },
    welcomeScore: 45,
    scoreBreakdown: {
      touristEase: 60,
      nomadFriendly: 20,
      investorFriendly: 50,
      retireeFriendly: 30,
      pathToResidency: 40
    },
    highlights: [
      "World's largest economy",
      "Path to citizenship through EB-5",
      "ESTA visa-free for 40 countries"
    ],
    warnings: [
      "No digital nomad visa",
      "H-1B lottery system (oversubscribed)",
      "EB-5 processing takes 6+ years",
      "No retiree visa",
      "Complex immigration system"
    ],
    officialSource: "USCIS / travel.state.gov",
    lastUpdated: "2024-12"
  },

  "Singapore": {
    country: "Singapore",
    touristVisaFree: ["USA", "UK", "EU countries", "Australia", "Canada", "Japan"],
    touristVisaOnArrival: [],
    touristStayLength: "30-90 days depending on nationality",
    visaTypes: {
      tourist: {
        name: "Visitor Pass",
        duration: "30-90 days",
        requirements: ["Valid passport", "Return ticket", "Proof of funds"],
        pathToResidency: false,
        pathToCitizenship: false,
        processingTime: "On arrival"
      },
      skilledWorker: {
        name: "Employment Pass",
        duration: "1-2 years",
        requirements: ["S$5,500+/month salary", "University degree", "COMPASS score 40+"],
        incomeRequired: "S$5,500/month (~$4,100)",
        pathToResidency: true,
        pathToCitizenship: true,
        processingTime: "~3 weeks"
      },
      investor: {
        name: "Global Investor Programme",
        duration: "Permanent Residency",
        requirements: ["Successful business track record", "Substantial investment/business in Singapore"],
        investmentRequired: "S$2.5M+ typical",
        pathToResidency: true,
        pathToCitizenship: true,
        processingTime: "Varies"
      },
      entrepreneur: {
        name: "EntrePass",
        duration: "1 year, renewable",
        requirements: ["S$100k+ VC funding OR incubator support OR innovative IP", "Tech-focused business"],
        investmentRequired: "S$100,000+ funding proof",
        pathToResidency: true,
        pathToCitizenship: true,
        processingTime: "~8 weeks"
      }
    },
    welcomeScore: 55,
    scoreBreakdown: {
      touristEase: 90,
      nomadFriendly: 30,
      investorFriendly: 70,
      retireeFriendly: 25,
      pathToResidency: 50
    },
    highlights: [
      "Easy tourist entry",
      "Fast business setup",
      "Low corporate taxes",
      "Direct PR for major investors (GIP)"
    ],
    warnings: [
      "No digital nomad visa",
      "No retiree visa",
      "High income requirements for work pass",
      "EntrePass very selective (VC-backed only)"
    ],
    officialSource: "Singapore Ministry of Manpower",
    lastUpdated: "2024-12"
  },

  "Germany": {
    country: "Germany",
    touristVisaFree: ["USA", "UK", "Canada", "Australia", "EU/Schengen"],
    touristVisaOnArrival: [],
    touristStayLength: "90 days per 180-day period (Schengen)",
    visaTypes: {
      tourist: {
        name: "Schengen Tourist",
        duration: "90 days per 180 days",
        requirements: ["Valid passport", "Travel insurance", "Proof of accommodation"],
        pathToResidency: false,
        pathToCitizenship: false,
        processingTime: "Visa-free for many"
      },
      digitalNomad: {
        name: "Freelance Visa",
        duration: "1-3 years",
        requirements: ["Freelance activity plan", "Client contracts", "€10,000+ savings", "Health insurance"],
        pathToResidency: true,
        pathToCitizenship: true,
        processingTime: "2-6 months"
      },
      skilledWorker: {
        name: "EU Blue Card",
        duration: "4 years",
        requirements: ["University degree", "Job offer €45k+/year", "Health insurance"],
        incomeRequired: "€45,300/year minimum",
        pathToResidency: true,
        pathToCitizenship: true,
        processingTime: "1-3 months"
      },
      retiree: {
        name: "Residence Permit (Passive Income)",
        duration: "1-3 years",
        requirements: ["Sufficient funds", "Health insurance", "No specific visa category"],
        pathToResidency: true,
        pathToCitizenship: true,
        processingTime: "2-4 months"
      }
    },
    welcomeScore: 72,
    scoreBreakdown: {
      touristEase: 90,
      nomadFriendly: 75,
      investorFriendly: 65,
      retireeFriendly: 60,
      pathToResidency: 85
    },
    highlights: [
      "Freelance visa for digital nomads",
      "EU Blue Card for skilled workers",
      "Path to EU citizenship in 5-8 years",
      "Strong economy"
    ],
    warnings: [
      "German bureaucracy can be slow",
      "German language helpful/required for citizenship",
      "High taxes"
    ],
    officialSource: "German Federal Foreign Office",
    lastUpdated: "2024-12"
  }
};

export function getVisaData(country: string): CountryVisaData | null {
  return VISA_DATA[country] || null;
}

export function getAllCountriesWithVisaData(): string[] {
  return Object.keys(VISA_DATA);
}

export function getWelcomeScoreRanking(): Array<{ country: string; score: number }> {
  return Object.entries(VISA_DATA)
    .map(([country, data]) => ({ country, score: data.welcomeScore }))
    .sort((a, b) => b.score - a.score);
}

export function getCountryByCity(cityName: string): string {
  const cityToCountry: Record<string, string> = {
    "San Francisco": "United States",
    "New York": "United States",
    "Los Angeles": "United States",
    "Miami": "United States",
    "Austin": "United States",
    "London": "United Kingdom",
    "Manchester": "United Kingdom",
    "Tokyo": "Japan",
    "Osaka": "Japan",
    "Berlin": "Germany",
    "Munich": "Germany",
    "Bangkok": "Thailand",
    "Chiang Mai": "Thailand",
    "Phuket": "Thailand",
    "Dubai": "United Arab Emirates",
    "Abu Dhabi": "United Arab Emirates",
    "Lisbon": "Portugal",
    "Porto": "Portugal",
    "Singapore": "Singapore",
    "Paris": "France",
    "Barcelona": "Spain",
    "Madrid": "Spain",
    "Amsterdam": "Netherlands",
    "Sydney": "Australia",
    "Melbourne": "Australia",
    "Toronto": "Canada",
    "Vancouver": "Canada"
  };
  return cityToCountry[cityName] || "";
}
