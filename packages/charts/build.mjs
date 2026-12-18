import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
execFileSync(process.execPath, [require.resolve('typescript/bin/tsc'), '-p', 'tsconfig.json'], {
  stdio: 'inherit',
});
writeFileSync('dist/styles.css', ['styles','workbench'].map(name => readFileSync('src/'+name+'.css', 'utf8')).join('\n'));
