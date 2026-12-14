import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

const files = execFileSync('git', ['ls-files', '--cached', '--others', '--exclude-standard', '-z'], {encoding:'utf8'}).split('\0').filter(Boolean);
const patterns = [
  /RGAPI-[a-f0-9]{8}-[a-f0-9-]{27}/i,
  /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/,
  /(?:gh[pousr]_|github_pat_)[a-zA-Z0-9_]{30,}/,
  /^RIOT_API_KEY(?:_TFT|_DEV)?[ \t]*=[ \t]*\S+/m
];
for (const file of files) {
  const data = readFileSync(file, 'utf8');
  if (/(^|\/)\.env($|\.(?!example$))/.test(file) || patterns.some(pattern => pattern.test(data))) {
    console.error('Posible secreto en', JSON.stringify(file));
    process.exitCode = 1;
  }
}
