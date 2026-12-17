import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const artifactRoot = resolve(root, '.sxie-native');
const artifactName = 'starx-sxie-wave1.linux-x64-gnu.node';
const output = resolve(artifactRoot, artifactName);
const manifestFile = resolve(artifactRoot, 'manifest.json');
const mode = process.argv[2];

if (mode === 'stage') {
  assert.ok(process.argv[3], 'Provide the absolute or relative path of a release Linux x86-64 addon.');
  const artifact = await readFile(process.argv[3]);
  assert.ok(artifact.length > 64 && artifact.subarray(0, 6).equals(Buffer.from([0x7f, 0x45, 0x4c, 0x46, 2, 1])),
    'A little-endian ELF64 binary is required.');
  assert.equal(artifact.readUInt16LE(16), 3, 'ELF shared object required');
  assert.equal(artifact.readUInt16LE(18), 62, 'x86-64 ELF required');
  const manifest = {
    artifact: relative(root, output).replaceAll('\\', '/'),
    bytes: artifact.length,
    sha256: createHash('sha256').update(artifact).digest('hex'),
    target: 'x86_64-unknown-linux-gnu',
    nodeApi: 4,
  };
  await mkdir(artifactRoot, { recursive: true });
  await writeFile(output, artifact);
  await writeFile(manifestFile, JSON.stringify(manifest, null, 2) + '\n');
  console.log(JSON.stringify(manifest));
} else if (mode === 'verify-trace') {
  const manifest = JSON.parse(await readFile(manifestFile, 'utf8'));
  const artifact = await readFile(output);
  assert.equal(createHash('sha256').update(artifact).digest('hex'), manifest.sha256);
  const expectedTraces = [
    'sxie/compute', 'sxie/overview', 'cron/process-jobs', 'chat',
    'intelligence/knowledge/publication', 'jobs/run', 'whatsapp/webhook',
  ];
  for (const route of expectedTraces) {
    const trace = resolve(root, '.next/server/app/api', route, 'route.js.nft.json');
    const { files } = JSON.parse(await readFile(trace, 'utf8'));
    assert.ok(files.some(file => resolve(dirname(trace), file.replaceAll('\\', '/')) === output),
      'Native artifact missing from ' + route);
  }
  console.log(JSON.stringify({ ...manifest, buildId: (await readFile(resolve(root, '.next/BUILD_ID'), 'utf8')).trim(), traces: expectedTraces }));
} else {
  throw new Error('Usage: node scripts/sxie-native-artifact.mjs stage <release-addon> | verify-trace');
}
