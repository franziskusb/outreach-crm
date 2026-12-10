// Shrinks the README screenshots with whatever is installed: pngquant, then oxipng; ffmpeg as a fallback quantizer.
// Usage: tsx scripts/optimize-png.ts docs/images
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const dir = process.argv[2] ?? 'docs/images';
const has = (bin: string) => spawnSync(bin, ['--version'], { stdio: 'ignore' }).status === 0 || spawnSync(bin, ['-version'], { stdio: 'ignore' }).status === 0;
const tools = { pngquant: has('pngquant'), oxipng: has('oxipng'), ffmpeg: has('ffmpeg') };

for (const name of fs.readdirSync(dir).filter((f) => f.endsWith('.png'))) {
  const file = path.join(dir, name);
  const before = fs.statSync(file).size;
  if (tools.pngquant) {
    execFileSync('pngquant', ['--force', '--skip-if-larger', '--quality=80-95', '--strip', '--ext', '.png', file]);
  } else if (tools.ffmpeg) {
    // 256-colour palette; UI screenshots are mostly flat colour, so this stays sharp.
    const tmp = `${file}.tmp.png`;
    execFileSync('ffmpeg', ['-loglevel', 'error', '-y', '-i', file, '-vf', 'split[a][b];[a]palettegen=max_colors=256:stats_mode=full[p];[b][p]paletteuse=dither=sierra2_4a', '-pred', 'mixed', tmp]);
    if (fs.statSync(tmp).size < before) fs.renameSync(tmp, file);
    else fs.rmSync(tmp);
  }
  if (tools.oxipng) execFileSync('oxipng', ['-o', '4', '--strip', 'safe', '-q', file]);
  const after = fs.statSync(file).size;
  console.log(`${name}: ${Math.round(before / 1024)} KB -> ${Math.round(after / 1024)} KB`);
}
if (!tools.pngquant && !tools.oxipng && !tools.ffmpeg) console.log('no pngquant, oxipng or ffmpeg found; images left as they are');
