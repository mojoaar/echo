import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const version = process.argv[2]?.replace(/^v/, '');
if (!version) {
  console.error('usage: node scripts/release-notes.mjs <version>');
  process.exit(1);
}

const changelog = readFileSync(join(root, 'CHANGELOG.md'), 'utf8');
const heading = `## [${version}]`;
const start = changelog.indexOf(heading);
if (start === -1) {
  console.error(`release notes not found for version ${version}`);
  process.exit(1);
}

const sectionStart = changelog.indexOf('\n', start);
const next = changelog.indexOf('\n## ', sectionStart);
const body = changelog
  .slice(sectionStart + 1, next === -1 ? undefined : next)
  .trim();

if (!body) {
  console.error(`release notes are empty for version ${version}`);
  process.exit(1);
}

console.log(body);
