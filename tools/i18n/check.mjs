/**
 * Compares the French texts with those of both applications: `npm run i18n:check`.
 * Fails when one is missing, no longer used, or has lost a placeholder such as `{$count}`.
 */
import { execFileSync } from 'node:child_process';
import { readFile } from 'node:fs/promises';

const FRENCH = 'libs/core/localization/fr.json';
const OUTPUT = '.angular/i18n';

const texts = {};
for (const app of ['web', 'mobile']) {
  execFileSync(
    process.execPath,
    ['node_modules/@angular/cli/bin/ng.js', 'extract-i18n', app, '--format=json', `--output-path=${OUTPUT}`],
    { stdio: ['ignore', 'ignore', 'inherit'] },
  );
  Object.assign(texts, JSON.parse(await readFile(`${OUTPUT}/messages.json`, 'utf8')).translations);
}
const french = JSON.parse(await readFile(FRENCH, 'utf8'));
const placeholders = (text) => (text.match(/\{\$\w+\}/g) ?? []).sort().join();

const problems = [
  ...Object.entries(texts).flatMap(([id, text]) => {
    if (!french[id]) return `Missing:  ${JSON.stringify(id)}: ${JSON.stringify(text)}`;
    return placeholders(french[id]) === placeholders(text) ? [] : `Placeholders differ: ${id} ${text}`;
  }),
  ...Object.keys(french)
    .filter((id) => !(id in texts))
    .map((id) => `Not used: ${JSON.stringify(id)}: ${JSON.stringify(french[id])}`),
];
problems.forEach((problem) => console.error(problem));
console.log(`${Object.keys(texts).length} texts, ${problems.length} problems in ${FRENCH}`);
process.exitCode = problems.length > 0 ? 1 : 0;
