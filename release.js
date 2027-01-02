// Publish the game to Cloudflare: check, test, build, then push the built files
// to the release branch. Cloudflare deploys every push to that branch. Wait until
// the live site serves the new version.
// `npm run release -- --dry-run` does everything except push.
import { execFileSync, execSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { readFile } from 'node:fs/promises'

const worker = 'bhumi'
const site = 'https://bhumi.playmala.workers.dev/'
const dryRun = process.argv.includes('--dry-run')
const git = (args, input = '') => execFileSync('git', args, { input, encoding:'utf8' }).trim()
const stop = message => {
  console.error('\nNot published. ' + message)
  process.exit(1)
}

// The live game must match a commit on GitHub.
if (git(['status', '--porcelain'])) stop('Commit or set aside your local changes first.')
git(['fetch', '--quiet', 'origin', 'main'])
const source = git(['rev-parse', 'HEAD'])
if (source !== git(['rev-parse', 'origin/main'])) stop('Your copy differs from main on GitHub. Pull or push first.')

try {
  execSync('npm test', { stdio:'inherit' })
  execSync('npm run standalone', { stdio:'inherit' })
} catch { stop('The tests or the build failed.') }

// Stamp the page and version.json with the same value. Open tabs compare the
// two to find a new release, so they always ship together. The source commit shows
// which code is live, and lets this script tell its own release from the last one.
const html = await readFile('dist/Bhoomi.html', 'utf8')
const version = createHash('sha256').update(html).digest('hex').slice(0,16)
const page = html.replace('<head>', '<head>\n  <meta name="wheelwork-build" content="' + version + '">')
if (page === html) stop('The built page has no <head>.')
// Cloudflare serves only what is in site/.
const files = {
  'index.html': page,
  'version.json': JSON.stringify({ version, source }) + '\n',
  'privacy.html': await readFile('privacy.html', 'utf8')
}
const config = {
  name:worker,
  // Files in site/ are served directly. The code only checks in with the database.
  main:'ping.js',
  triggers:{ crons:['17 */6 * * *'] },
  compatibility_date:'2026-12-17',
  workers_dev:true,
  preview_urls:false,
  assets:{ directory:'./site' }
}

// Write the commit directly, without switching branches or touching this folder.
const blob = (name, content) => '100644 blob ' + git(['hash-object', '-w', '--stdin'], content) + '\t' + name
const writeTree = entries => git(['mktree'], entries.join('\n') + '\n')
const tree = writeTree([
  '040000 tree ' + writeTree(Object.entries(files).map(([name, content]) => blob(name, content))) + '\tsite',
  blob('ping.js', await readFile('ping.js', 'utf8')),
  blob('wrangler.json', JSON.stringify(config, null, 2) + '\n')
])
let parent = ''
if (git(['ls-remote', '--heads', 'origin', 'refs/heads/release'])) {
  git(['fetch', '--quiet', 'origin', 'release'])
  parent = git(['rev-parse', 'FETCH_HEAD'])
  if (tree === git(['rev-parse', parent + '^{tree}'])) {
    console.log('\nNothing to publish. The release branch already holds version ' + version + '.')
    process.exit()
  }
}
if (dryRun) {
  console.log('\nDry run. Would publish version ' + version + ' from ' + source.slice(0,7) + ' to ' + site)
  process.exit()
}
const commit = git(['commit-tree', tree, ...(parent ? ['-p', parent] : []),
  '-m', 'Publish Bhoomi to Cloudflare', '-m', 'Built from ' + source + '.'])
// Never forced. Git refuses the push if someone else published in the meantime.
try { git(['push', '--quiet', 'origin', commit + ':refs/heads/release']) }
catch { stop('GitHub refused the push. Check your access, then run this again.') }

console.log('\nPushed version ' + version + '. Waiting for Cloudflare…')
for (let tries = 0; tries < 60; tries++) {
  await new Promise(resolve => setTimeout(resolve, 5000))
  try {
    const response = await fetch(site + 'version.json?check=' + Date.now(), { cache:'no-store' })
    const live = response.ok && await response.json()
    if (live && live.version === version && live.source === source) {
      console.log('Live at ' + site)
      process.exit()
    }
  } catch { /* Try again after a transient network error. */ }
}
console.error('Pushed, but the site had not changed after 5 minutes. Check the build of "' + worker + '" in the Cloudflare dashboard.')
process.exitCode = 1
