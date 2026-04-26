import { Command } from 'commander';
import { render } from 'ink';
import React from 'react';
import { Dashboard } from '../ui/Dashboard.js';

export const dashboardCommand = new Command('dashboard')
  .alias('dash')
  .description('Open the interactive terminal dashboard')
  .action(async () => {
    const { waitUntilExit } = render(React.createElement(Dashboard));
    await waitUntilExit();
  });
