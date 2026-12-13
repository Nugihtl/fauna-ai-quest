import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { parseArgs } from 'node:util';

const publicDir = new URL('../public/', import.meta.url);
const stylesheetTags = /<link rel="stylesheet" href="(assets\/css\/[^"?]+\.css)(?:\?[^"\s]*)?">/g;
const scriptTags = /<script src="(assets\/js\/[^"?]+\.js)(?:\?[^"\s]*)?"><\/script>/g;
const imageReferences = /(["'])(assets\/images\/[^"'\r\n]+)\1/g;
const fontReferences = /url\(["']\.\.\/fonts\/([\w.-]+\.ttf)["']\)/g;

function readSource(path) {
  return readFile(new URL(path, publicDir), 'utf8');
}

function readCodeFiles(tags) {
  return Promise.all(tags.map(([, path]) => readSource(path)));
}

function parseAssetUrl(value, description) {
  let url;
  try {
    url = new URL(value);
  } catch {
    throw new Error(`${description} memerlukan URL publik HTTPS.`);
  }
  if (url.protocol !== 'https:' || url.username || url.password) {
    throw new Error(`${description} memerlukan URL publik HTTPS.`);
  }
  return url;
}

async function resolveAssetUrls(paths, { assetBaseUrl, assetMap }) {
  if (assetMap) {
    const content = await readFile(assetMap, 'utf8');
    const urls = JSON.parse(content.replace(/^\uFEFF/, ''));
    if (!urls || typeof urls !== 'object' || Array.isArray(urls)) {
      throw new Error('Peta aset harus berupa objek JSON yang memetakan path sumber ke URL publik.');
    }
    return new Map(paths.map(path => [path, parseAssetUrl(urls[path], path).href]));
  }

  const base = parseAssetUrl(assetBaseUrl, '--asset-base-url');
  if (base.search || base.hash) {
    throw new Error('--asset-base-url memerlukan URL direktori tanpa query atau fragmen.');
  }
  if (!base.pathname.endsWith('/')) base.pathname += '/';
  return new Map(paths.map(path => [path, new URL(path.split('/').map(encodeURIComponent).join('/'), base).href]));
}

async function embedFonts(css) {
  const fonts = [...new Set([...css.matchAll(fontReferences)].map(([, name]) => name))];
  if (fonts.length === 0) return css;

  const [license, ...contents] = await Promise.all([
    readSource('assets/fonts/OFL.txt'),
    ...fonts.map(name => readFile(new URL(`assets/fonts/${name}`, publicDir), 'base64'))
  ]);
  const encodedFonts = new Map(fonts.map((name, index) => [name, contents[index]]));
  const embedded = css.replace(fontReferences, (_, name) => `url("data:font/ttf;base64,${encodedFonts.get(name)}")`);
  return `/*\n${license.replaceAll('*/', '* /')}\n*/\n${embedded}`;
}

async function exportKabiru() {
  const { values } = parseArgs({
    options: {
      'asset-base-url': { type: 'string' },
      'asset-map': { type: 'string' },
      'asset-map-template': { type: 'string' },
      output: { type: 'string', default: 'dist/kabiru' }
    }
  });
  const { 'asset-base-url': assetBaseUrl, 'asset-map': assetMap, 'asset-map-template': template, output } = values;
  if ([assetBaseUrl, assetMap, template].filter(Boolean).length !== 1) {
    throw new Error('Pilih salah satu dari --asset-base-url URL, --asset-map FILE, atau --asset-map-template FILE.');
  }

  const sourceHtml = await readSource('index.html');
  const stylesheets = [...sourceHtml.matchAll(stylesheetTags)];
  const scripts = [...sourceHtml.matchAll(scriptTags)];
  if (stylesheets.length === 0 || scripts.length === 0) {
    throw new Error('Referensi CSS dan JavaScript Fauna tidak ditemukan di public/index.html.');
  }

  const [cssParts, jsParts] = await Promise.all([readCodeFiles(stylesheets), readCodeFiles(scripts)]);
  const sourceCss = cssParts.join('\n');
  const sourceJs = jsParts.join('\n;\n');
  const images = [...new Set([sourceHtml, sourceCss, sourceJs].flatMap(source => (
    [...source.matchAll(imageReferences)].map(([, , path]) => path)
  )))].sort();

  if (template) {
    const json = Object.fromEntries(images.map(path => [path, '']));
    await mkdir(dirname(template), { recursive: true });
    await writeFile(template, `${JSON.stringify(json, null, 2)}\n`, { flag: 'wx' });
    console.log(`Templat URL untuk ${images.length} gambar tersimpan di ${template}.`);
    return;
  }

  const [assetUrls, embeddedCss] = await Promise.all([
    resolveAssetUrls(images, { assetBaseUrl, assetMap }),
    embedFonts(sourceCss)
  ]);
  const html = sourceHtml
    .replace(stylesheetTags, (_, path) => path === stylesheets[0][1] ? '<link rel="stylesheet" href="style.css">' : '')
    .replace(scriptTags, (_, path) => path === scripts[0][1] ? '<script src="script.js"></script>' : '')
    .replace(imageReferences, (_, quote, path) => `"${assetUrls.get(path).replaceAll('&', '&amp;')}"`);
  const css = embeddedCss.replace(imageReferences, (_, quote, path) => JSON.stringify(assetUrls.get(path)));
  const js = sourceJs.replace(imageReferences, (_, quote, path) => JSON.stringify(assetUrls.get(path)));

  await mkdir(output, { recursive: true });
  await Promise.all([
    writeFile(join(output, 'index.html'), html),
    writeFile(join(output, 'style.css'), css),
    writeFile(join(output, 'script.js'), js)
  ]);
  console.log(`Paket CMS tersimpan di ${output}: index.html, style.css, script.js (${images.length} URL gambar).`);
}

try {
  await exportKabiru();
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
