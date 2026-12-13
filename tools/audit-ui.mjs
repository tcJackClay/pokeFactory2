#!/usr/bin/env node
/**
 * PokeFactory Automated UI Visual & Structural Audit Gate
 * Zero-dependency Node ESM script.
 *
 * Usage:
 *   node tools/audit-ui.mjs            # Human-readable audit report + 0-100 health score
 *   node tools/audit-ui.mjs --json     # Machine-readable JSON output
 *   node tools/audit-ui.mjs --strict   # Exit 1 if score < 95 or P0 > 0
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

const args = new Set(process.argv.slice(2));
const AS_JSON = args.has('--json');
const STRICT = args.has('--strict');

const THEME_CSS = 'bundle/starpoint-theme.css';
const SHELL_JS = 'bundle/starpoint-shell.js';
const CUSTOM_JS_FILES = [
  'bundle/coop-raid.js',
  'bundle/iv-ev.js',
  'bundle/rocket-market.js',
  'bundle/daily-gym.js',
  'bundle/activity-hub.js',
  'bundle/abilities.js',
  'bundle/held-items.js',
  'bundle/mega-gear.js',
  'bundle/natures-mints.js',
  'bundle/rocket-quota.js',
];

const INLINE_STYLE_BASELINE = 58;
const INLINE_STYLE_MAX_TARGET = 11; // >= 80% reduction from 58
const MAX_SATURATION = 48;          // HSL S <= 48% for chromatic UI colors
const MAX_DARK_BTN_L = 58;          // Dark button surface L <= 58%
const MIN_CHROMA_SPREAD = 36;       // Ignore near-neutral dark charcoals / near-whites (max-min < 36/255)

function readRel(rel) {
  const full = path.join(ROOT, rel);
  return fs.existsSync(full) ? fs.readFileSync(full, 'utf8') : null;
}

function rgbToHsl(r, g, b) {
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const spread = max - min;
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const maxn = max / 255;
  const minn = min / 255;
  const l = (maxn + minn) / 2;
  let h = 0;
  let s = 0;
  if (spread !== 0) {
    const d = maxn - minn;
    s = l > 0.5 ? d / (2 - maxn - minn) : d / (maxn + minn);
    switch (max) {
      case r: h = ((gn - bn) / d + (gn < bn ? 6 : 0)); break;
      case g: h = ((bn - rn) / d + 2); break;
      default: h = ((rn - gn) / d + 4); break;
    }
    h *= 60;
  }
  return { h: Math.round(h), s: Math.round(s * 100), l: Math.round(l * 100), spread };
}

function parseColorLiteral(token) {
  if (token.startsWith('#')) {
    const hex = token.slice(1);
    let r, g, b, a = 1;
    if (hex.length === 3 || hex.length === 4) {
      r = parseInt(hex[0] + hex[0], 16);
      g = parseInt(hex[1] + hex[1], 16);
      b = parseInt(hex[2] + hex[2], 16);
      if (hex.length === 4) a = parseInt(hex[3] + hex[3], 16) / 255;
    } else if (hex.length === 6 || hex.length === 8) {
      r = parseInt(hex.slice(0, 2), 16);
      g = parseInt(hex.slice(2, 4), 16);
      b = parseInt(hex.slice(4, 6), 16);
      if (hex.length === 8) a = parseInt(hex.slice(6, 8), 16) / 255;
    } else {
      return null;
    }
    return { r, g, b, a, ...rgbToHsl(r, g, b) };
  }
  const m = token.match(/^rgba?\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})(?:\s*,\s*([0-9.]+))?\s*\)$/i);
  if (m) {
    const r = Number(m[1]);
    const g = Number(m[2]);
    const b = Number(m[3]);
    const a = m[4] !== undefined ? Number(m[4]) : 1;
    if (r > 255 || g > 255 || b > 255) return null;
    return { r, g, b, a, ...rgbToHsl(r, g, b) };
  }
  return null;
}

function checkCssBraceBalance(css) {
  let depth = 0;
  let inComment = false;
  let inStr = null;
  for (let i = 0; i < css.length; i++) {
    const ch = css[i];
    const next = css[i + 1];
    if (inComment) {
      if (ch === '*' && next === '/') { inComment = false; i++; }
      continue;
    }
    if (inStr) {
      if (ch === '\\') { i++; continue; }
      if (ch === inStr) inStr = null;
      continue;
    }
    if (ch === '/' && next === '*') { inComment = true; i++; continue; }
    if (ch === '"' || ch === "'") { inStr = ch; continue; }
    if (ch === '{') depth++;
    else if (ch === '}') depth--;
  }
  return depth;
}

function stripCssComments(css) {
  return css.replace(/\/\*[\s\S]*?\*\//g, m => m.replace(/[^\n]/g, ' '));
}

function findLineNumber(text, index) {
  let line = 1;
  for (let i = 0; i < index; i++) {
    if (text[i] === '\n') line++;
  }
  return line;
}

const p0Issues = [];
const highSatTheme = [];
const highSatJs = [];
const darkBtnBright = [];
const inlineStylesByFile = {};
let totalInlineStyles = 0;
const assetErrors = [];
const deadScreens = [];
const warnings = [];

// 1. Governance doc & color-scheme check
const hasGovDoc = fs.existsSync(path.join(ROOT, 'docs/UI_GOVERNANCE.md'));
if (!hasGovDoc) {
  warnings.push('Missing docs/UI_GOVERNANCE.md');
}

const indexHtml = readRel('index.html') || '';
const bootJs = readRel('boot.js') || '';
const themeCss = readRel(THEME_CSS);
const shellJs = readRel(SHELL_JS);

if (!themeCss) {
  p0Issues.push({ rule: 'missing-theme', file: THEME_CSS, msg: 'bundle/starpoint-theme.css not found' });
}
if (!shellJs) {
  p0Issues.push({ rule: 'missing-shell', file: SHELL_JS, msg: 'bundle/starpoint-shell.js not found' });
}

// 2. CSS brace balance (P0)
if (themeCss) {
  const balance = checkCssBraceBalance(themeCss);
  if (balance !== 0) {
    p0Issues.push({ rule: 'css-braces', file: THEME_CSS, msg: `Unbalanced CSS braces (delta=${balance})` });
  }
}

// 3. Index / boot / topbar Option A & 430px portrait guardrails (P0)
if (!indexHtml.includes('--phone-w: 430px')) {
  p0Issues.push({ rule: 'portrait-width', file: 'index.html', msg: 'Missing --phone-w: 430px root variable' });
}
if (!indexHtml.includes('name="color-scheme"')) {
  warnings.push('index.html missing <meta name="color-scheme" content="dark light">');
}
if (!bootJs.includes('/bundle/starpoint-theme.css')) {
  p0Issues.push({ rule: 'theme-load', file: 'boot.js', msg: 'boot.js does not load /bundle/starpoint-theme.css' });
}
if (shellJs && (!shellJs.includes('wf-tb-ball-pill') || !shellJs.includes('wf-tb-gold-pill') || !shellJs.includes('fmtK'))) {
  p0Issues.push({ rule: 'topbar-option-a', file: SHELL_JS, msg: 'Option A topbar pill hooks missing in starpoint-shell.js' });
}

// 4. Scan theme CSS for saturation, dark button lightness, 100vw, desktop breakpoints, unlocked fixed, html.px guard
if (themeCss) {
  const lines = themeCss.split(/\r?\n/);
  lines.forEach((line, idx) => {
    const ln = idx + 1;
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('/*') || trimmed.startsWith('*')) return;
    if (line.includes('@audit-allow-color')) return;

    // 100vw check (P0)
    if (/\b100vw\b/i.test(line)) {
      p0Issues.push({ rule: 'no-100vw', file: THEME_CSS, line: ln, msg: `Forbidden 100vw found: ${trimmed}` });
    }

    // Desktop breakpoint check (P0) — allow 431px frame border only
    const mq = line.match(/@media[^{]*min-width\s*:\s*(\d+)px/i);
    if (mq && Number(mq[1]) >= 600) {
      p0Issues.push({ rule: 'no-desktop-bp', file: THEME_CSS, line: ln, msg: `Forbidden desktop breakpoint >= 600px: ${trimmed}` });
    }

    // Color saturation check
    const colorMatches = line.match(/#[0-9a-fA-F]{3,8}\b|rgba?\(\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*\d{1,3}(?:\s*,\s*[0-9.]+)?\s*\)/g) || [];
    for (const c of colorMatches) {
      const parsed = parseColorLiteral(c);
      if (!parsed) continue;
      if (parsed.a <= 0.14) continue; // ultra-faint translucent tint/glow
      if (parsed.spread < MIN_CHROMA_SPREAD) continue; // neutral gray/charcoal/off-white
      if (parsed.s > MAX_SATURATION) {
        highSatTheme.push({ file: THEME_CSS, line: ln, color: c, hsl: `${parsed.h}°/${parsed.s}%/${parsed.l}%`, snippet: trimmed.slice(0, 90) });
      }
    }
  });

  // Check rule blocks for unlocked position: fixed and bright dark-mode buttons
  const cleanCss = stripCssComments(themeCss);
  const blockRe = /([^{}@]+)\{([^{}]+)\}/g;
  let m;
  while ((m = blockRe.exec(cleanCss)) !== null) {
    const selector = m[1].trim();
    const body = m[2];
    const startLine = findLineNumber(cleanCss, m.index);

    if (/position\s*:\s*fixed\b/i.test(body)) {
      const hasWidthLock = /var\(--phone-w|430px|max-width\s*:\s*min\(/i.test(body);
      const isAllowedFloating = /@audit-allow-fixed/i.test(themeCss.slice(Math.max(0, m.index - 120), m.index + m[0].length));
      if (!hasWidthLock && !isAllowedFloating) {
        p0Issues.push({ rule: 'unlocked-fixed', file: THEME_CSS, line: startLine, msg: `position:fixed without 430px width lock on selector: ${selector.slice(0, 70)}` });
      }
    }

    // Dark-mode primary/active button background lightness check (L <= 58%)
    const isDarkBtn = !selector.includes('data-theme="light"') &&
      /(\.wf-btn-(gold|cyan|emerald|accent|rose|danger)|\.btn\.primary|\.btn\.gold|\.side-nav\s*>\s*button\.active|\.nav-hq-btn)/.test(selector) &&
      !selector.includes('::before') && !selector.includes('::after');
    if (isDarkBtn) {
      const bgLines = body.split(';').filter(d => /^\s*background(-color)?\s*:/i.test(d));
      for (const decl of bgLines) {
        const cols = decl.match(/#[0-9a-fA-F]{3,8}\b|rgba?\([^)]+\)/g) || [];
        for (const c of cols) {
          const p = parseColorLiteral(c);
          if (p && p.spread >= MIN_CHROMA_SPREAD && p.l > MAX_DARK_BTN_L) {
            darkBtnBright.push({ file: THEME_CSS, line: startLine, selector: selector.slice(0, 60), color: c, l: p.l });
          }
        }
      }
    }
  }

  // html.px isolation check
  const requiredPxGuards = [
    { name: 'active dock tab :root.px override', re: /:root\.px\s+\.side-nav\s*>\s*button\.active:not\(#_\)/ },
    { name: '.btn.primary :root.px override', re: /:root\.px\s+\.btn\.primary:not\(#_\)/ },
    { name: '#options-btn :root.px override', re: /:root\.px\s+#topbar\s+#options-btn:not\(#_\)/ },
    { name: '.wf-btn :root.px override', re: /:root\.px\s+\.wf-btn:not\(#_\)/ },
  ];
  for (const g of requiredPxGuards) {
    if (!g.re.test(themeCss)) {
      p0Issues.push({ rule: 'html-px-guard', file: THEME_CSS, msg: `Missing ${g.name}` });
    }
  }
}

// 5. Scan 10 custom JS modules for high-sat hardcoded colors, inline styles, 100vw, desktop breakpoints
for (const rel of CUSTOM_JS_FILES) {
  const txt = readRel(rel);
  if (!txt) {
    p0Issues.push({ rule: 'missing-module', file: rel, msg: 'Custom JS module missing' });
    continue;
  }
  const lines = txt.split(/\r?\n/);
  let fileInlineCount = 0;
  lines.forEach((line, idx) => {
    const ln = idx + 1;
    const trimmed = line.trim();
    if (trimmed.startsWith('//') || trimmed.startsWith('*')) return;

    // Inline styles
    const inlineMatches = line.match(/\bstyle="[^"]*"|\bstyle='[^']*'/g) || [];
    if (inlineMatches.length && !line.includes('@audit-allow-inline')) {
      fileInlineCount += inlineMatches.length;
    }

    if (/\b100vw\b/i.test(line)) {
      p0Issues.push({ rule: 'no-100vw', file: rel, line: ln, msg: `Forbidden 100vw in JS: ${trimmed.slice(0, 80)}` });
    }

    if (line.includes('@audit-allow-color')) return;
    // Skip URL/id hash fragments or non-color strings like `#${id}`
    const colorMatches = line.match(/#[0-9a-fA-F]{3,8}\b|rgba?\(\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*\d{1,3}(?:\s*,\s*[0-9.]+)?\s*\)/g) || [];
    for (const c of colorMatches) {
      // Skip 3-digit pure numbers like #150 or #001 (dex numbers in strings)
      if (/^#\d{3}$/.test(c)) continue;
      // Skip CSS ID selectors in JS query strings like #fff? No, check context
      const parsed = parseColorLiteral(c);
      if (!parsed) continue;
      if (parsed.a <= 0.14) continue;
      if (parsed.spread < MIN_CHROMA_SPREAD) continue;
      if (parsed.s > MAX_SATURATION) {
        highSatJs.push({ file: rel, line: ln, color: c, hsl: `${parsed.h}°/${parsed.s}%/${parsed.l}%`, snippet: trimmed.slice(0, 90) });
      }
    }
  });
  inlineStylesByFile[rel] = fileInlineCount;
  totalInlineStyles += fileInlineCount;
}

// 6. Asset existence verification (P0)
const assetScanFiles = [THEME_CSS, SHELL_JS, ...CUSTOM_JS_FILES];
const checkedAssets = new Set();
for (const rel of assetScanFiles) {
  const txt = readRel(rel);
  if (!txt) continue;
  const re = /['"`(](\/?assets\/[a-zA-Z0-9_./-]+\.(?:png|svg|jpg|jpeg|webp|gif))['"`)]/g;
  let m;
  while ((m = re.exec(txt)) !== null) {
    const assetRel = m[1].replace(/^\//, '');
    if (assetRel.includes('${') || checkedAssets.has(assetRel)) continue;
    checkedAssets.add(assetRel);
    if (!fs.existsSync(path.join(ROOT, assetRel))) {
      assetErrors.push({ file: rel, asset: assetRel });
      p0Issues.push({ rule: 'asset-404', file: rel, msg: `Missing referenced asset: ${assetRel}` });
    }
  }
}

// 7. Structural check: data-screen targets exist in boot.js
const declaredScreens = new Set();
for (const m of bootJs.matchAll(/id="screen-([a-z0-9-]+)"/gi)) {
  declaredScreens.add(m[1]);
}
for (const rel of ['boot.js', SHELL_JS, ...CUSTOM_JS_FILES]) {
  const txt = readRel(rel);
  if (!txt) continue;
  for (const m of txt.matchAll(/data-screen="([a-z0-9-]+)"/gi)) {
    const target = m[1];
    if (!declaredScreens.has(target)) {
      deadScreens.push({ file: rel, target });
      p0Issues.push({ rule: 'dead-screen', file: rel, msg: `data-screen="${target}" has no matching #screen-${target} in boot.js` });
    }
  }
}

// 8. Calculate 0-100 UI Health Score
let score = 100;
const deductions = [];

if (p0Issues.length) {
  const d = Math.min(60, p0Issues.length * 15);
  score -= d;
  deductions.push(`P0 red-line issues (${p0Issues.length}): -${d}`);
}
if (highSatTheme.length) {
  const d = Math.min(25, highSatTheme.length * 2);
  score -= d;
  deductions.push(`Theme CSS high-saturation colors (${highSatTheme.length}): -${d}`);
}
if (highSatJs.length) {
  const d = Math.min(25, highSatJs.length);
  score -= d;
  deductions.push(`Custom JS high-saturation colors (${highSatJs.length}): -${d}`);
}
if (darkBtnBright.length) {
  const d = Math.min(12, darkBtnBright.length * 3);
  score -= d;
  deductions.push(`Dark button L > ${MAX_DARK_BTN_L}% (${darkBtnBright.length}): -${d}`);
}
if (totalInlineStyles > INLINE_STYLE_MAX_TARGET) {
  const excess = totalInlineStyles - INLINE_STYLE_MAX_TARGET;
  const d = Math.min(20, excess);
  score -= d;
  deductions.push(`Excess inline styles (${totalInlineStyles} > target ${INLINE_STYLE_MAX_TARGET}): -${d}`);
}
if (warnings.length) {
  const d = Math.min(10, warnings.length * 3);
  score -= d;
  deductions.push(`Governance/metadata warnings (${warnings.length}): -${d}`);
}

score = Math.max(0, Math.min(100, score));
const inlineReductionPct = Math.round(((INLINE_STYLE_BASELINE - totalInlineStyles) / INLINE_STYLE_BASELINE) * 100);

const report = {
  score,
  passed: score >= 95 && p0Issues.length === 0,
  summary: {
    p0Count: p0Issues.length,
    highSatThemeCount: highSatTheme.length,
    highSatJsCount: highSatJs.length,
    darkBtnBrightCount: darkBtnBright.length,
    totalInlineStyles,
    inlineStyleBaseline: INLINE_STYLE_BASELINE,
    inlineReductionPct,
    checkedAssetsCount: checkedAssets.size,
    asset404Count: assetErrors.length,
    deadScreenCount: deadScreens.length,
    warningsCount: warnings.length,
  },
  deductions,
  p0Issues,
  warnings,
  highSatTheme,
  highSatJs,
  darkBtnBright,
  inlineStylesByFile,
};

if (AS_JSON) {
  console.log(JSON.stringify(report, null, 2));
} else {
  console.log('============================================================');
  console.log(` PokeFactory UI Audit Score: ${score} / 100  [${report.passed ? 'PASS' : 'NEEDS WORK'}]`);
  console.log('============================================================');
  console.log(` P0 Red-Line Issues       : ${p0Issues.length} (target: 0)`);
  console.log(` Theme CSS High-Sat (>48%): ${highSatTheme.length} (target: 0)`);
  console.log(` Custom JS High-Sat (>48%): ${highSatJs.length} (target: 0)`);
  console.log(` Dark Button L > 58%      : ${darkBtnBright.length} (target: 0)`);
  console.log(` Custom JS Inline Styles  : ${totalInlineStyles} / baseline ${INLINE_STYLE_BASELINE} (${inlineReductionPct}% reduced, target <= ${INLINE_STYLE_MAX_TARGET})`);
  console.log(` Checked Static Assets    : ${checkedAssets.size} (404s: ${assetErrors.length})`);
  console.log(` Dead data-screen Links   : ${deadScreens.length}`);
  console.log(` Governance Warnings      : ${warnings.length}`);
  if (deductions.length) {
    console.log('\nDeductions:');
    deductions.forEach(d => console.log(`  - ${d}`));
  }
  if (p0Issues.length) {
    console.log('\n[P0 RED-LINE VIOLATIONS]:');
    p0Issues.forEach(i => console.log(`  ! ${i.file}${i.line ? ':' + i.line : ''} [${i.rule}] ${i.msg}`));
  }
  if (warnings.length) {
    console.log('\n[WARNINGS]:');
    warnings.forEach(w => console.log(`  * ${w}`));
  }
  if (highSatTheme.length) {
    console.log(`\n[Theme CSS High-Saturation Colors] (${highSatTheme.length}):`);
    highSatTheme.slice(0, 20).forEach(i => console.log(`  - ${i.file}:${i.line} ${i.color} (HSL ${i.hsl}) | ${i.snippet}`));
    if (highSatTheme.length > 20) console.log(`  ... and ${highSatTheme.length - 20} more`);
  }
  if (highSatJs.length) {
    console.log(`\n[Custom JS High-Saturation Colors] (${highSatJs.length}):`);
    highSatJs.slice(0, 25).forEach(i => console.log(`  - ${i.file}:${i.line} ${i.color} (HSL ${i.hsl}) | ${i.snippet}`));
    if (highSatJs.length > 25) console.log(`  ... and ${highSatJs.length - 25} more`);
  }
  if (darkBtnBright.length) {
    console.log(`\n[Dark Buttons Exceeding L <= ${MAX_DARK_BTN_L}%] (${darkBtnBright.length}):`);
    darkBtnBright.forEach(i => console.log(`  - ${i.file}:${i.line} ${i.color} (L=${i.l}%) on ${i.selector}`));
  }
  console.log('\n[Inline Styles Per Custom JS Module]:');
  Object.entries(inlineStylesByFile).forEach(([f, c]) => {
    console.log(`  - ${f.padEnd(28)} : ${c}`);
  });
}

if (STRICT && !report.passed) {
  process.exit(1);
}
