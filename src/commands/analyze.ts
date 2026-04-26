import { Command } from 'commander';
import { readFileSync, existsSync } from 'fs';
import { resolve } from 'path';
import ora from 'ora';
import chalk from 'chalk';
import { fetchJobDescription } from '../scrapers/generic.js';
import { analyzeJobFit } from '../ai/analyzer.js';
import * as db from '../db/index.js';
import type { AnalysisResult } from '../types.js';

function printReport(
  jobId: number,
  title: string,
  company: string,
  analysis: AnalysisResult
): void {
  const divider = chalk.gray('─'.repeat(62));
  const scoreStr = analysis.score.toString().padStart(3);
  const scoreColored =
    analysis.score >= 80
      ? chalk.green.bold(scoreStr)
      : analysis.score >= 60
      ? chalk.yellow.bold(scoreStr)
      : chalk.red.bold(scoreStr);

  const recColor =
    analysis.recommendation === 'Apply'
      ? chalk.green.bold
      : analysis.recommendation === 'Maybe'
      ? chalk.yellow.bold
      : chalk.red.bold;

  const bar = (() => {
    const filled = Math.round((analysis.score / 100) * 10);
    const color = analysis.score >= 80 ? chalk.green : analysis.score >= 60 ? chalk.yellow : chalk.red;
    return color('●'.repeat(filled)) + chalk.gray('○'.repeat(10 - filled));
  })();

  console.log('\n' + divider);
  console.log(chalk.bold('  Job Analysis Report'));
  console.log(chalk.bold(`  ${title}`) + chalk.gray(` @ ${company}`));
  console.log(divider);
  console.log(`\n  FIT SCORE: ${scoreColored}/100 ${bar}  ${recColor('[' + analysis.recommendation.toUpperCase() + ']')}\n`);

  console.log(chalk.green.bold('  STRENGTHS'));
  analysis.strengths.forEach((s) => console.log(chalk.green(`  ✓ ${s}`)));

  console.log('\n' + chalk.yellow.bold('  GAPS'));
  analysis.gaps.forEach((g) => console.log(chalk.yellow(`  ⚠ ${g}`)));

  if (analysis.keywords_found.length > 0) {
    console.log('\n' + chalk.bold('  KEYWORDS MATCHED'));
    console.log(chalk.cyan('  ' + analysis.keywords_found.join(', ')));
  }
  if (analysis.keywords_missing.length > 0) {
    console.log('\n' + chalk.bold('  KEYWORDS MISSING'));
    console.log(chalk.red('  ' + analysis.keywords_missing.join(', ')));
  }

  console.log('\n' + chalk.bold('  SUMMARY'));
  console.log(chalk.gray('  ' + analysis.summary));

  if (analysis.tailoring_notes) {
    console.log('\n' + chalk.bold('  TAILORING ADVICE'));
    console.log(chalk.gray('  ' + analysis.tailoring_notes));
  }

  console.log('\n' + divider);
  console.log(chalk.green(`  ✓ Job saved with ID: ${jobId}`));
  console.log(chalk.gray(`  Run `), chalk.cyan(`career tailor ${jobId}`), chalk.gray(` to generate a tailored resume`));
  console.log(divider + '\n');
}

export const analyzeCommand = new Command('analyze')
  .description('Fetch a job posting and analyze it against your resume')
  .argument('<url>', 'Job posting URL (Greenhouse, Lever, Ashby, or any page)')
  .option('-r, --resume <path>', 'Path to your resume markdown file', 'resume.md')
  .option('--re-analyze', 'Re-analyze even if this URL is already in the database')
  .action(async (url: string, opts: { resume: string; reAnalyze: boolean }) => {
    const resumePath = resolve(process.cwd(), opts.resume);
    if (!existsSync(resumePath)) {
      console.error(chalk.red(`Resume file not found: ${resumePath}`));
      console.error(chalk.gray(`Create it by editing resume.md in your project root.`));
      process.exit(1);
    }

    const resumeContent = readFileSync(resumePath, 'utf8');

    // Check for existing entry
    const existing = db.getJobByUrl(url);
    if (existing && !opts.reAnalyze) {
      console.log(chalk.yellow(`  This URL is already in your database (Job #${existing.id}).`));
      console.log(chalk.gray(`  Use --re-analyze to run analysis again.`));
      if (existing.analysis) {
        const analysis = JSON.parse(existing.analysis) as AnalysisResult;
        printReport(existing.id, existing.title, existing.company_name, analysis);
      }
      return;
    }

    const spinner = ora('Fetching job description…').start();

    let title: string;
    let description: string;
    let companyName = 'Unknown';

    try {
      const result = await fetchJobDescription(url);
      title = result.title;
      description = result.description;

      // Try to infer company from URL
      const urlObj = new URL(url);
      const parts = urlObj.hostname.replace('www.', '').split('.');
      companyName = parts[0].charAt(0).toUpperCase() + parts[0].slice(1);

      // For known portals the path has the company name
      const pathParts = urlObj.pathname.split('/').filter(Boolean);
      if (
        urlObj.hostname.includes('greenhouse.io') ||
        urlObj.hostname.includes('lever.co') ||
        urlObj.hostname.includes('ashbyhq.com')
      ) {
        if (pathParts[0]) {
          companyName = pathParts[0].charAt(0).toUpperCase() + pathParts[0].slice(1);
        }
      }

      spinner.succeed(`Fetched: ${title}`);
    } catch (err: unknown) {
      spinner.fail('Failed to fetch job description');
      console.error(chalk.red((err as Error).message));
      process.exit(1);
    }

    spinner.start('Analyzing with Claude…');
    let analysis: AnalysisResult;
    try {
      analysis = await analyzeJobFit(resumeContent, title, companyName, description);
      spinner.succeed('Analysis complete');
    } catch (err: unknown) {
      spinner.fail('Analysis failed');
      console.error(chalk.red((err as Error).message));
      process.exit(1);
    }

    // Upsert into DB
    let job = existing;
    if (!job) {
      job = db.insertJob({ company_name: companyName, title, url, description }) ?? undefined;
    } else {
      db.updateJobDescription(job.id, description);
    }

    if (!job) {
      console.error(chalk.red('Failed to save job to database'));
      process.exit(1);
    }

    db.updateJobAnalysis(job.id, analysis.score, JSON.stringify(analysis));
    printReport(job.id, title, companyName, analysis);
  });
