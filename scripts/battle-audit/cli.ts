import fs from 'node:fs';
import path from 'node:path';
import type {
  AuditCaseResult,
  AuditCategoryId,
  AuditReport,
  AuditRunOptions,
  AuditSuiteDef,
  AuditSuiteResult,
} from './harness.js';
import { abilitiesSuite } from './suites/abilities.js';
import { deepMechanicsSuite } from './suites/deepMechanics.js';
import { fieldConditionsAndItemsSuite } from './suites/fieldConditionsAndItems.js';
import { gimmicksCharmsDoublesSuite } from './suites/gimmicksCharmsDoubles.js';
import { hpSafetySuite } from './suites/hpSafety.js';
import { multiRoundFuzzSuite } from './suites/multiRoundFuzz.js';
import { typesAndMovesSuite } from './suites/typesAndMoves.js';
import { weatherAndTerrainSuite } from './suites/weatherAndTerrain.js';

export const ALL_AUDIT_SUITES: AuditSuiteDef[] = [
  typesAndMovesSuite,
  weatherAndTerrainSuite,
  abilitiesSuite,
  fieldConditionsAndItemsSuite,
  gimmicksCharmsDoublesSuite,
  hpSafetySuite,
  deepMechanicsSuite,
  multiRoundFuzzSuite,
];

interface CliArgs {
  list: boolean;
  categories: Set<AuditCategoryId> | null;
  rounds: number;
  seed: string;
  json: boolean;
  reportPath: string | null;
  failFast: boolean;
  verbose: boolean;
}

function parseArgs(argv: string[]): CliArgs {
  let list = false;
  let categories: Set<AuditCategoryId> | null = null;
  let rounds = 18;
  let seed = 'emerald-rogue-audit-v1';
  let json = false;
  let reportPath: string | null = null;
  let failFast = false;
  let verbose = false;

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--list' || arg === '-l') {
      list = true;
    } else if (arg === '--json') {
      json = true;
    } else if (arg === '--fail-fast') {
      failFast = true;
    } else if (arg === '--verbose' || arg === '-v') {
      verbose = true;
    } else if (arg.startsWith('--category=')) {
      const vals = arg.slice('--category='.length).split(',').map((s) => s.trim()).filter(Boolean) as AuditCategoryId[];
      categories = new Set(vals);
    } else if (arg === '--category' && argv[i + 1]) {
      const vals = argv[++i].split(',').map((s) => s.trim()).filter(Boolean) as AuditCategoryId[];
      categories = new Set(vals);
    } else if (arg.startsWith('--rounds=')) {
      rounds = Math.max(1, Number.parseInt(arg.slice('--rounds='.length), 10) || 18);
    } else if (arg === '--rounds' && argv[i + 1]) {
      rounds = Math.max(1, Number.parseInt(argv[++i], 10) || 18);
    } else if (arg.startsWith('--seed=')) {
      seed = arg.slice('--seed='.length) || seed;
    } else if (arg === '--seed' && argv[i + 1]) {
      seed = argv[++i];
    } else if (arg.startsWith('--report=')) {
      reportPath = arg.slice('--report='.length);
    } else if (arg === '--report' && argv[i + 1]) {
      reportPath = argv[++i];
    }
  }

  return { list, categories, rounds, seed, json, reportPath, failFast, verbose };
}

export async function runBattleAudit(
  selectedSuites: AuditSuiteDef[],
  opts: AuditRunOptions
): Promise<AuditReport> {
  const tAllStart = performance.now();
  const suiteResults: AuditSuiteResult[] = [];
  let totalPassed = 0;
  let totalFailed = 0;
  let stopAll = false;

  for (const suite of selectedSuites) {
    if (stopAll) break;
    const tSuiteStart = performance.now();
    const cases = suite.buildCases(opts);
    const caseResults: AuditCaseResult[] = [];
    let passed = 0;
    let failed = 0;

    for (const c of cases) {
      const tCaseStart = performance.now();
      try {
        await c.run(opts);
        const durationMs = Math.round((performance.now() - tCaseStart) * 10) / 10;
        passed++;
        totalPassed++;
        caseResults.push({
          category: suite.id,
          id: c.id,
          name: c.name,
          tags: c.tags ?? [],
          status: 'pass',
          durationMs,
        });
      } catch (err) {
        const durationMs = Math.round((performance.now() - tCaseStart) * 10) / 10;
        failed++;
        totalFailed++;
        const msg = err instanceof Error ? err.message : String(err);
        caseResults.push({
          category: suite.id,
          id: c.id,
          name: c.name,
          tags: c.tags ?? [],
          status: 'fail',
          durationMs,
          error: msg,
        });
        if (opts.failFast) {
          stopAll = true;
          break;
        }
      }
    }

    suiteResults.push({
      id: suite.id,
      title: suite.title,
      passed,
      failed,
      durationMs: Math.round((performance.now() - tSuiteStart) * 10) / 10,
      cases: caseResults,
    });
  }

  return {
    generatedAt: new Date().toISOString(),
    seed: opts.seed,
    rounds: opts.rounds,
    totalPassed,
    totalFailed,
    totalDurationMs: Math.round((performance.now() - tAllStart) * 10) / 10,
    suites: suiteResults,
  };
}

export function renderMarkdownReport(report: AuditReport): string {
  const lines: string[] = [
    '# 战斗系统多轮综合巡检报告',
    '',
    `- 生成时间: ${report.generatedAt}`,
    `- 随机种子: \`${report.seed}\``,
    `- 多轮压测轮数: ${report.rounds}`,
    `- 总计结果: **${report.totalPassed} 通过 / ${report.totalFailed} 失败**（耗时 ${report.totalDurationMs} ms）`,
    '',
    '## 分模块汇总',
    '',
    '| 模块 ID | 模块名称 | 通过 | 失败 | 耗时 (ms) |',
    '| --- | --- | ---: | ---: | ---: |',
  ];

  for (const s of report.suites) {
    lines.push(`| \`${s.id}\` | ${s.title} | ${s.passed} | ${s.failed} | ${s.durationMs} |`);
  }

  const failures = report.suites.flatMap((s) => s.cases.filter((c) => c.status === 'fail'));
  if (failures.length > 0) {
    lines.push('', '## 失败明细', '');
    for (const f of failures) {
      lines.push(`- **[${f.category}] ${f.id}** (${f.name}): \`${f.error}\``);
    }
  } else {
    lines.push('', '## 用例覆盖明细', '');
    for (const s of report.suites) {
      lines.push(`### ${s.title} (\`${s.id}\`)`);
      for (const c of s.cases) {
        lines.push(`- [x] \`${c.id}\` ${c.name} (${c.durationMs} ms)`);
      }
      lines.push('');
    }
  }

  return lines.join('\n');
}

async function main() {
  const args = parseArgs(process.argv.slice(2));

  if (args.list) {
    console.log('Available battle audit categories:');
    for (const s of ALL_AUDIT_SUITES) {
      const sampleCount = s.buildCases({
        rounds: args.rounds,
        seed: args.seed,
        verbose: false,
        failFast: false,
      }).length;
      console.log(`  - ${s.id.padEnd(18)} (${sampleCount} cases) ${s.title}`);
      console.log(`    ${s.description}`);
    }
    console.log('\nUsage: pnpm audit:battle [--category=types-moves,weather-terrain] [--rounds=24] [--seed=my-seed] [--report=path.md|path.json] [--json] [--verbose] [--fail-fast]');
    return;
  }

  const selected = args.categories
    ? ALL_AUDIT_SUITES.filter((s) => args.categories!.has(s.id))
    : ALL_AUDIT_SUITES;

  if (selected.length === 0) {
    console.error(`Unknown category filter. Use --list to view valid categories.`);
    process.exit(1);
  }

  const report = await runBattleAudit(selected, {
    rounds: args.rounds,
    seed: args.seed,
    verbose: args.verbose,
    failFast: args.failFast,
  });

  if (args.reportPath) {
    const absPath = path.resolve(args.reportPath);
    fs.mkdirSync(path.dirname(absPath), { recursive: true });
    const content = absPath.endsWith('.json')
      ? JSON.stringify(report, null, 2)
      : renderMarkdownReport(report);
    fs.writeFileSync(absPath, content, 'utf8');
  }

  if (args.json) {
    console.log(JSON.stringify(report, null, 2));
  } else {
    console.log(`\n=== Emerald Rogue Battle Audit (seed=${report.seed}, rounds=${report.rounds}) ===`);
    for (const s of report.suites) {
      const badge = s.failed === 0 ? 'PASS' : 'FAIL';
      console.log(`[${badge}] ${s.id.padEnd(17)} ${s.passed}/${s.passed + s.failed} passed (${s.durationMs}ms) - ${s.title}`);
      for (const c of s.cases) {
        if (c.status === 'fail' || args.verbose) {
          const tag = c.status === 'pass' ? '  OK  ' : ' FAIL ';
          console.log(`  ${tag} ${c.id}: ${c.name} (${c.durationMs}ms)`);
          if (c.error) {
            console.log(`         -> ${c.error}`);
          }
        }
      }
    }
    console.log(`\nTotal: ${report.totalPassed} passed, ${report.totalFailed} failed in ${report.totalDurationMs}ms`);
    if (args.reportPath) {
      console.log(`Report saved to: ${path.resolve(args.reportPath)}`);
    }
  }

  if (report.totalFailed > 0) {
    process.exit(1);
  }
}

void main();
