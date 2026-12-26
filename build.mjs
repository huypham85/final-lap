import { build } from 'esbuild'; import { readFileSync as r, writeFileSync as w, mkdirSync, copyFileSync } from 'node:fs';
const phones = process.argv[2] === '--phones';
const o = await build({ define: { PHONES: String(phones) }, entryPoints: ['src/main.js'], bundle: true, loader: { '.webp': 'dataurl', '.bin': 'binary' }, minify: true, format: 'iife', target: 'es2022', write: false, legalComments: 'none' });
const F = 'node_modules/@fontsource/titillium-web/files/titillium-web-latin-'; let ff = ''; for (const [wt, st] of [[400, 'normal'], [600, 'normal'], [700, 'normal'], [700, 'italic'], [900, 'normal']]) ff += `@font-face{font-family:"Titillium Web";font-style:${st};font-weight:${wt};src:url(data:font/woff2;base64,${r(`${F}${wt}-${st}.woff2`).toString('base64')}) format("woff2")}`;
const js = o.outputFiles[0].text.replaceAll('</script', '<\\/script');
const icon = [['icon-64.png', 'image/png', '64x64'], ['icon.svg', 'image/svg+xml', 'any']].map(([f, t, s]) => `<link rel="icon" type="${t}" sizes="${s}" href="data:${t};base64,${r('src/icon/' + f).toString('base64')}">`).join('');
const html = r('src/index.html', 'utf8').replace('<!--ICON-->', () => icon).replace('/*CSS*/', () => r('src/style.css', 'utf8').replace('/*FONTS*/', () => ff) + (phones ? r('phone/pair.css', 'utf8') : '')).replace('/*JS*/', () => js);
if (phones) {
  const { serve } = await import('./phone/serve.mjs');
  serve(html, process.argv[3]);
} else {
  mkdirSync('dist', { recursive: true }); copyFileSync('src/icon/share.jpg', 'dist/share.jpg');
  w('dist/index.html', html); console.log('dist/index.html', (r('dist/index.html').length / 1024).toFixed(0) + ' KB');
}
