export type JobStatus = 'new' | 'analyzed' | 'applied' | 'interview' | 'rejected' | 'offer' | 'skipped';

export interface Company {
  id: number;
  name: string;
  greenhouse_id: string | null;
  lever_id: string | null;
  ashby_id: string | null;
  created_at: string;
}

export interface Job {
  id: number;
  company_id: number | null;
  company_name: string;
  title: string;
  url: string;
  description: string | null;
  score: number | null;
  analysis: string | null;
  status: JobStatus;
  tailored_resume_path: string | null;
  notes: string | null;
  discovered_at: string;
  analyzed_at: string | null;
  applied_at: string | null;
}

export interface AnalysisResult {
  score: number;
  recommendation: 'Apply' | 'Maybe' | 'Skip';
  strengths: string[];
  gaps: string[];
  keywords_found: string[];
  keywords_missing: string[];
  summary: string;
  tailoring_notes: string;
}

export interface ScrapedJob {
  title: string;
  company_name: string;
  url: string;
  description?: string;
}
