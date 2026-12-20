/**
 * Host smoke tests for @JSH-BITSAE/dsh-agents-instructions.
 *
 * Run with `node --test tests/` from the package root. Every test builds its own
 * temporary DSH home and workspace tree, so nothing on the machine is touched.
 */

import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import test from 'node:test'

import { __test } from '../index.js'

const { buildInventory, handleFile, ancestorChain, findProjectRoot, readLimits, resolveGitBinary, ApiError } = __test

/** Git executable used by the commit tests (same resolution as the plugin). */
const GIT = resolveGitBinary()

/** Run git in a scratch repository and return trimmed stdout. */
function git(repo, args) {
  return execFileSync(GIT, ['-C', repo, ...args], { encoding: 'utf8', windowsHide: true }).trim()
}

/** Initialize a scratch repository with a local, signing-free identity. */
function initRepo(repo) {
  git(repo, ['init', '-q', '-b', 'main'])
  git(repo, ['config', 'user.name', 'DSI Test'])
  git(repo, ['config', 'user.email', 'dsi-test@example.invalid'])
  git(repo, ['config', 'commit.gpgsign', 'false'])
  git(repo, ['config', 'core.autocrlf', 'false'])
}

const ORIGINAL_DSH_HOME = process.env.DSH_HOME
const ORIGINAL_AGENTS_HOME = process.env.DSH_AGENTS_HOME

/** Create one scratch tree: a DSH home, an agents home and a project workspace. */
function scratch() {
  const base = mkdtempSync(join(tmpdir(), 'dsi-test-'))
  const home = join(base, 'dsh-home')
  const agents = join(base, 'agents-home')
  const project = join(base, 'project')
  const nested = join(project, 'packages', 'app')
  for (const dir of [home, agents, project, nested, join(project, '.git')]) mkdirSync(dir, { recursive: true })
  return { base, home, agents, project, nested }
}

function fakeCtx({ home, workspaces, limits = {}, cwd = null }) {
  return {
    get(name) {
      if (name === 'workspaceRegistry') {
        return { list: () => workspaces.map(workspace => ({ id: workspace.id, title: workspace.title, path: workspace.path })) }
      }
      if (name === 'loader') {
        // The vendored loader's entries() is a generator, not an array.
        return {
          * entries() {
            yield { options: { name: '@deepseek-ai/dsh-agent-instructions', config: limits } }
          },
        }
      }
      if (name === 'agents') {
        return { list: () => (cwd === null ? [] : [{ session: { header: { cwd } } }]) }
      }
      return undefined
    },
  }
}

function post(body) {
  return new Request('http://localhost/api/agents-instructions/file', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  })
}

/**
 * Call the file handler the way the route does: an ApiError becomes the JSON
 * error response, so assertions see the same status and code a browser would.
 */
async function call(ctx, body, rawConfig) {
  try {
    const response = await handleFile(ctx, post(body), rawConfig)
    return { status: response.status, body: await response.json() }
  } catch (error) {
    if (error instanceof ApiError) {
      return { status: error.status, body: { ok: false, code: error.code, error: error.message } }
    }
    throw error
  }
}

test('inventory lists the global chain and the ordered project chain', async (t) => {
  const tree = scratch()
  process.env.DSH_HOME = tree.home
  process.env.DSH_AGENTS_HOME = tree.agents
  t.after(() => {
    process.env.DSH_HOME = ORIGINAL_DSH_HOME
    process.env.DSH_AGENTS_HOME = ORIGINAL_AGENTS_HOME
    rmSync(tree.base, { recursive: true, force: true })
  })

  writeFileSync(join(tree.home, 'AGENTS.md'), '# global\n')
  writeFileSync(join(tree.project, 'AGENTS.md'), '# project\n')
  writeFileSync(join(tree.nested, 'AGENTS.local.md'), 'local overlay\n')

  const ctx = fakeCtx({
    home: tree.home,
    workspaces: [{ id: 'w1', title: 'project', path: tree.nested }],
    limits: { maxBytes: 65536, maxSourceBytes: 1048576 },
    cwd: tree.nested,
  })

  const inventory = buildInventory(ctx, new URL('http://localhost/api/agents-instructions/inventory'))

  assert.equal(inventory.ok, true)
  assert.equal(inventory.limits.maxBytes, 65536)
  assert.equal(inventory.limits.source, 'config')
  assert.equal(inventory.homes.dsh.path, resolve(tree.home))
  assert.equal(inventory.globals.length, 2)
  assert.equal(inventory.globals[0].exists, true)
  assert.equal(inventory.globals[0].home, 'dsh')
  assert.equal(inventory.globals[1].exists, false)
  assert.equal(inventory.globals[1].home, 'agents')

  // Chain runs broadest first: project root, then packages, then the workspace.
  assert.deepEqual(inventory.selected.chain.map(node => node.rel), ['.', join('packages'), join('packages', 'app')])
  const names = inventory.project.map(entry => `${entry.rel}|${entry.name}`)
  assert.deepEqual(names, [
    '.|AGENTS.md', '.|CLAUDE.md',
    `${join('packages')}|AGENTS.md`, `${join('packages')}|CLAUDE.md`,
    `${join('packages', 'app')}|AGENTS.md`, `${join('packages', 'app')}|CLAUDE.md`,
    `${join('packages', 'app')}|AGENTS.local.md`,
  ])
  assert.equal(inventory.selected.chain.at(-1).role, 'cwd')
  assert.equal(inventory.selected.chain[0].role, 'root')
  assert.equal(inventory.totals.project > 0, true)
})

test('read, save, conflict detection and archive over the file route', async (t) => {
  const tree = scratch()
  process.env.DSH_HOME = tree.home
  process.env.DSH_AGENTS_HOME = tree.agents
  t.after(() => {
    process.env.DSH_HOME = ORIGINAL_DSH_HOME
    process.env.DSH_AGENTS_HOME = ORIGINAL_AGENTS_HOME
    rmSync(tree.base, { recursive: true, force: true })
  })

  const ctx = fakeCtx({ home: tree.home, workspaces: [{ id: 'w1', title: 'app', path: tree.nested }] })
  const file = join(tree.nested, 'AGENTS.md')

  // create through save with no base hash
  const created = (await call(ctx, { op: 'save', path: file, content: '# first\n' })).body
  assert.equal(created.ok, true)
  assert.equal(created.created, true)
  assert.equal(readFileSync(file, 'utf8'), '# first\n')

  // read returns content plus a version hash
  const read = (await call(ctx, { op: 'read', path: file })).body
  assert.equal(read.exists, true)
  assert.equal(read.content, '# first\n')
  assert.equal(typeof read.hash, 'string')

  // saving without the current hash over an existing file is a conflict
  const blind = await call(ctx, { op: 'save', path: file, content: '# second\n' })
  assert.equal(blind.status, 409)
  assert.equal(blind.body.code, 'CONFLICT')

  // a stale hash is a conflict too
  const stale = await call(ctx, { op: 'save', path: file, content: '# second\n', baseHash: 'deadbeef' })
  assert.equal(stale.status, 409)

  // the current hash saves
  const saved = (await call(ctx, { op: 'save', path: file, content: '# second\n', baseHash: read.hash })).body
  assert.equal(saved.ok, true)
  assert.equal(readFileSync(file, 'utf8'), '# second\n')

  // save into a directory that does not exist yet creates it (nested chain dir)
  const overlay = join(tree.project, 'packages', 'AGENTS.md')
  const createdNested = (await call(ctx, { op: 'save', path: overlay, content: 'nested\n' })).body
  assert.equal(createdNested.ok, true)
  assert.equal(statSync(overlay).isFile(), true)

  // archive renames in place and the file no longer exists
  const archived = (await call(ctx, { op: 'archive', path: file })).body
  assert.equal(archived.ok, true)
  assert.equal(archived.archivedTo.startsWith(`${file}.bak-`), true)
  assert.equal(statSync(file, { throwIfNoEntry: false }), undefined)
  assert.equal(readFileSync(archived.archivedTo, 'utf8'), '# second\n')
})

test('the file route rejects unknown names, foreign directories and oversize content', async (t) => {
  const tree = scratch()
  process.env.DSH_HOME = tree.home
  process.env.DSH_AGENTS_HOME = tree.agents
  t.after(() => {
    process.env.DSH_HOME = ORIGINAL_DSH_HOME
    process.env.DSH_AGENTS_HOME = ORIGINAL_AGENTS_HOME
    rmSync(tree.base, { recursive: true, force: true })
  })

  const ctx = fakeCtx({ home: tree.home, workspaces: [{ id: 'w1', title: 'project', path: tree.project }] })

  const foreignName = await call(ctx, { op: 'read', path: join(tree.project, 'README.md') })
  assert.equal(foreignName.status, 403)
  assert.equal(foreignName.body.code, 'NAME_NOT_ALLOWED')

  const foreignDir = await call(ctx, { op: 'read', path: join(tree.base, 'AGENTS.md') })
  assert.equal(foreignDir.status, 403)
  assert.equal(foreignDir.body.code, 'DIR_NOT_ALLOWED')

  const relative = await call(ctx, { op: 'read', path: 'AGENTS.md' })
  assert.equal(relative.status, 400)

  const tooLarge = await call(ctx, {
    op: 'save',
    path: join(tree.project, 'AGENTS.md'),
    content: 'x'.repeat(2 * 1024 * 1024),
  })
  assert.equal(tooLarge.status, 413)

  const unknownOp = await call(ctx, { op: 'delete', path: join(tree.project, 'AGENTS.md') })
  assert.equal(unknownOp.status, 400)
  assert.equal(unknownOp.body.code, 'UNKNOWN_OP')
})

test('a missing loader row falls back to the base-bundle defaults', () => {
  const limits = readLimits({ get: () => undefined })
  assert.equal(limits.maxBytes, 65536)
  assert.equal(limits.maxSourceBytes, 1048576)
  assert.deepEqual(limits.candidates, ['AGENTS.md', 'CLAUDE.md'])
  assert.equal(limits.source, 'default')

  // a disabled budget (maxBytes <= 0) is preserved so the UI can show it as off
  const disabled = readLimits(fakeCtx({ workspaces: [], limits: { maxBytes: 0 } }))
  assert.equal(disabled.maxBytes, 0)
  assert.deepEqual(disabled.localCandidates, ['AGENTS.local.md', 'CLAUDE.local.md'])
})

test('project root discovery walks up to the marker and the chain stays ordered', (t) => {
  const tree = scratch()
  t.after(() => rmSync(tree.base, { recursive: true, force: true }))
  assert.equal(resolve(findProjectRoot(tree.nested, ['.git'])), resolve(tree.project))
  assert.deepEqual(ancestorChain(tree.project, tree.nested), [tree.project, join(tree.project, 'packages'), tree.nested])
  // no marker anywhere above: the start directory is its own root
  const bare = join(tree.base, 'bare', 'inner')
  mkdirSync(bare, { recursive: true })
  assert.equal(resolve(findProjectRoot(bare, ['.git'])), resolve(bare))
})

test('ApiError carries a status and a stable code', () => {
  const error = new ApiError(409, 'CONFLICT', 'stale')
  assert.equal(error.status, 409)
  assert.equal(error.code, 'CONFLICT')
  assert.equal(error.message, 'stale')
})

/** Put the scratch tree into the test's env and clean everything up afterwards. */
function useTree(t, tree) {
  process.env.DSH_HOME = tree.home
  process.env.DSH_AGENTS_HOME = tree.agents
  t.after(() => {
    process.env.DSH_HOME = ORIGINAL_DSH_HOME
    process.env.DSH_AGENTS_HOME = ORIGINAL_AGENTS_HOME
    rmSync(tree.base, { recursive: true, force: true })
  })
}

test('commit stages and commits only the instruction file', async (t) => {
  const tree = scratch()
  useTree(t, tree)
  initRepo(tree.project)
  writeFileSync(join(tree.project, 'AGENTS.md'), '# v1\n')
  writeFileSync(join(tree.project, 'other.txt'), 'other v1\n')
  git(tree.project, ['add', '-A'])
  git(tree.project, ['commit', '-q', '-m', 'init'])
  const before = git(tree.project, ['rev-parse', 'HEAD'])

  const ctx = fakeCtx({ home: tree.home, workspaces: [{ id: 'w1', title: 'project', path: tree.project }] })
  const file = join(tree.project, 'AGENTS.md')
  const read = (await call(ctx, { op: 'read', path: file })).body
  const saved = await call(ctx, { op: 'save', path: file, content: '# v2\n', baseHash: read.hash })
  assert.equal(saved.body.ok, true)

  // Another change is staged in the same repository; the commit must leave it alone.
  writeFileSync(join(tree.project, 'other.txt'), 'other v2\n')
  git(tree.project, ['add', '--', 'other.txt'])

  const result = await call(ctx, { op: 'commit', path: file })
  assert.equal(result.status, 200)
  assert.equal(result.body.ok, true)
  assert.equal(result.body.committed, true)
  assert.equal(result.body.reason, 'committed')
  assert.equal(result.body.message, 'docs: 更新 AGENTS.md')
  assert.equal(result.body.relativePath, 'AGENTS.md')
  assert.equal(result.body.repoRoot.toLowerCase(), resolve(tree.project).toLowerCase())
  assert.match(result.body.hash, /^[0-9a-f]{4,}$/)

  // HEAD moved, carries exactly our file, and holds the saved bytes.
  const head = git(tree.project, ['rev-parse', 'HEAD'])
  assert.notEqual(head, before)
  assert.ok(head.startsWith(result.body.hash))
  assert.equal(git(tree.project, ['log', '-1', '--format=%s']), 'docs: 更新 AGENTS.md')
  assert.deepEqual(git(tree.project, ['show', '--name-only', '--format=', 'HEAD']).split(/\r?\n/).filter(Boolean), ['AGENTS.md'])
  assert.equal(git(tree.project, ['show', 'HEAD:AGENTS.md']), '# v2')
  // The other file is still staged and uncommitted.
  const status = git(tree.project, ['status', '--porcelain=v1'])
  assert.match(status, /^M  other\.txt$/m)
  assert.doesNotMatch(status, /AGENTS\.md/)
})

test('commit adds an untracked instruction file, including in an empty repository', async (t) => {
  const tree = scratch()
  useTree(t, tree)
  initRepo(tree.project)
  const ctx = fakeCtx({ home: tree.home, workspaces: [{ id: 'w1', title: 'project', path: tree.project }] })

  // Unborn HEAD: the repository has no commits yet.
  const claude = join(tree.project, 'CLAUDE.md')
  const created = await call(ctx, { op: 'save', path: claude, content: '# fresh\n' })
  assert.equal(created.body.ok, true)
  const first = await call(ctx, { op: 'commit', path: claude })
  assert.equal(first.status, 200)
  assert.equal(first.body.committed, true)
  assert.equal(first.body.message, 'docs: 新增 CLAUDE.md')
  assert.equal(git(tree.project, ['log', '-1', '--format=%s']), 'docs: 新增 CLAUDE.md')
  assert.equal(git(tree.project, ['show', 'HEAD:CLAUDE.md']), '# fresh')

  // A second new file joins the same repository with its own commit.
  const agents = join(tree.project, 'AGENTS.md')
  await call(ctx, { op: 'save', path: agents, content: '# later\n' })
  const second = await call(ctx, { op: 'commit', path: agents })
  assert.equal(second.body.committed, true)
  assert.equal(second.body.message, 'docs: 新增 AGENTS.md')
  assert.notEqual(second.body.hash, first.body.hash)
})

test('commit reports a clean tree without creating a commit', async (t) => {
  const tree = scratch()
  useTree(t, tree)
  initRepo(tree.project)
  writeFileSync(join(tree.project, 'AGENTS.md'), '# same\n')
  git(tree.project, ['add', '-A'])
  git(tree.project, ['commit', '-q', '-m', 'init'])
  const before = git(tree.project, ['rev-parse', 'HEAD'])

  const ctx = fakeCtx({ home: tree.home, workspaces: [{ id: 'w1', title: 'project', path: tree.project }] })
  const clean = await call(ctx, { op: 'commit', path: join(tree.project, 'AGENTS.md') })
  assert.equal(clean.status, 200)
  assert.equal(clean.body.ok, true)
  assert.equal(clean.body.committed, false)
  assert.equal(clean.body.reason, 'clean')
  assert.equal(git(tree.project, ['rev-parse', 'HEAD']), before)
})

test('commit refuses files outside a repository, ignored files, missing files and foreign paths', async (t) => {
  const tree = scratch()
  useTree(t, tree)
  initRepo(tree.project)
  writeFileSync(join(tree.project, '.gitignore'), 'CLAUDE.md\n')
  git(tree.project, ['add', '-A'])
  git(tree.project, ['commit', '-q', '-m', 'init'])

  const loose = join(tree.base, 'loose')
  mkdirSync(loose, { recursive: true })
  const ctx = fakeCtx({
    home: tree.home,
    workspaces: [
      { id: 'w1', title: 'project', path: tree.project },
      { id: 'w2', title: 'loose', path: loose },
    ],
  })

  // no enclosing repository at all
  await call(ctx, { op: 'save', path: join(loose, 'AGENTS.md'), content: '# loose\n' })
  const notRepo = await call(ctx, { op: 'commit', path: join(loose, 'AGENTS.md') })
  assert.equal(notRepo.status, 409)
  assert.equal(notRepo.body.code, 'NOT_A_GIT_REPO')

  // ignored by .gitignore: the saved file stays on disk, nothing is forced into git
  const ignoredPath = join(tree.project, 'CLAUDE.md')
  await call(ctx, { op: 'save', path: ignoredPath, content: '# ignored\n' })
  const ignored = await call(ctx, { op: 'commit', path: ignoredPath })
  assert.equal(ignored.status, 409)
  assert.equal(ignored.body.code, 'GIT_IGNORED')
  assert.equal(readFileSync(ignoredPath, 'utf8'), '# ignored\n')
  assert.equal(git(tree.project, ['ls-files', '--', 'CLAUDE.md']), '')

  // missing file
  const missing = await call(ctx, { op: 'commit', path: join(tree.project, 'AGENTS.md') })
  assert.equal(missing.status, 404)
  assert.equal(missing.body.code, 'NOT_FOUND')

  // the whitelist still applies to commit
  const foreign = await call(ctx, { op: 'commit', path: join(tree.base, 'AGENTS.md') })
  assert.equal(foreign.status, 403)
})

test('the git binary can be overridden through config', () => {
  assert.equal(resolveGitBinary({ gitPath: '  C:\\custom\\git.exe  ' }), 'C:\\custom\\git.exe')
  assert.ok(resolveGitBinary(undefined).length > 0)
})

test('commit still updates a tracked instruction file that matches an ignore rule', async (t) => {
  // Mirrors a repository whose .gitignore excludes a directory (data/) while one
  // file inside it was committed earlier with `git add -f`. git check-ignore
  // reports such a path as "not ignored" (it is tracked), yet plain `git add`
  // refuses it with "The following paths are ignored...".
  const tree = scratch()
  useTree(t, tree)
  initRepo(tree.project)
  const dataDir = join(tree.project, 'data')
  mkdirSync(dataDir, { recursive: true })
  writeFileSync(join(tree.project, '.gitignore'), 'data/\n')
  writeFileSync(join(dataDir, 'AGENTS.md'), '# tracked v1\n')
  git(tree.project, ['add', '--', '.gitignore'])
  git(tree.project, ['add', '-f', '--', 'data/AGENTS.md'])
  git(tree.project, ['commit', '-q', '-m', 'init'])

  // Preconditions: tracked, ignored by rule, reported by check-ignore as ignored.
  assert.equal(git(tree.project, ['ls-files', '--error-unmatch', '--', 'data/AGENTS.md']), 'data/AGENTS.md')
  assert.equal(git(tree.project, ['check-ignore', '--no-index', '-v', '--', 'data/AGENTS.md']).includes('.gitignore:1:data/'), true)

  const ctx = fakeCtx({ home: tree.home, workspaces: [{ id: 'w1', title: 'data', path: dataDir }] })
  const file = join(dataDir, 'AGENTS.md')
  const read = (await call(ctx, { op: 'read', path: file })).body
  const saved = await call(ctx, { op: 'save', path: file, content: '# tracked v2\n', baseHash: read.hash })
  assert.equal(saved.body.ok, true)

  const result = await call(ctx, { op: 'commit', path: file })
  assert.equal(result.status, 200)
  assert.equal(result.body.ok, true)
  assert.equal(result.body.committed, true)
  assert.equal(result.body.message, 'docs: 更新 data/AGENTS.md')
  assert.equal(result.body.relativePath, 'data/AGENTS.md')
  assert.equal(git(tree.project, ['log', '-1', '--format=%s']), 'docs: 更新 data/AGENTS.md')
  assert.deepEqual(git(tree.project, ['show', '--name-only', '--format=', 'HEAD']).split(/\r?\n/).filter(Boolean), ['data/AGENTS.md'])
  assert.equal(git(tree.project, ['show', 'HEAD:data/AGENTS.md']), '# tracked v2')

  // An ignored *untracked* file in the same directory is still refused.
  const ignoredNew = join(dataDir, 'CLAUDE.md')
  await call(ctx, { op: 'save', path: ignoredNew, content: '# untracked ignored\n' })
  const refused = await call(ctx, { op: 'commit', path: ignoredNew })
  assert.equal(refused.status, 409)
  assert.equal(refused.body.code, 'GIT_IGNORED')
  assert.equal(git(tree.project, ['ls-files', '--', 'data/CLAUDE.md']), '')
  assert.equal(readFileSync(ignoredNew, 'utf8'), '# untracked ignored\n')
})
