import type { ScrapedJob } from '../types.js';

interface LeverPosting {
  id: string;
  text: string;
  hostedUrl: string;
  applyUrl: string;
  description: string;
  descriptionPlain: string;
  categories: {
    commitment?: string;
    department?: string;
    location?: string;
    team?: string;
  };
  lists: { text: string; content: string }[];
  additional?: string;
}

export async function scrapeLever(
  company: string,
  companyName: string
): Promise<ScrapedJob[]> {
  const url = `https://api.lever.co/v0/postings/${company}?mode=json`;
  const res = await fetch(url, {
    headers: { 'User-Agent': 'career-ai-bot/1.0' },
    signal: AbortSignal.timeout(15_000),
  });

  if (!res.ok) {
    throw new Error(`Lever API returned ${res.status} for company "${company}"`);
  }

  const postings: LeverPosting[] = await res.json() as LeverPosting[];
  return postings.map((p) => ({
    title: p.text,
    company_name: companyName,
    url: p.hostedUrl,
  }));
}

export async function fetchLeverJobDescription(jobUrl: string): Promise<string> {
  const match = jobUrl.match(/lever\.co\/([^/]+)\/([a-f0-9-]+)/);
  if (!match) return '';

  const apiUrl = `https://api.lever.co/v0/postings/${match[1]}/${match[2]}`;
  const res = await fetch(apiUrl, { signal: AbortSignal.timeout(15_000) });
  if (!res.ok) return '';

  const data: LeverPosting = await res.json() as LeverPosting;
  const parts = [data.descriptionPlain ?? data.description ?? ''];
  for (const list of data.lists ?? []) {
    parts.push(`\n${list.text}:\n${list.content}`);
  }
  if (data.additional) parts.push(`\n${data.additional}`);
  return parts.join('\n');
}
