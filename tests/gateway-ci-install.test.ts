import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

test('network CI install command matches the repository lockfile policy',()=>{
  const command=fs.existsSync('package-lock.json')?/\bnpm ci\b/:/\bnpm install --no-audit --no-fund\b/;
  assert.match(fs.readFileSync('.github/workflows/network-resilience.yml','utf8'),command);
});
