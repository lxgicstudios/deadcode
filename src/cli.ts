#!/usr/bin/env node

import { findDeadCode } from './index.js';
import { relative } from 'path';

const args = process.argv.slice(2);

const HELP = `
deadcode - Find unused exports and dead code in JS/TS projects

USAGE:
  npx @lxgicstudios/deadcode                   Scan current directory
  npx @lxgicstudios/deadcode <dir>             Scan specific directory
  npx @lxgicstudios/deadcode --ignore <pat>    Ignore files matching pattern

OPTIONS:
  -d, --dir <directory>    Directory to scan (default: current)
  -i, --ignore <pattern>   Ignore files matching pattern (can use multiple)
  --json                   Output as JSON
  -q, --quiet              Only show count, not details
  -h, --help               Show this help message
  -v, --version            Show version

EXAMPLES:
  npx @lxgicstudios/deadcode
  npx @lxgicstudios/deadcode src/
  npx @lxgicstudios/deadcode --ignore test --ignore mock
  npx @lxgicstudios/deadcode --json > dead-code-report.json

WHAT IT FINDS:
  - Exported functions that are never imported
  - Exported constants that are never used
  - Exported classes that are never instantiated
  - Exported types/interfaces that are never referenced

WHAT IT SKIPS:
  - node_modules, dist, build directories
  - Index files (usually re-export hubs)
  - Test files (.test.ts, .spec.ts)

Built by LXGIC Studios · https://github.com/lxgicstudios/deadcode
`;

function colorize(text: string, color: string): string {
  const colors: Record<string, string> = {
    red: '\x1b[31m',
    green: '\x1b[32m',
    yellow: '\x1b[33m',
    blue: '\x1b[34m',
    cyan: '\x1b[36m',
    dim: '\x1b[2m',
    reset: '\x1b[0m',
  };
  return `${colors[color] || ''}${text}${colors.reset}`;
}

function printError(msg: string): void {
  console.error(colorize('✗ ', 'red') + msg);
}

function printSuccess(msg: string): void {
  console.log(colorize('✓ ', 'green') + msg);
}

function printInfo(msg: string): void {
  console.log(colorize('ℹ ', 'blue') + msg);
}

function printWarning(msg: string): void {
  console.log(colorize('⚠ ', 'yellow') + msg);
}

function getArg(flags: string[]): string | undefined {
  for (const flag of flags) {
    const idx = args.indexOf(flag);
    if (idx !== -1 && args[idx + 1]) {
      return args[idx + 1];
    }
  }
  return undefined;
}

function getAllArgs(flags: string[]): string[] {
  const values: string[] = [];
  for (const flag of flags) {
    let idx = args.indexOf(flag);
    while (idx !== -1) {
      if (args[idx + 1] && !args[idx + 1].startsWith('-')) {
        values.push(args[idx + 1]);
      }
      idx = args.indexOf(flag, idx + 1);
    }
  }
  return values;
}

function hasFlag(flags: string[]): boolean {
  return flags.some(f => args.includes(f));
}

async function main(): Promise<void> {
  if (hasFlag(['-h', '--help'])) {
    console.log(HELP);
    process.exit(0);
  }

  if (hasFlag(['-v', '--version'])) {
    console.log('1.0.0');
    process.exit(0);
  }

  // Get directory
  let dir = getArg(['-d', '--dir']);
  if (!dir) {
    // Check for positional arg
    const positional = args.find(a => !a.startsWith('-'));
    dir = positional || process.cwd();
  }

  const ignorePatterns = getAllArgs(['-i', '--ignore']);
  const jsonOutput = hasFlag(['--json']);
  const quiet = hasFlag(['-q', '--quiet']);

  if (!jsonOutput) {
    printInfo(`Scanning ${colorize(dir, 'cyan')} for dead code...`);
  }

  try {
    const result = findDeadCode(dir, { ignorePatterns });

    if (jsonOutput) {
      console.log(JSON.stringify(result, null, 2));
      process.exit(result.unusedExports.length > 0 ? 1 : 0);
    }

    console.log('');
    printInfo(`Scanned ${colorize(result.filesScanned.toString(), 'cyan')} files`);
    printInfo(`Found ${colorize(result.totalExports.toString(), 'cyan')} exports, ${colorize(result.totalImports.toString(), 'cyan')} imports`);
    console.log('');

    if (result.unusedExports.length === 0) {
      printSuccess('No dead code found! 🎉');
      process.exit(0);
    }

    printWarning(`Found ${colorize(result.unusedExports.length.toString(), 'yellow')} potentially unused exports:`);
    console.log('');

    if (!quiet) {
      // Group by file
      const byFile = new Map<string, typeof result.unusedExports>();
      for (const exp of result.unusedExports) {
        const relPath = relative(process.cwd(), exp.file);
        if (!byFile.has(relPath)) {
          byFile.set(relPath, []);
        }
        byFile.get(relPath)!.push(exp);
      }

      for (const [file, exports] of byFile) {
        console.log(colorize(file, 'cyan'));
        for (const exp of exports) {
          const typeColor = exp.type === 'function' ? 'yellow' :
                           exp.type === 'class' ? 'blue' :
                           exp.type === 'type' || exp.type === 'interface' ? 'cyan' : 'green';
          console.log(`  L${exp.line}: ${colorize(exp.type, typeColor)} ${colorize(exp.name, 'dim')}`);
        }
        console.log('');
      }
    }

    console.log(colorize('Note: ', 'dim') + 'Some exports may be used dynamically or externally. Review before deleting.');
    process.exit(1);

  } catch (err) {
    printError(err instanceof Error ? err.message : 'Unknown error');
    process.exit(1);
  }
}

main().catch(err => {
  printError(err.message || 'An unexpected error occurred');
  process.exit(1);
});
