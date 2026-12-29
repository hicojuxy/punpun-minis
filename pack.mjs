// 将同一份源码打包成单文件版。无第三方运行时，离线打开无需本机服务器。
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';

process.chdir(fileURLToPath(new URL('.', import.meta.url)));

async function bundle(entry) {
  try {
    const { build } = await import('esbuild');
    return (await build({
      entryPoints: [entry], write: false, bundle: true, minify: true,
      target: 'es2020', charset: 'utf8', legalComments: 'none',
    })).outputFiles[0].text;
  } catch (err) {
    const localBin = process.env.ESBUILD_BINARY_PATH;
    if (!localBin || !existsSync(localBin)) throw err;
    return execFileSync(localBin, [
      entry, '--bundle', '--minify', '--target=es2020', '--charset=utf8', '--legal-comments=none',
    ], { encoding: 'utf8', maxBuffer: 32 * 1024 * 1024 });
  }
}
const [css, js] = await Promise.all([bundle('styles.css'), bundle('js/main.js')]);
const inline = (path, type) => 'data:' + type + ';base64,' + readFileSync(path).toString('base64');
const content = readFileSync('index.html', 'utf8')
  .replace('./assets/favicon.svg', inline('assets/favicon.svg', 'image/svg+xml'))
  .replace('./assets/punpun-real.jpg', inline('assets/punpun-real.jpg', 'image/jpeg'))
  .replace('<link rel="stylesheet" href="./styles.css" />', () => '<style>' + css + '</style>')
  .replace('<script type="module" src="./js/main.js"></script>', () => '<script>' + js + '</script>')
  .replace('href="./lite/index.html"', 'href="./"');
assert(!/<(?:script|img|link)\b[^>]*\b(?:src|href)="(?!data:)/i.test(content.split('<script>')[0]));
assert(content.includes('<script>'));
assert.equal(content.split('</script>').length, 2);
mkdirSync('lite', { recursive: true });
writeFileSync('lite/index.html', content);
console.log('单文件版', Buffer.byteLength(content), 'bytes');
