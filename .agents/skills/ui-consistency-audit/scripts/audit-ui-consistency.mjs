#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';

const args = process.argv.slice(2);
const jsonMode = args.includes('--json');
const dirIdx = args.indexOf('--dir');
const scopedDir = dirIdx >= 0 && args[dirIdx + 1] ? args[dirIdx + 1] : null;

const REPO_ROOT = process.cwd();
const WEB_SRC = path.join(REPO_ROOT, 'apps', 'web', 'src');
const COSMETICS_FILE = path.join(REPO_ROOT, 'packages', 'rogue-core', 'src', 'cosmetics.ts');

function collectTsxFiles(dir) {
  const results = [];
  if (!fs.existsSync(dir)) return results;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectTsxFiles(full));
    } else if (entry.isFile() && entry.name.endsWith('.tsx')) {
      results.push(full);
    }
  }
  return results;
}

const targetDirs = scopedDir
  ? [path.join(WEB_SRC, scopedDir)]
  : [path.join(WEB_SRC, 'pages'), path.join(WEB_SRC, 'components'), path.join(WEB_SRC, 'layouts')];

const tsxFiles = targetDirs.flatMap(collectTsxFiles);
const scanFiles = [...tsxFiles];
if (!scopedDir && fs.existsSync(COSMETICS_FILE)) {
  scanFiles.push(COSMETICS_FILE);
}

const findings = {
  // P0
  hardcodedLightBg: [],
  boxedSprites: [],
  // P1
  wfBannerUsage: [],
  customSegments: [],
  modalInconsistency: [],
  invalidZIndex: [],
  rawEmojiUi: [],
  // P2
  transitionAll: [],
  focusOutlineNone: [],
  divOnClick: [],
};

const LIGHT_TAILWIND_RE =
  /\bbg-(?:white(?!\/\d+)|slate-(?:50|100)|gray-(?:50|100)|emerald-50|amber-50|rose-50|sky-50|orange-50)\b/;
const LIGHT_HEX_RE =
  /\bbg-(?:\[#(?:fff|ecfdf5|fffbeb|fff7ed|e6faf7|fef3c7|fef2f2|f0f9ff|f5f3ff|fdf4ff|ede9fe|e0f2fe)|gradient-to-\w+\s+from-\[#(?:f0f9ff|fff1f2|f5f3ff|ecfdf5|fffbeb|fdf4ff|fef3c7|fff7ed|fef2f2))/i;
const EMOJI_RE = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;

for (const absPath of scanFiles) {
  const rel = path.relative(REPO_ROOT, absPath).replace(/\\/g, '/');
  const lines = fs.readFileSync(absPath, 'utf8').split(/\r?\n/);

  lines.forEach((line, idx) => {
    const ln = idx + 1;
    const trimmed = line.trim();
    const isComment = trimmed.startsWith('//') || trimmed.startsWith('*') || trimmed.startsWith('{/*');

    // P0: Hardcoded light Tailwind or hex backgrounds without dark: override
    if (
      !isComment &&
      (LIGHT_TAILWIND_RE.test(line) || LIGHT_HEX_RE.test(line)) &&
      !line.includes('dark:') &&
      !line.includes('wf-keep-white') &&
      !line.includes('text-white')
    ) {
      findings.hardcodedLightBg.push({ file: rel, line: ln, text: trimmed.slice(0, 110) });
    }

    // P0: Boxed sprites inside non-button containers
    if (/<(PokemonSprite|ItemSprite|TrainerAvatar)\b/.test(line)) {
      const prev = (lines[idx - 1] || '') + ' ' + (lines[idx - 2] || '');
      if (
        /(rounded-(?:lg|xl|2xl|full)|border).*(bg-\[var\(--wf-bg-card\)\]|bg-slate|bg-white|border-)/.test(prev) &&
        !prev.includes('<button')
      ) {
        findings.boxedSprites.push({ file: rel, line: ln, text: prev.trim().slice(0, 110) });
      }
    }

    if (!absPath.endsWith('.tsx')) return;

    // P1: WfBanner usage (verify no duplicate page header)
    if (!isComment && line.includes('<WfBanner')) {
      findings.wfBannerUsage.push({ file: rel, line: ln, text: trimmed.slice(0, 110) });
    }

    // P1: Custom segment controls not using <WfSegment>
    if (!isComment && /rounded-xl bg-\[var\(--wf-seg-bg\)\] p-1/.test(line)) {
      findings.customSegments.push({ file: rel, line: ln, text: trimmed.slice(0, 110) });
    }

    // P1: Modal overlay z-index & max-w consistency
    if (!isComment && /fixed inset-0/.test(line)) {
      const zClass = line.match(/\bz-(?:\d+|\[[^\]]+\])/)?.[0] || 'none';
      const bgClass = line.match(/\bbg-\S+/)?.[0] || 'none';
      const nextChunk = lines.slice(idx + 1, idx + 8).join(' ');
      const maxW = nextChunk.match(/\bmax-w-\S+/)?.[0] || 'none';
      findings.modalInconsistency.push({
        file: rel,
        line: ln,
        zClass,
        bgClass,
        maxW,
      });
    }

    // P1: Invalid Tailwind z-15 class
    if (!isComment && /\bz-15\b/.test(line)) {
      findings.invalidZIndex.push({ file: rel, line: ln, text: trimmed.slice(0, 110) });
    }

    // P1: Raw emoji in UI TSX
    if (!isComment && EMOJI_RE.test(line)) {
      findings.rawEmojiUi.push({ file: rel, line: ln, text: trimmed.slice(0, 110) });
    }

    // P2: transition-all anti-pattern
    if (!isComment && /\btransition-all\b/.test(line)) {
      findings.transitionAll.push({ file: rel, line: ln, text: trimmed.slice(0, 110) });
    }

    // P2: focus:outline-none without focus-visible:ring
    if (
      !isComment &&
      /focus:outline-none/.test(line) &&
      !/focus-visible:ring|focus:ring/.test(line)
    ) {
      findings.focusOutlineNone.push({ file: rel, line: ln, text: trimmed.slice(0, 110) });
    }

    // P2: Non-backdrop <div onClick>
    if (
      !isComment &&
      /<div\b[^>]*onClick=/.test(line) &&
      !line.includes('stopPropagation') &&
      !line.includes('fixed inset-0')
    ) {
      findings.divOnClick.push({ file: rel, line: ln, text: trimmed.slice(0, 110) });
    }
  });
}

function summarizeByFile(items) {
  const counts = {};
  for (const item of items) {
    counts[item.file] = (counts[item.file] || 0) + 1;
  }
  return Object.entries(counts)
    .sort((a, b) => b[1] - a[1])
    .map(([file, count]) => ({ file, count }));
}

const report = {
  scannedFiles: scanFiles.length,
  summary: {
    p0: {
      hardcodedLightBg: findings.hardcodedLightBg.length,
      boxedSprites: findings.boxedSprites.length,
    },
    p1: {
      wfBannerUsage: findings.wfBannerUsage.length,
      customSegments: findings.customSegments.length,
      modalInconsistency: findings.modalInconsistency.length,
      invalidZIndex: findings.invalidZIndex.length,
      rawEmojiUi: findings.rawEmojiUi.length,
    },
    p2: {
      transitionAll: findings.transitionAll.length,
      focusOutlineNone: findings.focusOutlineNone.length,
      divOnClick: findings.divOnClick.length,
    },
  },
  byFile: {
    hardcodedLightBg: summarizeByFile(findings.hardcodedLightBg),
    rawEmojiUi: summarizeByFile(findings.rawEmojiUi),
    transitionAll: summarizeByFile(findings.transitionAll),
  },
  findings,
};

if (jsonMode) {
  console.log(JSON.stringify(report, null, 2));
  process.exit(0);
}

console.log(`=== UI Consistency Audit (${report.scannedFiles} files scanned) ===`);
console.log('\n[P0] Theme & Project Iron Rules');
console.log(`  - hardcoded-light-bg: ${findings.hardcodedLightBg.length}`);
for (const entry of report.byFile.hardcodedLightBg) {
  console.log(`      ${entry.file}: ${entry.count}`);
}
console.log(`  - boxed-sprite: ${findings.boxedSprites.length}`);
for (const item of findings.boxedSprites) {
  console.log(`      ${item.file}:${item.line}`);
}

console.log('\n[P1] Component, Modal & Icon Consistency');
console.log(`  - wf-banner-usage: ${findings.wfBannerUsage.length}`);
for (const item of findings.wfBannerUsage) {
  console.log(`      ${item.file}:${item.line}`);
}
console.log(`  - custom-segment: ${findings.customSegments.length}`);
for (const item of findings.customSegments) {
  console.log(`      ${item.file}:${item.line}`);
}
console.log(`  - modal-layers: ${findings.modalInconsistency.length}`);
for (const item of findings.modalInconsistency) {
  console.log(`      ${item.file}:${item.line} (${item.zClass}, ${item.bgClass}, ${item.maxW})`);
}
console.log(`  - invalid-z15: ${findings.invalidZIndex.length}`);
for (const item of findings.invalidZIndex) {
  console.log(`      ${item.file}:${item.line}`);
}
console.log(`  - raw-emoji-ui: ${findings.rawEmojiUi.length}`);
for (const entry of report.byFile.rawEmojiUi.slice(0, 10)) {
  console.log(`      ${entry.file}: ${entry.count}`);
}

console.log('\n[P2] Vercel Web Design Guidelines');
console.log(`  - transition-all: ${findings.transitionAll.length}`);
for (const entry of report.byFile.transitionAll) {
  console.log(`      ${entry.file}: ${entry.count}`);
}
console.log(`  - focus-outline-none (no ring): ${findings.focusOutlineNone.length}`);
for (const item of findings.focusOutlineNone) {
  console.log(`      ${item.file}:${item.line}`);
}
console.log(`  - non-backdrop <div onClick>: ${findings.divOnClick.length}`);
for (const item of findings.divOnClick) {
  console.log(`      ${item.file}:${item.line}`);
}
