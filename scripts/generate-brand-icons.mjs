/**
 * scripts/generate-brand-icons.mjs
 * Generates brand favicons, Apple touch icon, PWA PNG icons from public/logo.svg,
 * and compresses 1200x630 Open Graph / Twitter preview images under 350 KB.
 */
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

const ROOT = process.cwd();
const LOGO_SVG = path.join(ROOT, 'public', 'logo.svg');
const PUBLIC_ICONS_DIR = path.join(ROOT, 'public', 'icons');
const APP_DIR = path.join(ROOT, 'src', 'app');

function buildPngIco(images) {
  // Standard ICO header (6 bytes) + N directory entries (16 bytes each) + PNG payloads
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0); // Reserved
  header.writeUInt16LE(1, 2); // Image type: 1 = icon
  header.writeUInt16LE(images.length, 4);

  const dirEntries = [];
  let offset = 6 + images.length * 16;

  for (const img of images) {
    const entry = Buffer.alloc(16);
    entry.writeUInt8(img.size >= 256 ? 0 : img.size, 0); // Width
    entry.writeUInt8(img.size >= 256 ? 0 : img.size, 1); // Height
    entry.writeUInt8(0, 2); // Color palette
    entry.writeUInt8(0, 3); // Reserved
    entry.writeUInt16LE(1, 4); // Color planes
    entry.writeUInt16LE(32, 6); // Bits per pixel
    entry.writeUInt32LE(img.data.length, 8); // Size in bytes
    entry.writeUInt32LE(offset, 12); // Offset
    dirEntries.push(entry);
    offset += img.data.length;
  }

  return Buffer.concat([header, ...dirEntries, ...images.map((i) => i.data)]);
}

async function main() {
  fs.mkdirSync(PUBLIC_ICONS_DIR, { recursive: true });
  const svgBuffer = fs.readFileSync(LOGO_SVG);

  // 1. App Router icon.svg
  fs.writeFileSync(path.join(APP_DIR, 'icon.svg'), svgBuffer);

  // 2. Apple touch icon (180x180, opaque #000000 background for iOS Home Screen)
  await sharp(svgBuffer, { density: 300 })
    .resize(180, 180)
    .flatten({ background: '#000000' })
    .png({ compressionLevel: 9 })
    .toFile(path.join(APP_DIR, 'apple-icon.png'));

  // 3. PWA PNG icons
  for (const size of [192, 512]) {
    await sharp(svgBuffer, { density: 300 })
      .resize(size, size)
      .png({ compressionLevel: 9 })
      .toFile(path.join(PUBLIC_ICONS_DIR, `icon-${size}.png`));
  }

  // 4. Multi-resolution favicon.ico (16, 32, 48)
  const icoSizes = [16, 32, 48];
  const icoImages = [];
  for (const size of icoSizes) {
    const data = await sharp(svgBuffer, { density: 300 })
      .resize(size, size)
      .png({ compressionLevel: 9 })
      .toBuffer();
    icoImages.push({ size, data });
  }
  fs.writeFileSync(path.join(APP_DIR, 'favicon.ico'), buildPngIco(icoImages));

  // 5. Compress OG / Twitter social preview images (idempotent: skip if already <= 350 KB at 1200x630)
  const ogBudgetBytes = 350 * 1024;
  const ogSrc = path.join(ROOT, 'public', 'og-image.png');
  const rawOg = fs.readFileSync(ogSrc);
  const srcMeta = await sharp(rawOg).metadata();
  let best = rawOg;
  if (!(srcMeta.width === 1200 && srcMeta.height === 630 && rawOg.length <= ogBudgetBytes)) {
    const attempts = [
      { palette: true, quality: 82, colours: 256, effort: 10 },
      { palette: true, quality: 72, colours: 192, effort: 10 },
      { palette: true, quality: 65, colours: 128, effort: 10 },
      { palette: true, quality: 55, colours: 96, effort: 10 },
    ];
    for (const opts of attempts) {
      const buf = await sharp(rawOg)
        .resize(1200, 630)
        .png({ compressionLevel: 9, ...opts })
        .toBuffer();
      best = buf;
      if (buf.length <= ogBudgetBytes) break;
    }
  }
  if (best.length > ogBudgetBytes) {
    throw new Error(`Compressed og-image.png exceeds 350 KB budget (${Math.round(best.length / 1024)} KB)`);
  }

  for (const dest of [
    path.join(ROOT, 'public', 'og-image.png'),
    path.join(APP_DIR, 'opengraph-image.png'),
    path.join(APP_DIR, 'twitter-image.png'),
  ]) {
    fs.writeFileSync(dest, best);
  }

  console.log('Generated brand icons and compressed OG images:');
  for (const rel of [
    'src/app/favicon.ico',
    'src/app/icon.svg',
    'src/app/apple-icon.png',
    'public/icons/icon-192.png',
    'public/icons/icon-512.png',
    'public/og-image.png',
    'src/app/opengraph-image.png',
    'src/app/twitter-image.png',
  ]) {
    const s = fs.statSync(path.join(ROOT, rel)).size;
    console.log(`  ${rel}: ${s.toLocaleString('en-US')} bytes (${Math.round(s / 1024)} KB)`);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
