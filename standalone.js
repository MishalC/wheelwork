// Package the built Vite app as one locally playable file, without a web server.
import { readFile, writeFile } from 'node:fs/promises'

let html = await readFile('dist/index.html', 'utf8')
const jsTag = html.match(/<script [^>]*src="(\/assets\/[^"]+\.js)"[^>]*><\/script>/)
const cssTag = html.match(/<link [^>]*href="(\/assets\/[^"]+\.css)"[^>]*>/)
if (!jsTag || !cssTag) throw new Error('Expected Vite script and stylesheet')
const script = await readFile('dist' + jsTag[1], 'utf8')
const style = await readFile('dist' + cssTag[1], 'utf8')
const license = await readFile('node_modules/three/LICENSE', 'utf8')
html = html.replace(cssTag[0], () => '<style>' + style + '</style>')
  .replace(jsTag[0], () => '<!--\n' + license + '\n-->\n<script type="module">\n' +
    script.replace(/<\/script/gi, '<\\/script') + '\n</script>')
await writeFile('dist/Wheelwork.html', html)
