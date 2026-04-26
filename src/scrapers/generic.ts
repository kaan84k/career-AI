import { parse } from 'node-html-parser';
import { scrapeGreenhouse, fetchGreenhouseJobDescription } from './greenhouse.js';
import { scrapeLever, fetchLeverJobDescription } from './lever.js';
import { scrapeAshby, fetchAshbyJobDescription } from './ashby.js';
import type { ScrapedJob } from '../types.js';

export type PortalType = 'greenhouse' | 'lever' | 'ashby' | 'generic';

export function detectPortal(url: string): PortalType {
  if (url.includes('greenhouse.io')) return 'greenhouse';
  if (url.includes('lever.co')) return 'lever';
  if (url.includes('ashbyhq.com')) return 'ashby';
  return 'generic';
}

export async function fetchJobDescription(url: string): Promise<{ title: string; description: string }> {
  const portal = detectPortal(url);

  if (portal === 'greenhouse') {
    const desc = await fetchGreenhouseJobDescription(url);
    const title = extractTitleFromUrl(url);
    return { title, description: cleanHtml(desc) };
  }

  if (portal === 'lever') {
    const desc = await fetchLeverJobDescription(url);
    const title = extractTitleFromUrl(url);
    return { title, description: cleanHtml(desc) };
  }

  if (portal === 'ashby') {
    const desc = await fetchAshbyJobDescription(url);
    const title = extractTitleFromUrl(url);
    return { title, description: cleanHtml(desc) };
  }

  return fetchGenericJobDescription(url);
}

async function fetchGenericJobDescription(url: string): Promise<{ title: string; description: string }> {
  const res = await fetch(url, {
    headers: {
      'User-Agent': 'Mozilla/5.0 (compatible; career-ai-bot/1.0)',
      Accept: 'text/html,application/xhtml+xml',
    },
    signal: AbortSignal.timeout(20_000),
  });

  if (!res.ok) {
    throw new Error(`Failed to fetch ${url}: HTTP ${res.status}`);
  }

  const html = await res.text();
  const root = parse(html);

  // Remove noise
  root.querySelectorAll('script, style, nav, header, footer, [role="navigation"]').forEach((el) => el.remove());

  // Try to get page title
  const title =
    root.querySelector('h1')?.text?.trim() ||
    root.querySelector('title')?.text?.trim() ||
    'Unknown Position';

  // Extract main content: prefer <main> or <article> or the largest text block
  const mainEl =
    root.querySelector('main') ||
    root.querySelector('article') ||
    root.querySelector('[class*="job-description"]') ||
    root.querySelector('[class*="description"]') ||
    root.querySelector('[id*="description"]') ||
    root.querySelector('body');

  const text = mainEl?.text ?? root.text;
  const cleaned = text
    .replace(/\s{3,}/g, '\n\n')
    .replace(/\n{4,}/g, '\n\n\n')
    .trim()
    .slice(0, 8000); // cap at 8k chars to keep tokens reasonable

  return { title: title.slice(0, 120), description: cleaned };
}

function cleanHtml(html: string): string {
  if (!html) return '';
  const root = parse(html);
  return root.text.replace(/\s{3,}/g, '\n\n').trim().slice(0, 8000);
}

function extractTitleFromUrl(url: string): string {
  const parts = url.replace(/\/$/, '').split('/');
  const last = parts[parts.length - 1];
  // Convert "senior-software-engineer-123" → "Senior Software Engineer"
  return last
    .replace(/-\d+$/, '')
    .split('-')
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');
}
