/**
 * Host smoke tests for @JSH-BITSAE/dsh-agents-instructions.
 *
 * Run with `node --test tests/` from the package root. Every test builds its own
 * temporary DSH home and workspace tree, so nothing on the machine is touched.
 */

import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import test from 'node:test'

import { __test } from '../index.js'

const { buildInventory, handleFile, ancestorChain, findProjectRoot, readLimits, ApiError } = __test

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
async function call(ctx, body) {
  try {
    const response = await handleFile(ctx, post(body))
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
