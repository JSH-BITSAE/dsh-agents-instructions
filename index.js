/**
 * AGENTS instruction-file manager — host half.
 *
 * Owns two same-origin routes for the browser half:
 *   GET  /api/agents-instructions/inventory?workspace=<id|path>
 *   POST /api/agents-instructions/file          { op: 'read' | 'save' | 'archive' | 'commit', ... }
 *
 * Discovery mirrors `@deepseek-ai/dsh-agent-instructions`, the official loader
 * that renders these files into the model context:
 *   - user-global candidates: `<DSH_HOME>/AGENTS.md` and `<DSH_AGENTS_HOME>/AGENTS.md`
 *   - project candidates for every directory from the project root (the nearest
 *     ancestor holding a root marker, `.git` by default) down to the workspace
 *     directory: `AGENTS.md`, `CLAUDE.md`, then the `.local` overlays
 * The byte budget shown in the UI is read from the live `agent-instructions`
 * loader entry, so the gauges reflect the limit the harness actually enforces.
 *
 * Writes are version-guarded (sha256 of the previous content), atomic (temp file
 * plus rename), and confined to a server-side whitelist of instruction paths: the
 * two user-global roots and the project chains of registered workspaces. Nothing
 * is ever deleted — "disable" renames the file beside itself.
 *
 * The explicit `commit` operation commits the saved instruction file to the Git
 * repository that contains it: only that path is staged and committed, nothing
 * is pushed, and a repository is never initialized on the user's behalf.
 *
 * @module @JSH-BITSAE/dsh-agents-instructions
 */

import { execFile } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, renameSync, statSync, unlinkSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { basename, dirname, join, relative, resolve } from 'node:path'

/** Host routes plus the connection service that carries them. */
export const inject = ['connection']

const ID = 'dsh-agents-instructions'
const INVENTORY_ROUTE = '/api/agents-instructions/inventory'
const FILE_ROUTE = '/api/agents-instructions/file'
const NO_STORE = { 'cache-control': 'no-store' }
const CASE_INSENSITIVE = process.platform === 'win32'

/**
 * Defaults mirrored from `@deepseek-ai/dsh-agent-instructions`: `maxBytes` is the
 * default base-bundle per-chain budget (64 KiB), `maxSourceBytes` the per-file read cap.
 */
const FALLBACK_LIMITS = Object.freeze({
  maxBytes: 65536,
  maxSourceBytes: 1048576,
  candidates: ['AGENTS.md', 'CLAUDE.md'],
  localCandidates: ['AGENTS.local.md', 'CLAUDE.local.md'],
  markers: ['.git'],
})

/**
 * The user-global file name is fixed by the official loader (`USER_GLOBAL_FILE`)
 * and does not follow the configurable project candidate list.
 */
const USER_GLOBAL_FILE = 'AGENTS.md'

/** One user-facing request failure with a stable machine code. */
class ApiError extends Error {
  constructor(status, code, message) {
    super(message)
    this.status = status
    this.code = code
  }
}

function json(body, status = 200) {
  return Response.json(body, { status, headers: NO_STORE })
}

function fail(error) {
  if (error instanceof ApiError) {
    return json({ ok: false, code: error.code, error: error.message }, error.status)
  }
  const message = error instanceof Error ? error.message : String(error)
  return json({ ok: false, code: 'INTERNAL', error: message }, 500)
}

/** Path identity comparison that follows the host filesystem's case rules. */
function samePath(left, right) {
  const a = resolve(left)
  const b = resolve(right)
  return CASE_INSENSITIVE ? a.toLowerCase() === b.toLowerCase() : a === b
}

/** Stable map key for a directory path. */
function pathKey(path) {
  const resolved = resolve(path)
  return CASE_INSENSITIVE ? resolved.toLowerCase() : resolved
}

function byteLength(text) {
  return Buffer.byteLength(text, 'utf8')
}

function hashText(text) {
  return createHash('sha256').update(text, 'utf8').digest('hex').slice(0, 32)
}

function isDirectory(path) {
  try {
    return statSync(path).isDirectory()
  } catch {
    return false
  }
}

function probeFile(path) {
  try {
    const info = statSync(path)
    if (!info.isFile()) return { exists: false }
    return { exists: true, size: info.size, mtimeMs: info.mtimeMs }
  } catch {
    return { exists: false }
  }
}

/** First existing directory among the candidates, else the last (default) one. */
function firstExistingDirectory(candidates) {
  for (const candidate of candidates) {
    if (isDirectory(candidate)) return candidate
  }
  return candidates[candidates.length - 1]
}

/**
 * Resolve the harness home and the shared agents root without importing another
 * package: the running process already carries the values the official loader uses.
 * @returns {{ dsh: { path: string, display: string }, agents: { path: string, display: string } }}
 */
function resolveHomes() {
  const envDsh = typeof process.env.DSH_HOME === 'string' ? process.env.DSH_HOME.trim() : ''
  const dshCandidates = []
  if (envDsh !== '') dshCandidates.push(resolve(envDsh))
  dshCandidates.push(join(homedir(), '.dsh'))
  const dsh = firstExistingDirectory(dshCandidates)

  const envAgents = typeof process.env.DSH_AGENTS_HOME === 'string' ? process.env.DSH_AGENTS_HOME.trim() : ''
  const agentsCandidates = []
  if (envAgents !== '') agentsCandidates.push(resolve(envAgents))
  agentsCandidates.push(join(homedir(), '.agents'))
  const agents = firstExistingDirectory(agentsCandidates)

  return {
    dsh: { path: dsh, display: envDsh !== '' ? '$DSH_HOME' : '~/.dsh' },
    agents: { path: agents, display: envAgents !== '' ? '$DSH_AGENTS_HOME' : '~/.agents' },
  }
}

function positiveNumber(value) {
  return typeof value === 'number' && Number.isFinite(value) ? value : undefined
}

function nameList(value, fallback) {
  if (!Array.isArray(value)) return [...fallback]
  const names = value.filter(name => typeof name === 'string' && name !== '' && !/[\\/]/.test(name) && name !== '.' && name !== '..')
  return names.length > 0 ? names : [...fallback]
}

/**
 * Read the budget and candidate lists the installed `agent-instructions` row uses.
 * Falls back to the base-bundle defaults when the loader or the row is unavailable.
 * @param ctx - plugin context.
 * @returns normalized limits plus where they came from.
 */
function readLimits(ctx) {
  const fallback = {
    maxBytes: FALLBACK_LIMITS.maxBytes,
    maxSourceBytes: FALLBACK_LIMITS.maxSourceBytes,
    candidates: [...FALLBACK_LIMITS.candidates],
    localCandidates: [...FALLBACK_LIMITS.localCandidates],
    markers: [...FALLBACK_LIMITS.markers],
    source: 'default',
  }
  try {
    const loader = ctx.get('loader')
    if (loader === null || typeof loader !== 'object' || typeof loader.entries !== 'function') return fallback
    // `entries()` is a generator on the vendored loader (an array on older ones),
    // so iterate instead of testing Array.isArray.
    for (const entry of loader.entries()) {
      const name = entry?.options?.name
      if (typeof name !== 'string' || !name.includes('dsh-agent-instructions')) continue
      const config = entry.options.config ?? {}
      return {
        maxBytes: positiveNumber(config.maxBytes) ?? fallback.maxBytes,
        maxSourceBytes: positiveNumber(config.maxSourceBytes) ?? fallback.maxSourceBytes,
        candidates: nameList(config.instructionFileCandidates, FALLBACK_LIMITS.candidates),
        localCandidates: nameList(config.localInstructionFileCandidates, FALLBACK_LIMITS.localCandidates),
        markers: nameList(config.projectRootMarkers, FALLBACK_LIMITS.markers),
        source: 'config',
      }
    }
  } catch {
    // Loader inspection is best effort; the shown budget then uses the defaults.
  }
  return fallback
}

/**
 * Durable workspaces, in registry order. Falls back to the process working
 * directory so the panel still works when no workspace is registered yet.
 * @param ctx - plugin context.
 * @returns ordered workspace records with a non-empty path.
 */
function readWorkspaces(ctx) {
  const list = []
  try {
    const registry = ctx.get('workspaceRegistry')
    if (registry !== null && typeof registry === 'object' && typeof registry.list === 'function') {
      for (const workspace of registry.list()) {
        if (workspace === null || typeof workspace !== 'object') continue
        if (typeof workspace.path !== 'string' || workspace.path === '') continue
        list.push({
          id: typeof workspace.id === 'string' ? workspace.id : workspace.path,
          title: typeof workspace.title === 'string' && workspace.title !== '' ? workspace.title : basename(workspace.path),
          path: workspace.path,
        })
      }
    }
  } catch {
    // A registry that is still starting degrades to the working-directory row.
  }
  if (list.length === 0) {
    list.push({ id: 'process-cwd', title: basename(process.cwd()) || 'workspace', path: process.cwd() })
  }
  return list
}

/**
 * Working directory of one live root agent, used to preselect the project the
 * user is actually working in. Read-only: no session event is written.
 * @param ctx - plugin context.
 * @returns an absolute cwd, or null when no live root agent reports one.
 */
function readCurrentCwd(ctx) {
  try {
    const agents = ctx.get('agents')
    if (agents === null || typeof agents !== 'object' || typeof agents.list !== 'function') return null
    const candidates = []
    for (const agent of agents.list()) {
      const header = agent?.session?.header
      if (header === null || typeof header !== 'object') continue
      if (header.origin === 'subagent') continue
      if (typeof header.cwd !== 'string' || header.cwd === '') continue
      candidates.push({
        cwd: header.cwd,
        // A running agent is the work the user is looking at right now; among
        // idle ones the newest session is the best available hint.
        running: agent.status === 'running' ? 1 : 0,
        created: typeof header.createdAt === 'number' ? header.createdAt : 0,
      })
    }
    if (candidates.length === 0) return null
    candidates.sort((left, right) => right.running - left.running || right.created - left.created)
    return candidates[0].cwd
  } catch {
    // Live agents are an optional hint only.
  }
  return null
}

/** Nearest ancestor (inclusive) containing one of the project root markers. */
function findProjectRoot(start, markers) {
  let current = resolve(start)
  for (;;) {
    for (const marker of markers) {
      if (probeFile(join(current, marker)).exists || isDirectory(join(current, marker))) return current
    }
    const parent = dirname(current)
    if (parent === current) return resolve(start)
    current = parent
  }
}

/** Inclusive root-to-cwd directory chain, broadest first. */
function ancestorChain(root, cwd) {
  const chain = []
  let current = resolve(cwd)
  const resolvedRoot = resolve(root)
  while (!samePath(current, resolvedRoot)) {
    chain.push(current)
    const parent = dirname(current)
    if (parent === current) break
    current = parent
  }
  chain.push(resolvedRoot)
  return chain.reverse()
}

/** Whether `child` equals `parent` or lives below it. */
function isInside(parent, child) {
  const resolvedParent = resolve(parent)
  const resolvedChild = resolve(child)
  if (samePath(resolvedParent, resolvedChild)) return true
  const withSeparator = resolvedParent.endsWith('\\') || resolvedParent.endsWith('/') ? resolvedParent : resolvedParent + (CASE_INSENSITIVE ? '\\' : '/')
  const left = CASE_INSENSITIVE ? resolvedChild.toLowerCase() : resolvedChild
  const right = CASE_INSENSITIVE ? withSeparator.toLowerCase() : withSeparator
  return left.startsWith(right)
}

/**
 * Whitelist of files this plugin may read or write: every user-global candidate
 * and every candidate inside the project chain of a registered workspace.
 * @param ctx - plugin context.
 * @param limits - normalized limits with the candidate name lists.
 * @returns candidate names plus the permitted directories.
 */
function allowedLocations(ctx, limits) {
  const names = new Set([USER_GLOBAL_FILE, ...limits.candidates, ...limits.localCandidates])
  const directories = new Map()
  const add = (path) => {
    directories.set(pathKey(path), path)
  }
  const homes = resolveHomes()
  add(homes.dsh.path)
  add(homes.agents.path)
  for (const workspace of readWorkspaces(ctx)) {
    if (!isDirectory(workspace.path)) continue
    for (const directory of ancestorChain(findProjectRoot(workspace.path, limits.markers), workspace.path)) add(directory)
  }
  return { names, directories }
}

/**
 * Validate one absolute instruction path against the whitelist.
 * @param ctx - plugin context.
 * @param limits - normalized limits with the candidate name lists.
 * @param path - absolute file path requested by the browser.
 * @returns the resolved absolute path.
 * @throws ApiError 400 when the name is not a configured candidate, 403 when the directory is outside the chain.
 */
function requireInstructionPath(ctx, limits, path) {
  if (typeof path !== 'string' || path === '') throw new ApiError(400, 'MISSING_PATH', 'path is required')
  if (!path.startsWith('/') && !/^[A-Za-z]:[\\/]/.test(path) && !path.startsWith('\\\\')) {
    throw new ApiError(400, 'BAD_PATH', 'path must be absolute')
  }
  const resolved = resolve(path)
  const name = basename(resolved)
  const directory = dirname(resolved)
  const allowed = allowedLocations(ctx, limits)
  if (!allowed.names.has(name)) throw new ApiError(403, 'NAME_NOT_ALLOWED', `${name} is not a configured instruction file name`)
  if (!allowed.directories.has(pathKey(directory))) {
    throw new ApiError(403, 'DIR_NOT_ALLOWED', 'that directory is not part of a user-global or project instruction chain')
  }
  return resolved
}

/** Build one inventory entry for a candidate file. */
function entryFor({ kind, name, dir, home, label, projectRoot }) {
  const absolutePath = join(dir, name)
  const probe = probeFile(absolutePath)
  const relative = projectRoot === null ? label : relativeDirectory(projectRoot, dir)
  return {
    kind,
    name,
    dir,
    abs: absolutePath,
    rel: relative,
    ...(home === undefined ? {} : { home }),
    exists: probe.exists,
    size: probe.exists ? probe.size : 0,
    mtimeMs: probe.exists ? probe.mtimeMs : 0,
  }
}

function relativeDirectory(root, dir) {
  if (samePath(root, dir)) return '.'
  const resolvedRoot = resolve(root)
  const resolvedDir = resolve(dir)
  const prefix = resolvedRoot.endsWith('\\') || resolvedRoot.endsWith('/') ? resolvedRoot : resolvedRoot + (CASE_INSENSITIVE ? '\\' : '/')
  const left = CASE_INSENSITIVE ? resolvedDir.toLowerCase() : resolvedDir
  const right = CASE_INSENSITIVE ? prefix.toLowerCase() : prefix
  if (!left.startsWith(right)) return dir
  return resolvedDir.slice(prefix.length)
}

/** Sum of the existing candidate sizes in one list of entries. */
function totalBytes(entries) {
  return entries.reduce((sum, entry) => sum + (entry.exists ? entry.size : 0), 0)
}

/**
 * Select the project the panel should show first.
 * @param workspaces - registered workspaces in registry order.
 * @param wanted - workspace id or path from the request.
 * @param currentCwd - live root-agent working directory, if any.
 * @returns the chosen workspace, or null when none is registered.
 */
function pickWorkspace(workspaces, wanted, currentCwd) {
  if (workspaces.length === 0) return null
  if (wanted !== '') {
    const byId = workspaces.find(workspace => workspace.id === wanted)
    if (byId !== undefined) return byId
    const byPath = workspaces.find(workspace => samePath(workspace.path, wanted))
    if (byPath !== undefined) return byPath
  }
  if (currentCwd !== null) {
    const containing = workspaces.filter(workspace => isInside(workspace.path, currentCwd))
    if (containing.length > 0) {
      return containing.sort((left, right) => right.path.length - left.path.length)[0]
    }
  }
  return workspaces[0]
}

/**
 * Build the panel inventory for one selected project.
 * @param ctx - plugin context.
 * @param url - request URL carrying the optional `workspace` selector.
 * @returns the client-facing inventory payload.
 */
function buildInventory(ctx, url) {
  const limits = readLimits(ctx)
  const homes = resolveHomes()
  const workspaces = readWorkspaces(ctx)
  const currentCwd = readCurrentCwd(ctx)
  const wanted = url.searchParams.get('workspace') ?? ''
  const selected = pickWorkspace(workspaces, wanted, currentCwd)

  const globals = [
    entryFor({ kind: 'global', name: USER_GLOBAL_FILE, dir: homes.dsh.path, home: 'dsh', label: homes.dsh.display, projectRoot: null }),
    entryFor({ kind: 'global', name: USER_GLOBAL_FILE, dir: homes.agents.path, home: 'agents', label: homes.agents.display, projectRoot: null }),
  ]

  let projectRoot = null
  let chainDirs = []
  let projectEntries = []
  if (selected !== null && isDirectory(selected.path)) {
    projectRoot = findProjectRoot(selected.path, limits.markers)
    chainDirs = ancestorChain(projectRoot, selected.path)
    projectEntries = entriesForChain(chainDirs, projectRoot, limits)
  }

  return {
    ok: true,
    plugin: ID,
    now: Date.now(),
    limits: {
      maxBytes: limits.maxBytes,
      maxSourceBytes: limits.maxSourceBytes,
      candidates: limits.candidates,
      localCandidates: limits.localCandidates,
      markers: limits.markers,
      source: limits.source,
    },
    homes,
    currentCwd,
    workspaces: workspaces.map((workspace) => {
      const exists = isDirectory(workspace.path)
      const root = exists ? findProjectRoot(workspace.path, limits.markers) : workspace.path
      return {
        id: workspace.id,
        title: workspace.title,
        path: workspace.path,
        exists,
        rootHasFile: exists && probeFile(join(root, USER_GLOBAL_FILE)).exists,
        isCurrent: currentCwd === null ? false : isInside(workspace.path, currentCwd),
      }
    }),
    selected: selected === null ? null : {
      id: selected.id,
      title: selected.title,
      path: selected.path,
      exists: isDirectory(selected.path),
      projectRoot,
      chain: chainDirs.map((dir, index) => ({
        dir,
        rel: projectRoot === null ? dir : relativeDirectory(projectRoot, dir),
        role: index === 0 ? 'root' : (samePath(dir, selected.path) ? 'cwd' : 'dir'),
      })),
    },
    globals,
    project: projectEntries,
    totals: {
      global: totalBytes(globals),
      project: totalBytes(projectEntries),
    },
  }
}

/**
 * Candidate entries for one project chain, in model precedence order: directory
 * from broadest to most specific, primary candidates always listed (so a missing
 * file can be created), `.local` overlays only when they already exist.
 */
function entriesForChain(chainDirs, projectRoot, limits) {
  const entries = []
  for (const dir of chainDirs) {
    for (const name of limits.candidates) {
      entries.push(entryFor({ kind: 'project', name, dir, projectRoot }))
    }
    for (const name of limits.localCandidates) {
      const entry = entryFor({ kind: 'project', name, dir, projectRoot })
      if (entry.exists) entries.push(entry)
    }
  }
  return entries
}

async function readBody(request) {
  let body
  try {
    body = await request.json()
  } catch {
    throw new ApiError(400, 'BAD_JSON', 'request body must be a JSON object')
  }
  if (body === null || typeof body !== 'object' || Array.isArray(body)) {
    throw new ApiError(400, 'BAD_JSON', 'request body must be a JSON object')
  }
  return body
}

/**
 * Write one file atomically: a sibling temp file renamed over the target, with a
 * direct rewrite as the fallback when the rename is blocked.
 * @param file - absolute destination path.
 * @param content - UTF-8 text.
 */
function writeAtomic(file, content) {
  const directory = dirname(file)
  mkdirSync(directory, { recursive: true })
  const temp = join(directory, `.${basename(file)}.${process.pid}.${Date.now()}.tmp`)
  writeFileSync(temp, content, 'utf8')
  try {
    renameSync(temp, file)
  } catch {
    try {
      writeFileSync(file, content, 'utf8')
    } finally {
      try {
        unlinkSync(temp)
      } catch {
        // The temp file may already be gone.
      }
    }
  }
}

function timestamp() {
  const now = new Date()
  const pad = (value, width = 2) => String(value).padStart(width, '0')
  return `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`
}

/* ------------------------------------------------------------------------- */
/* git commit of one instruction file                                        */
/* ------------------------------------------------------------------------- */

/** Upper bound for one git invocation; pre-commit hooks can take a while. */
const GIT_TIMEOUT_MS = 60000

/**
 * Pick the git executable: explicit `config.gitPath`, then `$DSH_GIT_PATH`,
 * then the standard Git for Windows install locations, then `git` from PATH.
 * @param rawConfig - loader row config, optionally carrying `gitPath`.
 * @returns the executable name or absolute path passed to `execFile`.
 */
function resolveGitBinary(rawConfig) {
  const configured = typeof rawConfig?.gitPath === 'string' ? rawConfig.gitPath.trim() : ''
  if (configured !== '') return configured
  const fromEnv = typeof process.env.DSH_GIT_PATH === 'string' ? process.env.DSH_GIT_PATH.trim() : ''
  if (fromEnv !== '') return fromEnv
  if (process.platform === 'win32') {
    const candidates = ['C:\\Program Files\\Git\\cmd\\git.exe', 'C:\\Program Files (x86)\\Git\\cmd\\git.exe']
    const localAppData = process.env.LOCALAPPDATA
    if (typeof localAppData === 'string' && localAppData.trim() !== '') {
      candidates.push(join(localAppData, 'Programs', 'Git', 'cmd', 'git.exe'))
    }
    for (const candidate of candidates) {
      if (existsSync(candidate)) return candidate
    }
  }
  return 'git'
}

/** Environment for git: never prompt, no optional locks, no inherited repository overrides. */
function gitEnvironment() {
  const env = { ...process.env, GIT_TERMINAL_PROMPT: '0', GIT_OPTIONAL_LOCKS: '0' }
  for (const key of [
    'GIT_DIR', 'GIT_WORK_TREE', 'GIT_INDEX_FILE', 'GIT_COMMON_DIR',
    'GIT_OBJECT_DIRECTORY', 'GIT_ALTERNATE_OBJECT_DIRECTORIES', 'GIT_NAMESPACE', 'GIT_PREFIX',
  ]) delete env[key]
  return env
}

/**
 * Run one git command without a shell and resolve with its exit information.
 * @param binary - git executable.
 * @param args - argument vector (never shell-interpolated).
 * @param cwd - working directory.
 * @returns exit code, stdout/stderr, and the spawn error when git could not start.
 */
function runGit(binary, args, cwd) {
  return new Promise((done) => {
    execFile(binary, args, {
      cwd,
      env: gitEnvironment(),
      windowsHide: true,
      timeout: GIT_TIMEOUT_MS,
      maxBuffer: 4 * 1024 * 1024,
      encoding: 'utf8',
    }, (error, stdout, stderr) => {
      if (error === null || error === undefined) {
        done({ ok: true, code: 0, stdout: String(stdout ?? ''), stderr: String(stderr ?? ''), spawnError: null })
        return
      }
      const code = typeof error.code === 'number' ? error.code : -1
      done({
        ok: false,
        code,
        stdout: String(stdout ?? ''),
        stderr: String(stderr ?? ''),
        spawnError: code === -1 ? error : null,
      })
    })
  })
}

/** One human-readable line from a git result, for an error message. */
function gitDetail(result) {
  const text = (result.stderr || result.stdout || (result.spawnError && result.spawnError.message) || '').trim()
  const lines = text.split(/\r?\n/).map(line => line.trim()).filter(line => line !== '')
  const meaningful = lines.find(line => !/^hint:/i.test(line)) ?? lines[0] ?? ''
  return meaningful.replace(/^fatal:\s*/i, '').slice(0, 300)
}

/** Whether git refused a path because an ignore rule matches it. */
function isIgnoredPathError(result) {
  return /ignored by one of your \.gitignore files/i.test(`${result.stderr}\n${result.stdout}`)
}

/**
 * Commit one instruction file to the Git repository that contains it.
 *
 * Only this path is staged and committed (`git add -- <path>` followed by a
 * path-limited commit), so other staged or unstaged work in the repository is
 * left exactly as it was. The repository is discovered from the file's own
 * directory; a file outside any repository, an ignored untracked file, or a
 * conflicted path is reported as an error instead of being forced. A file that
 * is already in the index stays committable even when an ignore rule matches
 * its path: ignore rules only govern untracked files, and `git add` needs `-f`
 * for such paths, while `check-ignore` does not report them at all. Nothing is
 * pushed and no repository is initialized.
 *
 * @param rawConfig - loader row config (optional `gitPath`).
 * @param file - absolute, whitelisted instruction file path.
 * @returns `{ committed, reason, hash?, message?, repoRoot, relativePath }`.
 * @throws ApiError 404 when the file is gone, 409 for NOT_A_GIT_REPO / GIT_IGNORED / GIT_UNMERGED,
 *   503 when git cannot start, 500 when a git command fails.
 */
async function commitInstructionFile(rawConfig, file) {
  if (!probeFile(file).exists) throw new ApiError(404, 'NOT_FOUND', 'file does not exist')
  const git = resolveGitBinary(rawConfig)
  const dir = dirname(file)

  const top = await runGit(git, ['-C', dir, 'rev-parse', '--show-toplevel'], dir)
  if (!top.ok) {
    if (top.spawnError) throw new ApiError(503, 'GIT_UNAVAILABLE', `git executable could not be started: ${gitDetail(top)}`)
    throw new ApiError(409, 'NOT_A_GIT_REPO', 'the file is not inside a Git repository')
  }
  const topLine = top.stdout.trim().split(/\r?\n/)[0]
  const repoRoot = topLine === '' ? '' : resolve(topLine)
  const rel = repoRoot === '' ? '' : relative(repoRoot, file).split('\\').join('/')
  if (repoRoot === '' || rel === '' || rel === '..' || rel.startsWith('../') || !samePath(resolve(repoRoot, rel), file)) {
    throw new ApiError(409, 'NOT_A_GIT_REPO', 'the file is not inside a Git repository')
  }
  const inRepo = (args) => runGit(git, ['-C', repoRoot, ...args], dir)

  // Decide by the index, not by `check-ignore`: that command never reports a
  // tracked path, yet `git add` still refuses an ignored path unless forced.
  const trackedResult = await inRepo(['ls-files', '--error-unmatch', '--', rel])
  const tracked = trackedResult.ok
  if (!tracked) {
    const ignored = await inRepo(['check-ignore', '--quiet', '--', rel])
    if (ignored.ok) throw new ApiError(409, 'GIT_IGNORED', 'the file is ignored by .gitignore')
    if (ignored.code !== 1) throw new ApiError(500, 'GIT_FAILED', gitDetail(ignored) || 'git check-ignore failed')
  }

  const status = await inRepo(['-c', 'core.quotepath=false', 'status', '--porcelain=v1', '--untracked-files=all', '--', rel])
  if (!status.ok) throw new ApiError(500, 'GIT_FAILED', gitDetail(status) || 'git status failed')
  const changes = status.stdout.split(/\r?\n/).filter(line => line !== '')
  if (changes.length === 0) return { committed: false, reason: 'clean', repoRoot, relativePath: rel }
  if (changes.some(line => /^(DD|AU|UD|UA|DU|AA|UU) /.test(line))) {
    throw new ApiError(409, 'GIT_UNMERGED', 'the file has unresolved merge conflicts')
  }

  // `-f` only overrides the ignore refusal for an already tracked path; it can
  // never introduce an untracked ignored file, which was rejected above.
  const added = await inRepo(tracked ? ['add', '-f', '--', rel] : ['add', '--', rel])
  if (!added.ok) {
    if (isIgnoredPathError(added)) throw new ApiError(409, 'GIT_IGNORED', 'the file is ignored by .gitignore')
    throw new ApiError(500, 'GIT_FAILED', gitDetail(added) || 'git add failed')
  }

  const message = `docs: ${tracked ? '更新' : '新增'} ${rel}`
  const committed = await inRepo(['commit', '-m', message, '--', rel])
  if (!committed.ok) {
    const detail = gitDetail(committed)
    if (/nothing (added )?to commit|no changes added to commit/i.test(`${detail} ${committed.stdout}`)) {
      return { committed: false, reason: 'clean', repoRoot, relativePath: rel }
    }
    if (isIgnoredPathError(committed)) throw new ApiError(409, 'GIT_IGNORED', 'the file is ignored by .gitignore')
    if (committed.spawnError) throw new ApiError(503, 'GIT_UNAVAILABLE', `git executable could not be started: ${detail}`)
    throw new ApiError(500, 'GIT_FAILED', detail || 'git commit failed')
  }
  const head = await inRepo(['rev-parse', '--short', 'HEAD'])
  return {
    committed: true,
    reason: 'committed',
    hash: head.ok ? head.stdout.trim() : '',
    message,
    repoRoot,
    relativePath: rel,
  }
}

/**
 * Handle one file operation.
 * @param ctx - plugin context.
 * @param request - authenticated same-origin request.
 * @param rawConfig - loader row config (optional `gitPath` for the commit operation).
 * @returns the JSON response.
 */
async function handleFile(ctx, request, rawConfig) {
  const body = await readBody(request)
  const limits = readLimits(ctx)
  const op = typeof body.op === 'string' ? body.op : ''
  const file = requireInstructionPath(ctx, limits, body.path)

  if (op === 'read') {
    const probe = probeFile(file)
    if (!probe.exists) return json({ ok: true, path: file, exists: false })
    if (probe.size > limits.maxSourceBytes) {
      return json({ ok: true, path: file, exists: true, tooLarge: true, size: probe.size, maxSourceBytes: limits.maxSourceBytes })
    }
    let content
    try {
      content = readFileSync(file, 'utf8')
    } catch (error) {
      throw new ApiError(500, 'READ_FAILED', `could not read ${file}: ${error instanceof Error ? error.message : String(error)}`)
    }
    return json({
      ok: true,
      path: file,
      exists: true,
      content,
      size: probe.size,
      mtimeMs: probe.mtimeMs,
      hash: hashText(content),
      maxSourceBytes: limits.maxSourceBytes,
      maxBytes: limits.maxBytes,
    })
  }

  if (op === 'save') {
    const content = typeof body.content === 'string' ? body.content : null
    if (content === null) throw new ApiError(400, 'MISSING_CONTENT', 'content must be a string')
    const bytes = byteLength(content)
    if (bytes > limits.maxSourceBytes) {
      throw new ApiError(413, 'TOO_LARGE', `file would be ${bytes} bytes; the per-file read cap is ${limits.maxSourceBytes} bytes, so DSH would ignore it`)
    }
    const baseHash = typeof body.baseHash === 'string' ? body.baseHash : null
    const probe = probeFile(file)
    if (probe.exists) {
      let currentContent
      try {
        currentContent = readFileSync(file, 'utf8')
      } catch (error) {
        throw new ApiError(500, 'READ_FAILED', `could not read ${file}: ${error instanceof Error ? error.message : String(error)}`)
      }
      const currentHash = hashText(currentContent)
      if (baseHash === null) {
        throw new ApiError(409, 'CONFLICT', 'file already exists; reload it before saving')
      }
      if (baseHash !== currentHash) {
        throw new ApiError(409, 'CONFLICT', 'file changed on disk since it was opened')
      }
    } else if (baseHash !== null) {
      throw new ApiError(409, 'CONFLICT', 'file no longer exists on disk')
    }
    writeAtomic(file, content)
    const after = probeFile(file)
    return json({
      ok: true,
      path: file,
      created: !probe.exists,
      size: after.exists ? after.size : bytes,
      mtimeMs: after.exists ? after.mtimeMs : Date.now(),
      hash: hashText(content),
      maxBytes: limits.maxBytes,
    })
  }

  if (op === 'archive') {
    const probe = probeFile(file)
    if (!probe.exists) throw new ApiError(404, 'NOT_FOUND', 'file does not exist')
    const stamp = timestamp()
    let target = `${file}.bak-${stamp}`
    let counter = 1
    // Never overwrite an earlier backup taken within the same second.
    while (probeFile(target).exists) {
      if (counter > 999) throw new ApiError(409, 'TOO_MANY_BACKUPS', 'too many backups for this second; retry shortly')
      target = `${file}.bak-${stamp}-${counter}`
      counter += 1
    }
    try {
      renameSync(file, target)
    } catch (error) {
      throw new ApiError(500, 'ARCHIVE_FAILED', `could not move ${file}: ${error instanceof Error ? error.message : String(error)}`)
    }
    return json({ ok: true, path: file, archivedTo: target })
  }

  if (op === 'commit') {
    const result = await commitInstructionFile(rawConfig, file)
    return json({ ok: true, path: file, ...result })
  }

  throw new ApiError(400, 'UNKNOWN_OP', `unknown op: ${op === '' ? '(empty)' : op}`)
}

/**
 * Mount the routes and warn (instead of throwing) when the connection service is
 * unavailable, so a profile never fails to load because of this plugin.
 * @param ctx - plugin context.
 * @param rawConfig - loader row config (`rev` for hot reload, optional `gitPath`).
 */
export function apply(ctx, rawConfig) {
  const fetchRegistry = ctx.connection?.fetch
  if (fetchRegistry === null || typeof fetchRegistry !== 'object' || typeof fetchRegistry.register !== 'function') {
    try {
      ctx.logger?.('agents-instructions')?.warn('connection.fetch is unavailable; the AGENTS instruction routes are not mounted')
    } catch {
      // Logging is best effort.
    }
    return
  }

  ctx.effect(() => {
    const disposeInventory = fetchRegistry.register({
      path: INVENTORY_ROUTE,
      methods: ['GET'],
      requestBody: 'buffered',
      fetch: async (request) => {
        try {
          return json(buildInventory(ctx, new URL(request.url, 'http://localhost')))
        } catch (error) {
          return fail(error)
        }
      },
    })
    return () => {
      disposeInventory()
    }
  }, 'agents-instructions: inventory')

  ctx.effect(() => {
    const disposeFile = fetchRegistry.register({
      path: FILE_ROUTE,
      methods: ['POST'],
      requestBody: 'buffered',
      fetch: async (request) => {
        try {
          return await handleFile(ctx, request, rawConfig)
        } catch (error) {
          return fail(error)
        }
      },
    })
    return () => {
      disposeFile()
    }
  }, 'agents-instructions: file ops')
}

/** Exported for the package's own host smoke tests. */
export const __test = {
  buildInventory,
  handleFile,
  ancestorChain,
  findProjectRoot,
  readLimits,
  resolveHomes,
  allowedLocations,
  requireInstructionPath,
  readBody,
  commitInstructionFile,
  resolveGitBinary,
  gitDetail,
  ApiError,
}
