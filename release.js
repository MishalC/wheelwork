// Publish the game to GitHub Pages: check, test, build, then push the built
// files to the gh-pages branch and wait until the live site serves them.
// `npm run release -- --dry-run` does everything except push.
import { execFileSync, execSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { readFile } from 'node:fs/promises'

const site = 'https://mishalc.github.io/wheelwork/'
const dryRun = process.argv.includes('--dry-run')
const git = (args, input = '') => execFileSync('git', args, { input, encoding:'utf8' }).trim()
const stop = message => {
  console.error('\nNot published. ' + message)
  process.exit(1)
}

// The live game must match a commit that everyone can see on main.
if (git(['status', '--porcelain'])) stop('Commit or set aside your local changes first.')
git(['fetch', '--quiet', 'origin', 'main', 'gh-pages'])
const source = git(['rev-parse', 'HEAD'])
if (source !== git(['rev-parse', 'origin/main'])) stop('Your copy differs from main on GitHub. Pull or push first.')

try {
  execSync('npm test', { stdio:'inherit' })
  execSync('npm run standalone', { stdio:'inherit' })
} catch { stop('The tests or the build failed.') }

// Stamp the page and version.json with the same value. Open tabs compare the
// two to find a new release, so they always ship together.
const html = await readFile('dist/Wheelwork.html', 'utf8')
const version = createHash('sha256').update(html).digest('hex').slice(0,16)
const page = html.replace('<head>', '<head>\n  <meta name="wheelwork-build" content="' + version + '">')
if (page === html) stop('The built page has no <head>.')
const files = {
  '.nojekyll': '',
  'index.html': page,
  'version.json': JSON.stringify({ version }) + '\n'
}

// Write the commit directly, without switching branches or touching this folder.
const entries = Object.entries(files).map(([name, content]) =>
  '100644 blob ' + git(['hash-object', '-w', '--stdin'], content) + '\t' + name + '\n')
const tree = git(['mktree'], entries.join(''))
if (tree === git(['rev-parse', 'origin/gh-pages^{tree}'])) {
  console.log('\nNothing to publish. gh-pages already holds version ' + version + '.')
  process.exit()
}
if (dryRun) {
  console.log('\nDry run. Would publish version ' + version + ' from ' + source.slice(0,7) + ' to ' + site)
  process.exit()
}
const commit = git(['commit-tree', tree, '-p', 'origin/gh-pages',
  '-m', 'Publish Wheelwork for GitHub Pages', '-m', 'Built from ' + source + '.'])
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
