import { Command } from 'commander';
import chalk from 'chalk';
import * as db from '../db/index.js';

export const companyCommand = new Command('companies')
  .description('Manage your list of target companies');

companyCommand
  .command('add <name>')
  .description('Add a company to your watch list')
  .option('--greenhouse <id>', 'Greenhouse board token (e.g. "stripe")')
  .option('--lever <id>', 'Lever company slug (e.g. "linear")')
  .option('--ashby <id>', 'Ashby org slug (e.g. "retool")')
  .action((name: string, opts: { greenhouse?: string; lever?: string; ashby?: string }) => {
    if (!opts.greenhouse && !opts.lever && !opts.ashby) {
      console.error(chalk.red('At least one portal ID is required (--greenhouse, --lever, or --ashby)'));
      process.exit(1);
    }
    const company = db.upsertCompany(name, {
      greenhouse: opts.greenhouse,
      lever: opts.lever,
      ashby: opts.ashby,
    });
    console.log(chalk.green(`✓ Added: ${company.name} (ID: ${company.id})`));
    if (opts.greenhouse) console.log(chalk.gray(`  Greenhouse: ${opts.greenhouse}`));
    if (opts.lever) console.log(chalk.gray(`  Lever:      ${opts.lever}`));
    if (opts.ashby) console.log(chalk.gray(`  Ashby:      ${opts.ashby}`));
  });

companyCommand
  .command('list')
  .description('List all tracked companies')
  .action(() => {
    const companies = db.getAllCompanies();
    if (companies.length === 0) {
      console.log(chalk.gray('No companies yet. Run: career companies add "Stripe" --greenhouse stripe'));
      return;
    }
    console.log(chalk.bold('\n  Companies\n'));
    for (const c of companies) {
      const portals: string[] = [];
      if (c.greenhouse_id) portals.push(`Greenhouse(${c.greenhouse_id})`);
      if (c.lever_id) portals.push(`Lever(${c.lever_id})`);
      if (c.ashby_id) portals.push(`Ashby(${c.ashby_id})`);
      console.log(
        `  ${chalk.bold(String(c.id).padStart(3))}  ${c.name.padEnd(22)} ${chalk.gray(portals.join(' · '))}`
      );
    }
    console.log('');
  });

companyCommand
  .command('remove <id>')
  .description('Remove a company by ID')
  .action((idStr: string) => {
    const id = parseInt(idStr, 10);
    if (isNaN(id)) { console.error(chalk.red('ID must be a number')); process.exit(1); }
    db.deleteCompany(id);
    console.log(chalk.green(`✓ Removed company ID ${id}`));
  });
