// Prepare identical, versioned copies for the existing private Sites checkout.
// This step uses no credentials and never contacts the hosting service.
import { createHash } from 'node:crypto'
import { readFile, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'

const root = resolve(process.argv[2] || '../sites/wheelwork')
const hosting = JSON.parse(await readFile(resolve(root, '.openai/hosting.json'), 'utf8'))
if (hosting.project_id !== 'appgprj_6b35a0f87be48191835316a85b2eece5' ||
    hosting.static?.directory !== 'dist') throw Error('Wrong Wheelwork Sites checkout')
const html = await readFile('dist/Wheelwork.html', 'utf8')
const version = createHash('sha256').update(html).digest('hex').slice(0,16)
const stamped = html.replace('<head>', '<head>\n  <meta name="wheelwork-build" content="' + version + '">')
if (stamped === html) throw Error('Missing HTML head')
await writeFile(resolve(root, 'dist/index.html'), stamped)
await writeFile(resolve(root, 'dist/version.json'), JSON.stringify({ version }) + '\n')
console.log('Staged Wheelwork', version)
