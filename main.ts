// Wordwell hand-in: copies game/ and screenshots/ to the output directory
// (MAKEFUN_OUTPUT_DIR, else /output) and writes /output/dossier.json with
// buildDossier from the kit's vendored library. Standard library only.
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const repoRoot = dirname(fileURLToPath(import.meta.url));
const outDir = resolve(process.env.MAKEFUN_OUTPUT_DIR || '/output');

// Refuse early, with a clear error, when the hand-in has nothing to copy.
for (const name of ['game', 'screenshots']) {
  if (!existsSync(join(repoRoot, name))) {
    throw new Error(`Wordwell hand-in refused: ${name}/ is missing from the repository`);
  }
}

function copyTree(name: string): void {
  const from = join(repoRoot, name);
  const to = join(outDir, name);
  rmSync(to, { recursive: true, force: true });
  cpSync(from, to, { recursive: true });
}

mkdirSync(outDir, { recursive: true });
copyTree('game');
copyTree('screenshots');

const dossier = buildDossier(outDir, {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
});
const dossierPath = join(outDir, 'dossier.json');
writeFileSync(dossierPath, dossier);
// Read it back: the hand-in is only done when the dossier on disk parses.
const written = JSON.parse(readFileSync(dossierPath, 'utf8'));
if (written.schema !== 'makefun/dossier/v1') {
  throw new Error(`Wordwell hand-in refused: ${dossierPath} is not a makefun/dossier/v1 dossier`);
}
console.log(`Wordwell handed in: ${dossierPath} (${dossier.length} bytes)`);
