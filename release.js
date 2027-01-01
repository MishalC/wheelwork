// Publish the game to GitHub Pages: check, test, build, then push the built
// files to the gh-pages branch and wait until the live site serves them.
// The main branch goes to the site root and the v2 branch to /v2/. Each release
// replaces only its own version and keeps the other one as it is.
// `npm run release -- --dry-run` does everything except push.
import { execFileSync, execSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { readFile } from 'node:fs/promises'

const home = 'https://mishalc.github.io/wheelwork/'
const folders = { main:'', v2:'v2' }
const dryRun = process.argv.includes('--dry-run')
const git = (args, input = '') => execFileSync('git', args, { input, encoding:'utf8' }).trim()
const writeTree = entries => git(['mktree'], entries.join('\n') + '\n')
const stop = message => {
  console.error('\nNot published. ' + message)
  process.exit(1)
}

// The live game must match a commit that everyone can see on GitHub.
if (git(['status', '--porcelain'])) stop('Commit or set aside your local changes first.')
git(['fetch', '--quiet', 'origin', 'gh-pages', ...Object.keys(folders)])
const source = git(['rev-parse', 'HEAD'])
const branch = Object.keys(folders).find(name => source === git(['rev-parse', 'origin/' + name]))
if (!branch) stop('Your copy differs from both main and v2 on GitHub. Pull or push first.')
const folder = folders[branch]
const site = home + (folder && folder + '/')

try {
  execSync('npm test', { stdio:'inherit' })
  execSync('npm run standalone', { stdio:'inherit' })
} catch { stop('The tests or the build failed.') }

// Stamp the page and version.json with the same value. Open tabs compare the
// two to find a new release, so they always ship together.
const html = await readFile('dist/Bhoomi.html', 'utf8')
const version = createHash('sha256').update(html).digest('hex').slice(0,16)
const page = html.replace('<head>', '<head>\n  <meta name="wheelwork-build" content="' + version + '">')
if (page === html) stop('The built page has no <head>.')
const files = {
  'index.html': page,
  'version.json': JSON.stringify({ version }) + '\n'
}
if (!folder) files['.nojekyll'] = ''

// Write the commit directly, without switching branches or touching this folder.
const built = Object.entries(files).map(([name, content]) =>
  '100644 blob ' + git(['hash-object', '-w', '--stdin'], content) + '\t' + name)
const live = git(['ls-tree', 'origin/gh-pages']).split('\n')
const isVersion = entry => Object.values(folders).includes(entry.split('\t')[1])
const tree = writeTree(folder
  ? [...live.filter(entry => entry.split('\t')[1] !== folder), '040000 tree ' + writeTree(built) + '\t' + folder]
  : [...built, ...live.filter(isVersion)])
if (tree === git(['rev-parse', 'origin/gh-pages^{tree}'])) {
  console.log('\nNothing to publish. gh-pages already holds version ' + version + ' at ' + site)
  process.exit()
}
if (dryRun) {
  console.log('\nDry run. Would publish version ' + version + ' from ' + source.slice(0,7) + ' to ' + site)
  process.exit()
}
const commit = git(['commit-tree', tree, '-p', 'origin/gh-pages',
  '-m', 'Publish Bhoomi ' + branch + ' for GitHub Pages', '-m', 'Built from ' + source + '.'])
// Never forced. Git refuses the push if someone else published in the meantime.
try { git(['push', '--quiet', 'origin', commit + ':refs/heads/gh-pages']) }
catch { stop('GitHub refused the push. Check your access, then run this again.') }

console.log('\nPushed version ' + version + '. Waiting for GitHub Pages…')
for (let tries = 0; tries < 36; tries++) {
  await new Promise(resolve => setTimeout(resolve, 5000))
  try {
    const response = await fetch(site + 'version.json?check=' + Date.now(), { cache:'no-store' })
    if (response.ok && (await response.json()).version === version) {
      console.log('Live at ' + site)
      process.exit()
    }
  } catch { /* Try again after a transient network error. */ }
}
console.error('Pushed, but the site had not changed after 3 minutes. Check the Pages status on GitHub.')
process.exitCode = 1
