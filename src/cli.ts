import 'dotenv/config';
import { Command } from 'commander';
import chalk from 'chalk';
import { analyzeCommand } from './commands/analyze.js';
import { scanCommand } from './commands/scan.js';
import { tailorCommand } from './commands/tailor.js';
import { companyCommand } from './commands/company.js';
import { jobsCommand } from './commands/jobs.js';
import { dashboardCommand } from './commands/dashboard.js';

// Guard: require API key for AI commands
const AI_COMMANDS = new Set(['analyze', 'tailor']);

const program = new Command();

program
  .name('career')
  .description('AI-powered job search co-pilot')
  .version('1.0.0')
  .hook('preAction', (thisCommand) => {
    const name = thisCommand.args[0] ?? '';
    if (AI_COMMANDS.has(name) && !process.env.ANTHROPIC_API_KEY) {
      console.error(chalk.red('ANTHROPIC_API_KEY is not set.'));
      console.error(chalk.gray('Copy .env.example to .env and add your key.'));
      process.exit(1);
    }
  });

program.addCommand(analyzeCommand);
program.addCommand(scanCommand);
program.addCommand(tailorCommand);
program.addCommand(companyCommand);
program.addCommand(jobsCommand);
program.addCommand(dashboardCommand);

// Quick-start hint when run with no arguments
program.action(() => {
  program.help();
});

program.parseAsync(process.argv).catch((err: Error) => {
  console.error(chalk.red(err.message));
  process.exit(1);
});
