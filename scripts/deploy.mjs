// Builds the public site and publishes it to the gh-pages branch (GitHub Pages serves that branch).
// Only the freely redistributable translations are included: copyrighted test-only ones never leave this machine.
import { execFileSync } from 'node:child_process'
import { cpSync, existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const REPO = process.env.DEPLOY_REMOTE ?? 'origin'
const BASE = '/bible-memorizer/'
const run = (cmd, args, opts = {}) => execFileSync(cmd, args, { stdio: 'inherit', ...opts })
const out = (cmd, args, opts = {}) => execFileSync(cmd, args, { encoding: 'utf8', ...opts }).trim()

if (out('git', ['status', '--porcelain'])) {
  console.error('Commit your changes first: the site is built from what is on this machine, but should match a commit.')
  process.exit(1)
}

run('npm', ['test'])
// CI=true: the Bible build skips the copyrighted test-only translations.
rmSync('public/bibles', { recursive: true, force: true })
run('npm', ['run', 'build'], { env: { ...process.env, CI: 'true', BASE } })

// Safety net: ship only the files listed in the index.
const bibles = join('dist', 'bibles')
const allowed = new Set(JSON.parse(readFileSync(join(bibles, 'index.json'), 'utf8')).map((t) => `${t.id}.json`))
allowed.add('index.json')
for (const f of readdirSync(bibles)) if (!allowed.has(f)) { console.warn(`removing ${f} from the build`); rmSync(join(bibles, f)) }
console.log('translations shipped:', [...allowed].join(', '))

const remote = out('git', ['remote', 'get-url', REPO])
const tmp = mkdtempSync(join(tmpdir(), 'memorizer-deploy-'))
try {
  cpSync('dist', tmp, { recursive: true })
  writeFileSync(join(tmp, '.nojekyll'), '')
  const sha = out('git', ['rev-parse', '--short', 'HEAD'])
  run('git', ['init', '-q', '-b', 'gh-pages'], { cwd: tmp })
  run('git', ['add', '-A'], { cwd: tmp })
  run('git', ['commit', '-q', '-m', `Deploy ${sha}`], { cwd: tmp })
  run('git', ['push', '-f', remote, 'gh-pages'], { cwd: tmp })
} finally {
  rmSync(tmp, { recursive: true, force: true })
  // Put the local test translations back for development.
  if (existsSync('scripts/build-bibles.mjs')) run('node', ['scripts/build-bibles.mjs'], { stdio: 'ignore' })
}
console.log(`Published ${BASE}`)
