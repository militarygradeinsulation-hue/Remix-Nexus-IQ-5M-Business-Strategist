
export interface Gap {
  title: string;
  description: string;
  severity: 'Critical' | 'Moderate' | 'Low';
  category: string;
}

export interface Solution {
  title: string;
  action: string;
  impact: string;
  breakdown?: string[];
  isLoadingBreakdown?: boolean;
}

export interface Pattern {
  name: string;
  status: 'Good' | 'Bad';
  reasoning: string;
  score: number;
}

export interface AnalysisResult {
  companyName: string;
  executiveSummary: string;
  businessIQRating: number;
  analytics: {
    marketReadiness: number;
    complexityScore: number;
    riskFactor: number;
    growthPotential: number;
    sentimentScore: number;
  };
  gaps: Gap[];
  solutions: Solution[];
  patterns: Pattern[];
  nextSteps: string[];
  websiteIssues?: {
    title: string;
    description: string;
    impact: string;
  }[];
  sources?: {
    title: string;
    url: string;
    fact: string;
  }[];
  dateAnalyzed?: string;
}

export interface HistoryItem {
  id: string;
  companyName: string;
  date: string;
  analysis: AnalysisResult;
}

export interface GroundingChunk {
  web?: { uri: string; title: string };
  maps?: { uri: string; title: string };
}

export interface Message {
  role: 'user' | 'model';
  content: string;
  thinking?: string;
  grounding?: GroundingChunk[];
}
