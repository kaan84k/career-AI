import Anthropic from '@anthropic-ai/sdk';
import type { AnalysisResult } from '../types.js';

const client = new Anthropic();

const SYSTEM_PROMPT = `You are an expert career advisor and technical recruiter. Your job is to objectively evaluate how well a candidate's resume matches a given job description.

Scoring rubric (0–100):
- 90–100: Exceptional match — meets almost all requirements, strong relevant experience
- 70–89:  Good match — meets most requirements, apply with confidence
- 50–69:  Partial match — some relevant experience, worth a tailored application
- 30–49:  Weak match — significant gaps, apply only if company is a high priority
- 0–29:   Poor match — not a realistic fit at this time

Always respond with valid JSON only. No prose, no markdown fences.`;

const ANALYSIS_SCHEMA = `{
  "score": <integer 0-100>,
  "recommendation": <"Apply" | "Maybe" | "Skip">,
  "strengths": [<up to 5 specific strengths, citing resume evidence>],
  "gaps": [<up to 4 specific gaps or concerns>],
  "keywords_found": [<ATS keywords from job description that appear in resume>],
  "keywords_missing": [<important ATS keywords missing from resume>],
  "summary": "<2-3 sentence overall assessment>",
  "tailoring_notes": "<actionable advice for tailoring the resume, max 3 sentences>"
}`;

export async function analyzeJobFit(
  resumeContent: string,
  jobTitle: string,
  companyName: string,
  jobDescription: string
): Promise<AnalysisResult> {
  const response = await client.messages.create({
    model: 'claude-sonnet-4-6',
    max_tokens: 1500,
    system: [
      {
        type: 'text',
        text: SYSTEM_PROMPT,
        cache_control: { type: 'ephemeral' },
      },
    ],
    messages: [
      {
        role: 'user',
        content: [
          {
            type: 'text',
            // Cache the resume — it's the same across all analyze calls in a session
            text: `CANDIDATE RESUME:\n\n${resumeContent}`,
            cache_control: { type: 'ephemeral' },
          },
          {
            type: 'text',
            text: `JOB TO EVALUATE:
Title: ${jobTitle}
Company: ${companyName}

Description:
${jobDescription}

Evaluate the resume against this job and return a JSON object matching this schema exactly:
${ANALYSIS_SCHEMA}`,
          },
        ],
      },
    ],
  });

  const text = response.content[0].type === 'text' ? response.content[0].text : '';

  try {
    return JSON.parse(text) as AnalysisResult;
  } catch {
    // Sometimes the model wraps in ```json — strip it
    const stripped = text.replace(/^```(?:json)?\s*/m, '').replace(/\s*```$/m, '').trim();
    return JSON.parse(stripped) as AnalysisResult;
  }
}
