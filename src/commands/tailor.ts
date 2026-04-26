import { Command } from 'commander';
import { readFileSync, existsSync } from 'fs';
import { resolve } from 'path';
import ora from 'ora';
import chalk from 'chalk';
import { tailorResume } from '../ai/tailor.js';
import { generateResumePdf, saveTailoredMarkdown, slugify } from '../pdf/generator.js';
import * as db from '../db/index.js';
import type { AnalysisResult } from '../types.js';

export const tailorCommand = new Command('tailor')
  .description('Generate a tailored, ATS-optimized resume PDF for a specific job')
  .argument('<job-id>', 'Job ID (from career dashboard or career jobs list)')
  .option('-r, --resume <path>', 'Path to your resume markdown file', 'resume.md')
  .option('--no-pdf', 'Skip PDF generation, output markdown only')
  .action(async (jobIdStr: string, opts: { resume: string; pdf: boolean }) => {
    const jobId = parseInt(jobIdStr, 10);
    if (isNaN(jobId)) {
      console.error(chalk.red('Job ID must be a number'));
      process.exit(1);
    }

    const job = db.getJob(jobId);
    if (!job) {
      console.error(chalk.red(`Job #${jobId} not found. Run career jobs list to see all jobs.`));
      process.exit(1);
    }

    if (!job.description) {
      console.error(chalk.red(`Job #${jobId} has no description stored.`));
      console.log(chalk.gray(`Try re-analyzing it: career analyze ${job.url}`));
      process.exit(1);
    }

    const resumePath = resolve(process.cwd(), opts.resume);
    if (!existsSync(resumePath)) {
      console.error(chalk.red(`Resume file not found: ${resumePath}`));
      process.exit(1);
    }

    const resumeContent = readFileSync(resumePath, 'utf8');
    let tailoringNotes: string | undefined;
    if (job.analysis) {
      try {
        const analysis = JSON.parse(job.analysis) as AnalysisResult;
        tailoringNotes = analysis.tailoring_notes;
      } catch { /* ignore */ }
    }

    console.log(chalk.bold(`\nTailoring resume for Job #${jobId}: ${job.title} @ ${job.company_name}\n`));

    const spinnerAi = ora('Tailoring resume content with Claude…').start();
    let tailored: string;
    try {
      tailored = await tailorResume(
        resumeContent,
        job.title,
        job.company_name,
        job.description,
        tailoringNotes
      );
      spinnerAi.succeed('Resume tailored');
    } catch (err: unknown) {
      spinnerAi.fail('Tailoring failed');
      console.error(chalk.red((err as Error).message));
      process.exit(1);
    }

    // Determine output paths
    const slug = `${jobId}-${slugify(job.company_name)}-${slugify(job.title)}`;
    const mdPath = resolve(process.cwd(), 'output', `tailored-${slug}.md`);
    const pdfPath = resolve(process.cwd(), 'output', `tailored-${slug}.pdf`);

    const spinnerMd = ora('Saving markdown…').start();
    saveTailoredMarkdown(tailored, mdPath);
    spinnerMd.succeed(`Markdown saved`);

    if (opts.pdf) {
      const spinnerPdf = ora('Generating PDF (launching headless browser)…').start();
      try {
        await generateResumePdf(tailored, pdfPath);
        spinnerPdf.succeed('PDF generated');
      } catch (err: unknown) {
        spinnerPdf.fail('PDF generation failed');
        console.error(chalk.red((err as Error).message));
      }
    }

    db.updateJobTailoredResume(jobId, pdfPath);

    const divider = chalk.gray('─'.repeat(60));
    console.log('\n' + divider);
    console.log(chalk.green.bold('  ✓ Resume tailored successfully\n'));
    console.log(`  ${chalk.bold('Markdown:')} ${chalk.cyan(mdPath)}`);
    if (opts.pdf) console.log(`  ${chalk.bold('PDF:')}      ${chalk.cyan(pdfPath)}`);
    if (tailoringNotes) {
      console.log(`\n  ${chalk.bold('Key changes advised:')}`);
      console.log(chalk.gray(`  ${tailoringNotes}`));
    }
    console.log(divider + '\n');
  });
