// Bundles src/ into ONE self-contained HTML file (JS as IIFE, CSS with fonts as data URIs).
// Usage: node build.mjs [--out dist/v2/index.html] [--entry src/main.js] [--css src/styles/index.css]
//                       [--title "…"] [--forbid src/mba/]
// --forbid fails the build when any bundled file's path starts with it (V3 must ship no back office).
// V2 (2026-12-03): the default output is dist/v2/index.html. dist/index.html is V1's live build and
// is never written by this script's default.
import * as esbuild from 'esbuild';
import { mkdirSync, writeFileSync, statSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const argOf = (name, fallback) => {
  const i = args.indexOf(name);
  if (i === -1) return fallback;
  if (!args[i + 1]) {
    console.error(`build: ${name} needs a value`);
    process.exit(2);
  }
  return args[i + 1];
};
const outFile = resolve(root, argOf('--out', 'dist/v2/index.html'));
const TITLE = argOf('--title', 'MBA CONSULT · Payment Portal V2 (Demo)');
const FORBID = argOf('--forbid', null);

const common = { bundle: true, write: false, minify: true, logLevel: 'silent', absWorkingDir: root };

const js = await esbuild.build({
  ...common,
  entryPoints: [argOf('--entry', 'src/main.js')],
  metafile: true,
  format: 'iife',
  platform: 'browser',
  target: ['chrome110', 'safari16', 'edge110'],
  loader: { '.svg': 'text', '.png': 'dataurl' },
  legalComments: 'none',
  outfile: 'dist/.tmp/main.js', // name only; nothing is written (write:false)
});
const css = await esbuild.build({
  ...common,
  entryPoints: [argOf('--css', 'src/styles/index.css')],
  loader: { '.woff2': 'dataurl', '.svg': 'dataurl' },
  outdir: 'dist/.tmp', // required by esbuild for CSS assets; nothing is written (write:false)
});

if (FORBID) {
  const bad = Object.keys(js.metafile.inputs).filter((f) => f.startsWith(FORBID));
  if (bad.length) {
    console.error(`build: forbidden files in the bundle: ${bad.join(', ')}`);
    process.exit(1);
  }
}

const pick = (res, ext) => {
  const f = res.outputFiles.find((o) => o.path.endsWith(ext));
  if (!f) throw new Error(`build: no ${ext} output`);
  return f.text;
};
// Prevent the inlined code from closing its own <script>/<style> element.
const jsText = pick(js, '.js').replace(/<\/(script)/gi, '<\\/$1');
const cssText = pick(css, '.css').replace(/<\/(style)/gi, '<\\/$1');

// Inline favicon (MBA's own mark) so no browser ever requests /favicon.ico (Task 10: that request
// was the only console error when the page is served over http).
const favicon = `data:image/svg+xml;base64,${readFileSync(resolve(root, 'src/assets/mba_logo.svg')).toString('base64')}`;

const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow">
<title>${TITLE}</title>
<link rel="icon" type="image/svg+xml" href="${favicon}">
<style>${cssText}</style>
</head>
<body>
<div id="app"></div>
<script>${jsText}</script>
</body>
</html>
`;

mkdirSync(dirname(outFile), { recursive: true });
writeFileSync(outFile, html);
const bytes = statSync(outFile).size;
console.log(`build: wrote ${outFile} (${bytes.toLocaleString('en-US')} bytes)`);
if (bytes > 3 * 1024 * 1024) {
  console.error(`build: WARNING ${bytes} bytes exceeds the 3 MB budget (3,145,728)`);
  process.exitCode = 1;
}
