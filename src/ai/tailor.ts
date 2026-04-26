import Anthropic from '@anthropic-ai/sdk';

const client = new Anthropic();

const SYSTEM_PROMPT = `You are a world-class resume writer specializing in ATS optimization and technical roles. You tailor resumes to specific job descriptions while maintaining 100% factual accuracy — you never fabricate experience, tools, or achievements.

Your tailoring strategy:
1. Reorder bullet points within each role to surface the most relevant experience first
2. Rephrase bullet points to naturally incorporate the job's ATS keywords
3. Adjust the summary/objective to align with the target role's focus
4. Reorder the Skills section to put the most relevant technologies first
5. Keep all dates, companies, titles, and numeric achievements exactly as written

Return only the complete tailored resume in Markdown. No commentary, no fences.`;

export async function tailorResume(
  resumeContent: string,
  jobTitle: string,
  companyName: string,
  jobDescription: string,
  tailoringNotes?: string
): Promise<string> {
  const hints = tailoringNotes ? `\n\nSpecific tailoring advice from previous analysis:\n${tailoringNotes}` : '';

  const response = await client.messages.create({
    model: 'claude-sonnet-4-6',
    max_tokens: 4000,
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
            text: `ORIGINAL RESUME:\n\n${resumeContent}`,
            cache_control: { type: 'ephemeral' },
          },
          {
            type: 'text',
            text: `TARGET ROLE:
Title: ${jobTitle}
Company: ${companyName}

Job Description:
${jobDescription}${hints}

Tailor the resume for this role. Return only the complete tailored resume in Markdown.`,
          },
        ],
      },
    ],
  });

  const text = response.content[0].type === 'text' ? response.content[0].text : resumeContent;
  return text.replace(/^```(?:markdown)?\s*/m, '').replace(/\s*```$/m, '').trim();
}
