import { Command } from 'commander';
import chalk from 'chalk';
import * as db from '../db/index.js';
import type { Job, JobStatus } from '../types.js';

const VALID_STATUSES: JobStatus[] = ['new', 'analyzed', 'applied', 'interview', 'rejected', 'offer', 'skipped'];

function scoreChalk(score: number | null): string {
  if (score === null) return chalk.gray(' — ');
  if (score >= 80) return chalk.green.bold(String(score).padStart(3));
  if (score >= 60) return chalk.yellow(String(score).padStart(3));
  return chalk.red(String(score).padStart(3));
}

function statusChalk(status: JobStatus): string {
  const map: Record<JobStatus, (s: string) => string> = {
    new: chalk.white,
    analyzed: chalk.cyan,
    applied: chalk.blue,
    interview: chalk.magenta,
    offer: chalk.green.bold,
    rejected: chalk.red,
    skipped: chalk.gray,
  };
  return (map[status] ?? chalk.white)(status.padEnd(10));
}

export const jobsCommand = new Command('jobs')
  .description('View and manage tracked jobs');

jobsCommand
  .command('list')
  .description('List all tracked jobs')
  .option('-s, --status <status>', 'Filter by status')
  .option('--min-score <n>', 'Filter by minimum score')
  .option('--json', 'Output as JSON')
  .action((opts: { status?: string; minScore?: string; json?: boolean }) => {
    const jobs = db.getJobs({
      status: opts.status,
      minScore: opts.minScore ? parseInt(opts.minScore, 10) : undefined,
    });

    if (opts.json) {
      console.log(JSON.stringify(jobs, null, 2));
      return;
    }

    if (jobs.length === 0) {
      console.log(chalk.gray('\n  No jobs found.\n'));
      return;
    }

    console.log(chalk.bold('\n  #    Score  Company                Title                              Status     Applied\n'));
    for (const j of jobs) {
      const applied = j.applied_at ? chalk.gray(j.applied_at.slice(0, 10)) : chalk.gray('   —      ');
      console.log(
        `  ${String(j.id).padStart(4)}  [${scoreChalk(j.score)}]  ${j.company_name.slice(0, 20).padEnd(20)}   ${j.title.slice(0, 34).padEnd(34)} ${statusChalk(j.status)}  ${applied}`
      );
    }
    console.log('');
  });

jobsCommand
  .command('show <id>')
  .description('Show full details of a job')
  .action((idStr: string) => {
    const id = parseInt(idStr, 10);
    if (isNaN(id)) { console.error(chalk.red('ID must be a number')); process.exit(1); }
    const job = db.getJob(id);
    if (!job) { console.error(chalk.red(`Job #${id} not found`)); process.exit(1); }

    console.log(chalk.bold(`\n  Job #${job.id}: ${job.title}`));
    console.log(chalk.gray(`  Company:  ${job.company_name}`));
    console.log(chalk.gray(`  URL:      ${job.url}`));
    console.log(chalk.gray(`  Status:   ${job.status}`));
    console.log(chalk.gray(`  Score:    ${job.score ?? 'not analyzed'}`));
    console.log(chalk.gray(`  Found:    ${job.discovered_at}`));
    if (job.analyzed_at) console.log(chalk.gray(`  Analyzed: ${job.analyzed_at}`));
    if (job.applied_at) console.log(chalk.gray(`  Applied:  ${job.applied_at}`));
    if (job.tailored_resume_path) console.log(chalk.cyan(`  Resume:   ${job.tailored_resume_path}`));
    if (job.notes) console.log(chalk.gray(`  Notes:    ${job.notes}`));

    if (job.analysis) {
      try {
        const a = JSON.parse(job.analysis) as import('../types.js').AnalysisResult;
        console.log(chalk.bold(`\n  Analysis: ${a.recommendation}`));
        console.log(chalk.gray(`  ${a.summary}`));
      } catch { /* ignore */ }
    }
    console.log('');
  });

jobsCommand
  .command('update <id> <status>')
  .description(`Update a job's status (${VALID_STATUSES.join('|')})`)
  .action((idStr: string, status: string) => {
    const id = parseInt(idStr, 10);
    if (isNaN(id)) { console.error(chalk.red('ID must be a number')); process.exit(1); }
    if (!VALID_STATUSES.includes(status as JobStatus)) {
      console.error(chalk.red(`Invalid status. Choose: ${VALID_STATUSES.join(', ')}`));
      process.exit(1);
    }
    db.updateJobStatus(id, status as JobStatus);
    console.log(chalk.green(`✓ Job #${id} status → ${status}`));
  });

jobsCommand
  .command('note <id> <text>')
  .description('Add or update notes on a job')
  .action((idStr: string, text: string) => {
    const id = parseInt(idStr, 10);
    if (isNaN(id)) { console.error(chalk.red('ID must be a number')); process.exit(1); }
    db.updateJobNotes(id, text);
    console.log(chalk.green(`✓ Note saved for Job #${id}`));
  });

jobsCommand
  .command('stats')
  .description('Show summary statistics')
  .action(() => {
    const stats = db.getStats();
    console.log(chalk.bold('\n  Application Stats\n'));
    console.log(`  Total jobs tracked:   ${chalk.bold(String(stats.total))}`);
    console.log(`  Average fit score:    ${chalk.bold(String(stats.avgScore))}`);
    console.log('\n  By status:');
    const order: JobStatus[] = ['new', 'analyzed', 'applied', 'interview', 'offer', 'rejected', 'skipped'];
    for (const s of order) {
      const n = stats.byStatus[s] ?? 0;
      if (n > 0) {
        console.log(`    ${s.padEnd(12)} ${chalk.bold(String(n))}`);
      }
    }
    console.log('');
  });
