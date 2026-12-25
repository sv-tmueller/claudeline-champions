/* global URL, console */
// Throwaway (spike/balance-test): puts the built script and stylesheet into one HTML file.
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
const dir = new URL('../trial-dist/', import.meta.url);
const files = readdirSync(new URL('assets/', dir));
const one = (ending) => {
  const found = files.filter((f) => f.endsWith(ending));
  if (found.length !== 1) throw new Error(`expected one ${ending} file, got ${found.join(', ')}`);
  return readFileSync(new URL(`assets/${found[0]}`, dir), 'utf8');
};
const js = one('.js').replaceAll('</script', '<\\/script');
let html = readFileSync(new URL('index.html', dir), 'utf8');
html = html.replace(/\s*<script type="module"[^>]*><\/script>/, '').replace(/\s*<link rel="stylesheet"[^>]*>/, () => `\n    <style>${one('.css')}</style>`);
html = html.replace('</body>', () => `<script type="module">${js}</script>\n  </body>`);
if (/(src|href)="\.\/assets/.test(html)) throw new Error('an asset is still outside the page');
writeFileSync(new URL('../trial-dist/Balance-Test.html', import.meta.url), html);
console.log('Balance-Test.html', (html.length / 1e6).toFixed(2), 'MB');
