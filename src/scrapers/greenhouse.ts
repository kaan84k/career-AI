import type { ScrapedJob } from '../types.js';

interface GreenhouseJob {
  id: number;
  title: string;
  absolute_url: string;
  location: { name: string };
  updated_at: string;
  departments: { name: string }[];
}

interface GreenhouseResponse {
  jobs: GreenhouseJob[];
}

export async function scrapeGreenhouse(
  boardToken: string,
  companyName: string
): Promise<ScrapedJob[]> {
  const url = `https://boards-api.greenhouse.io/v1/boards/${boardToken}/jobs`;
  const res = await fetch(url, {
    headers: { 'User-Agent': 'career-ai-bot/1.0' },
    signal: AbortSignal.timeout(15_000),
  });

  if (!res.ok) {
    throw new Error(`Greenhouse API returned ${res.status} for board "${boardToken}"`);
  }

  const data: GreenhouseResponse = await res.json() as GreenhouseResponse;
  return data.jobs.map((j) => ({
    title: j.title,
    company_name: companyName,
    url: j.absolute_url,
  }));
}

export async function fetchGreenhouseJobDescription(jobUrl: string): Promise<string> {
  const match = jobUrl.match(/\/jobs\/(\d+)/);
  if (!match) return '';

  const boardMatch = jobUrl.match(/greenhouse\.io\/([^/]+)\/jobs/);
  if (!boardMatch) return '';

  const apiUrl = `https://boards-api.greenhouse.io/v1/boards/${boardMatch[1]}/jobs/${match[1]}`;
  const res = await fetch(apiUrl, { signal: AbortSignal.timeout(15_000) });
  if (!res.ok) return '';

  interface JobDetail { content?: string; title?: string }
  const data: JobDetail = await res.json() as JobDetail;
  return data.content ?? '';
}
