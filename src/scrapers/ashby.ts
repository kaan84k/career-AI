import type { ScrapedJob } from '../types.js';

interface AshbyJob {
  id: string;
  title: string;
  jobUrl: string;
  locationName: string;
  employmentType: string;
  isRemote: boolean;
  descriptionHtml?: string;
}

interface AshbyResponse {
  success: boolean;
  results: {
    jobPostings: AshbyJob[];
  };
}

export async function scrapeAshby(
  orgName: string,
  companyName: string
): Promise<ScrapedJob[]> {
  const res = await fetch('https://api.ashbyhq.com/posting-public.listJobs', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'User-Agent': 'career-ai-bot/1.0',
    },
    body: JSON.stringify({ organizationHostedJobsPageName: orgName }),
    signal: AbortSignal.timeout(15_000),
  });

  if (!res.ok) {
    throw new Error(`Ashby API returned ${res.status} for org "${orgName}"`);
  }

  const data: AshbyResponse = await res.json() as AshbyResponse;
  if (!data.success) {
    throw new Error(`Ashby API error for org "${orgName}"`);
  }

  return data.results.jobPostings.map((j) => ({
    title: j.title,
    company_name: companyName,
    url: j.jobUrl,
  }));
}

export async function fetchAshbyJobDescription(jobUrl: string): Promise<string> {
  const match = jobUrl.match(/ashbyhq\.com\/([^/]+)\/([a-f0-9-]+)/);
  if (!match) return '';

  const res = await fetch('https://api.ashbyhq.com/posting-public.info', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      organizationHostedJobsPageName: match[1],
      jobPostingId: match[2],
    }),
    signal: AbortSignal.timeout(15_000),
  });

  if (!res.ok) return '';

  interface AshbyDetail { success: boolean; results?: { jobPosting?: { descriptionHtml?: string; descriptionPlain?: string } } }
  const data: AshbyDetail = await res.json() as AshbyDetail;
  return data.results?.jobPosting?.descriptionPlain ?? data.results?.jobPosting?.descriptionHtml ?? '';
}
