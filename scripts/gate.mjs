// The approver. Plain code on purpose: it passes only on explicit evidence.
// Anything missing, skipped, malformed or contradictory is a failure.
import { appendFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

export const JOBS = ['tests', 'dependencies', 'review', 'security', 'privacy'];
export const REVIEWERS = ['review', 'security', 'privacy'];

function parseVerdict(raw) {
  let value;
  try {
    value = JSON.parse(raw);
  } catch {
    return { error: 'no readable verdict' };
  }
  if (value === null || typeof value !== 'object' || !Array.isArray(value.findings)) {
    return { error: 'malformed verdict' };
  }
  if (value.verdict !== 'pass' && value.verdict !== 'fail') return { error: 'unknown verdict' };
  return { value };
}

export function evaluate({ needs, enabled }) {
  const reasons = [];
  const findings = [];
  // Only problems in the code are worth a fix round, not outages or usage limits.
  let fixable = needs?.tests?.result === 'failure';
  if (enabled !== 'true') reasons.push('pipeline is switched off (PIPELINE_ENABLED is not "true")');

  for (const job of JOBS) {
    const result = needs?.[job]?.result ?? 'missing';
    if (result !== 'success') reasons.push(`${job}: job result was ${result}`);
  }
  for (const job of REVIEWERS) {
    const { value, error } = parseVerdict(needs?.[job]?.outputs?.verdict);
    if (error) {
      reasons.push(`${job}: ${error}`);
      continue;
    }
    for (const finding of value.findings) findings.push({ job, ...finding });
    if (value.verdict === 'fail') {
      reasons.push(`${job}: verdict was fail`);
      fixable = true;
    } else if (value.findings.some((f) => f?.severity !== 'note')) {
      reasons.push(`${job}: said pass but reported a blocking finding`);
      fixable = true;
    }
  }
  return { pass: reasons.length === 0, reasons, findings, fixable };
}

// Reviewer text is influenced by the PR, so make it inert before posting it.
function inert(text, max = 600) {
  return String(text ?? '')
    .replace(/\s+/g, ' ')
    .replace(/[<>`|[\]]/g, ' ')
    .replace(/@/g, '@\u200b')
    .slice(0, max);
}

export function render({ pass, reasons, findings }) {
  const lines = [`## Gate: ${pass ? 'passed' : 'blocked'}`, ''];
  for (const reason of reasons) lines.push(`- ${inert(reason)}`);
  if (findings.length) lines.push('', '### Findings', '');
  for (const f of findings.slice(0, 30)) {
    const where = f.file ? ` ${inert(f.file, 200)}${Number.isInteger(f.line) ? `:${f.line}` : ''}` : '';
    lines.push(`- **${f.job}** (${inert(f.severity, 20)})${where}: ${inert(f.problem)}`);
  }
  if (findings.length > 30) lines.push(`- and ${findings.length - 30} more`);
  return `${lines.join('\n')}\n`;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  let needs;
  try {
    needs = JSON.parse(process.env.NEEDS);
  } catch {
    needs = {};
  }
  const outcome = evaluate({ needs, enabled: process.env.PIPELINE_ENABLED });
  const report = render(outcome);
  console.log(report);
  if (process.argv[2]) writeFileSync(process.argv[2], report);
  if (process.env.GITHUB_OUTPUT) {
    appendFileSync(process.env.GITHUB_OUTPUT, `fixable=${outcome.fixable}\n`);
  }
  process.exitCode = outcome.pass ? 0 : 1;
}
