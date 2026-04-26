import { Command } from 'commander';
import chalk from 'chalk';
import ora from 'ora';
import { scrapeGreenhouse } from '../scrapers/greenhouse.js';
import { scrapeLever } from '../scrapers/lever.js';
import { scrapeAshby } from '../scrapers/ashby.js';
import * as db from '../db/index.js';
import { resolve } from 'path';
import { existsSync } from 'fs';
import type { ScrapedJob } from '../types.js';

export const scanCommand = new Command('scan')
  .description('Scan job portals for new openings at your target companies')
  .option('-c, --company <name>', 'Scan only this company (partial match)')
  .action(async (opts: { company?: string }) => {
    // Auto-seed companies.json on first run
    const companiesFile = resolve(process.cwd(), 'companies.json');
    if (existsSync(companiesFile)) {
      db.seedCompaniesFromFile(companiesFile);
    }

    let companies = db.getAllCompanies();
    if (companies.length === 0) {
      console.error(chalk.red('No companies configured.'));
      console.log(chalk.gray('Run: career companies add "Stripe" --greenhouse stripe'));
      process.exit(1);
    }

    if (opts.company) {
      const q = opts.company.toLowerCase();
      companies = companies.filter((c) => c.name.toLowerCase().includes(q));
      if (companies.length === 0) {
        console.error(chalk.red(`No companies matching "${opts.company}"`));
        process.exit(1);
      }
    }

    console.log(chalk.bold(`\nScanning ${companies.length} ${companies.length === 1 ? 'company' : 'companies'} for new job postings…\n`));

    let totalNew = 0;
    const errors: string[] = [];

    for (const company of companies) {
      const portals: string[] = [];
      if (company.greenhouse_id) portals.push('Greenhouse');
      if (company.lever_id) portals.push('Lever');
      if (company.ashby_id) portals.push('Ashby');

      if (portals.length === 0) {
        console.log(chalk.gray(`  ${company.name.padEnd(20)} no portals configured`));
        continue;
      }

      const spinner = ora({ text: `${company.name} (${portals.join(', ')})`, prefixText: '  ' }).start();
      const scraped: ScrapedJob[] = [];

      try {
        if (company.greenhouse_id) {
          const jobs = await scrapeGreenhouse(company.greenhouse_id, company.name);
          scraped.push(...jobs);
        }
        if (company.lever_id) {
          const jobs = await scrapeLever(company.lever_id, company.name);
          scraped.push(...jobs);
        }
        if (company.ashby_id) {
          const jobs = await scrapeAshby(company.ashby_id, company.name);
          scraped.push(...jobs);
        }

        let newCount = 0;
        for (const j of scraped) {
          const inserted = db.insertJob({
            company_id: company.id,
            company_name: company.name,
            title: j.title,
            url: j.url,
            description: j.description,
          });
          if (inserted) newCount++;
        }

        totalNew += newCount;
        const tag = newCount > 0 ? chalk.green(`${newCount} new`) : chalk.gray('0 new');
        spinner.succeed(
          chalk.bold(company.name.padEnd(20)) +
          chalk.gray(` ${scraped.length} total, `) +
          tag
        );
      } catch (err: unknown) {
        spinner.fail(chalk.red(`${company.name.padEnd(20)} ${(err as Error).message}`));
        errors.push(company.name);
      }
    }

    const divider = chalk.gray('─'.repeat(50));
    console.log('\n' + divider);
    if (totalNew > 0) {
      console.log(chalk.green.bold(`  Found ${totalNew} new job${totalNew !== 1 ? 's' : ''}`));
      console.log(chalk.gray(`  Run `), chalk.cyan(`career dashboard`), chalk.gray(` to view and analyze them`));
    } else {
      console.log(chalk.gray(`  No new jobs found — all up to date`));
    }
    if (errors.length > 0) {
      console.log(chalk.yellow(`  Errors in: ${errors.join(', ')}`));
    }
    console.log(divider + '\n');
  });
