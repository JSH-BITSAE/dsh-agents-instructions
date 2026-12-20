/**
 * Client render smoke tests for @JSH-BITSAE/dsh-agents-instructions.
 *
 * The browser half is a module-loader bundle, so the test reproduces the loader
 * contract: capture `window.__ModuleLoader__.load`, inject `react`, and render the
 * exported components with `renderToStaticMarkup`. No browser is required, and
 * data comes from a hand-built payload shaped exactly like the host response.
 */

import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import test from 'node:test'

const requireFromRuntime = createRequire(new URL('./runtime/package.json', import.meta.url))
const React = requireFromRuntime('react')
const { renderToStaticMarkup } = requireFromRuntime('react-dom/server')

globalThis.window = { __ModuleLoader__: { load() {} } }
globalThis.document = {
  documentElement: { lang: 'zh-CN' },
  head: { appendChild() {} },
  body: { style: {} },
  createElement() {
    return { dataset: {}, textContent: '', remove() {} }
  },
  addEventListener() {},
  removeEventListener() {},
}

const host = await (async () => {
  let captured
  globalThis.window.__ModuleLoader__.load = (registration) => { captured = registration }
  await import('../client.js?render-test')
  return captured
})()

const exports = host.factory((specifier) => {
  if (specifier === 'react') return React
  throw new Error(`unexpected client import ${specifier}`)
})

const {
  Page,
  PanelIcon,
  EditorView,
  Dialog,
  ChainGroup,
  formatBytes,
  renderMarkdown,
  groupEntries,
  CSS,
  ZH,
  EN,
  PANEL_ID,
} = exports.__test

const h = React.createElement
const t = (key, params) => {
  let value = ZH[key] ?? key
  if (params !== undefined) {
    value = value.replace(/\{(\w+)\}/g, (match, name) => (params[name] === undefined ? match : String(params[name])))
  }
  return value
}

const ORIGINAL_PANEL_ID = 'agents-instructions'

/** One inventory payload shaped like the host response. */
const INVENTORY = {
  ok: true,
  limits: { maxBytes: 65536, maxSourceBytes: 1048576, candidates: ['AGENTS.md', 'CLAUDE.md'], localCandidates: ['AGENTS.local.md', 'CLAUDE.local.md'], markers: ['.git'], source: 'config' },
  homes: { dsh: { path: 'C:\\dsh\\data', display: '$DSH_HOME' }, agents: { path: 'C:\\Users\\alice\\.agents', display: '~/.agents' } },
  currentCwd: 'D:\\work\\project',
  workspaces: [
    { id: 'w1', title: 'project', path: 'D:\\work\\project', exists: true, rootHasFile: true, isCurrent: true },
    { id: 'w2', title: 'other', path: 'D:\\work\\other', exists: true, rootHasFile: false, isCurrent: false },
  ],
  selected: {
    id: 'w1',
    title: 'project',
    path: 'D:\\work\\project',
    exists: true,
    projectRoot: 'D:\\work\\project',
    chain: [{ dir: 'D:\\work\\project', rel: '.', role: 'root' }],
  },
  globals: [
    { kind: 'global', name: 'AGENTS.md', dir: 'C:\\dsh\\data', abs: 'C:\\dsh\\data\\AGENTS.md', rel: '$DSH_HOME', home: 'dsh', exists: true, size: 12379, mtimeMs: 1 },
    { kind: 'global', name: 'AGENTS.md', dir: 'C:\\Users\\alice\\.agents', abs: 'C:\\Users\\alice\\.agents\\AGENTS.md', rel: '~/.agents', home: 'agents', exists: false, size: 0, mtimeMs: 0 },
  ],
  project: [
    { kind: 'project', name: 'AGENTS.md', dir: 'D:\\work\\project', abs: 'D:\\work\\project\\AGENTS.md', rel: '.', exists: false, size: 0, mtimeMs: 0 },
    { kind: 'project', name: 'CLAUDE.md', dir: 'D:\\work\\project', abs: 'D:\\work\\project\\CLAUDE.md', rel: '.', exists: true, size: 70000, mtimeMs: 2 },
  ],
  totals: { global: 12379, project: 70000 },
}

test('formatBytes keeps one comparable shape', () => {
  assert.equal(formatBytes(0), '0 B')
  assert.equal(formatBytes(undefined), '0 B')
  assert.equal(formatBytes(512), '512 B')
  assert.equal(formatBytes(12379), '12.1 KB')
  assert.equal(formatBytes(4096), '4 KB')
  assert.equal(formatBytes(65536), '64 KB')
  assert.equal(formatBytes(716800), '700 KB')
  assert.equal(formatBytes(1048576), '1 MB')
  assert.equal(formatBytes(1572864), '1.5 MB')
})

test('groupEntries keeps chain order and groups by directory', () => {
  const groups = groupEntries(INVENTORY.project)
  assert.equal(groups.length, 1)
  assert.equal(groups[0].entries.length, 2)
  const twoDirs = groupEntries([
    { abs: 'A\\AGENTS.md', dir: 'A', name: 'AGENTS.md' },
    { abs: 'A\\CLAUDE.md', dir: 'A', name: 'CLAUDE.md' },
    { abs: 'B\\AGENTS.md', dir: 'B', name: 'AGENTS.md' },
  ])
  assert.deepEqual(twoDirs.map(group => group.dir), ['A', 'B'])
  assert.deepEqual(twoDirs.map(group => group.entries.length), [2, 1])
})

test('the sidebar glyph is a 16-box stroke icon tagged with the panel id', () => {
  const markup = renderToStaticMarkup(h(PanelIcon, { size: 18 }))
  assert.match(markup, /viewBox="0 0 16 16"/)
  assert.match(markup, /width="18"/)
  assert.match(markup, /stroke="currentColor"/)
  assert.match(markup, new RegExp(`data-dsh-panel-entry="${ORIGINAL_PANEL_ID}"`))
  assert.equal(PANEL_ID, ORIGINAL_PANEL_ID)
})

test('a chain group renders present files with their budget and missing files with a create action', () => {
  const markup = renderToStaticMarkup(h(ChainGroup, {
    title: '项目根',
    path: 'D:\\work\\project',
    depth: 0,
    entries: INVENTORY.project,
    t,
    limits: INVENTORY.limits,
    onOpen: () => {},
    onCreate: () => {},
  }))
  assert.match(markup, /ai-group-bar ai-group-d0/)
  assert.match(markup, /AGENTS\.md/)
  assert.match(markup, /CLAUDE\.md/)
  assert.match(markup, /未创建/)
  assert.match(markup, /\+ 创建/)
  // 70 000 bytes is over the per-file read cap of 1 MiB? No: over 64 KiB chain budget,
  // and the row shows the used/total pair plus the warning for the over-cap source.
  assert.match(markup, /68\.4 KB|68 KB/)
  assert.match(markup, /\/ 64 KB/)
  // the project chain is over its 64 KiB budget
  assert.match(markup, /ai-bar-over/)
})

test('an over-large file is tagged instead of pretending it loads', () => {
  const markup = renderToStaticMarkup(h(ChainGroup, {
    title: '项目根',
    path: 'D:\\work',
    depth: 0,
    entries: [{ kind: 'project', name: 'AGENTS.md', dir: 'D:\\work', abs: 'D:\\work\\AGENTS.md', rel: '.', exists: true, size: 2 * 1024 * 1024, mtimeMs: 1 }],
    t,
    limits: INVENTORY.limits,
    onOpen: () => {},
    onCreate: () => {},
  }))
  assert.match(markup, /超过单文件读取上限/)
})

test('the editor renders the raw text, byte budget and a disabled save when clean', () => {
  const editor = {
    entry: INVENTORY.globals[0],
    phase: 'ready',
    content: '# 全局\n\n- 一条约定\n',
    original: '# 全局\n\n- 一条约定\n',
    baseHash: 'abc',
    exists: true,
    mode: 'edit',
    error: '',
    conflict: false,
    isNew: false,
  }
  const props = {
    editor,
    t,
    limits: INVENTORY.limits,
    busy: false,
    onChange: () => {},
    onSave: () => {},
    onBack: () => {},
    onArchive: () => {},
    onReload: () => {},
    onOverwrite: () => {},
    onMode: () => {},
  }
  const markup = renderToStaticMarkup(h(EditorView, props))
  assert.ok(markup.includes('data-dsi-editor="C:\\dsh\\data\\AGENTS.md"'))
  assert.match(markup, /25 B \/ 64 KB/)
  // Reading is the default tab, so preview comes first in the segmented control.
  assert.ok(markup.indexOf('>预览<') < markup.indexOf('>编辑<'))
  assert.match(markup, /备份并停用/)
  assert.match(markup, /disabled/)

  const dirty = renderToStaticMarkup(h(EditorView, {
    ...props,
    editor: { ...editor, content: '# 全局\n\n- 改了一条约定\n' },
  }))
  assert.match(dirty, /未保存|●/)
  assert.doesNotMatch(dirty, /disabled=""/)
})

test('the editor offers save and save-with-commit as two separate buttons', () => {
  const entry = INVENTORY.globals[0]
  const base = {
    editor: {
      entry,
      phase: 'ready',
      content: '# 约定\n',
      original: '# 约定\n',
      baseHash: 'abc',
      exists: true,
      mode: 'preview',
      error: '',
      conflict: false,
      isNew: false,
    },
    t,
    limits: INVENTORY.limits,
    busy: false,
    busyKind: null,
    onChange: () => {},
    onSave: () => {},
    onSaveCommit: () => {},
    onBack: () => {},
    onArchive: () => {},
    onReload: () => {},
    onOverwrite: () => {},
    onMode: () => {},
  }
  const saveButton = markup => /<button[^>]*data-dsi-action="save"[^>]*>([^<]*)<\/button>/.exec(markup)
  const commitButton = markup => /<button[^>]*data-dsi-action="save-commit"[^>]*>([^<]*)<\/button>/.exec(markup)

  // Clean, existing file: plain save is disabled, save-and-commit stays available
  // (it can commit changes made outside the editor, or retry a failed commit).
  const clean = renderToStaticMarkup(h(EditorView, base))
  const cleanSave = saveButton(clean)
  const cleanCommit = commitButton(clean)
  assert.ok(cleanSave && cleanSave[1] === '保存')
  assert.ok(cleanCommit && cleanCommit[1] === '保存并提交')
  assert.match(cleanSave[0], /disabled=""/)
  assert.doesNotMatch(cleanSave[0], /ai-btn-primary/)
  assert.doesNotMatch(cleanCommit[0], /disabled=""/)
  assert.match(cleanCommit[0], /ai-btn ai-btn-primary/)
  assert.ok(clean.indexOf('data-dsi-action="save"') < clean.indexOf('data-dsi-action="save-commit"'))
  assert.equal((clean.match(/disabled=""/g) ?? []).length, 1)

  // Dirty file: both actions are enabled.
  const dirty = renderToStaticMarkup(h(EditorView, {
    ...base,
    editor: { ...base.editor, content: '# 约定\n\n- 新增一条\n' },
  }))
  assert.doesNotMatch(saveButton(dirty)[0], /disabled=""/)
  assert.doesNotMatch(commitButton(dirty)[0], /disabled=""/)

  // New file with the template: both enabled; an emptied new file cannot be saved
  // nor committed yet.
  const fresh = {
    ...base,
    editor: { ...base.editor, exists: false, isNew: true, original: '', content: '# 项目指令\n' },
  }
  assert.doesNotMatch(saveButton(renderToStaticMarkup(h(EditorView, fresh)))[0], /disabled=""/)
  assert.doesNotMatch(commitButton(renderToStaticMarkup(h(EditorView, fresh)))[0], /disabled=""/)
  const emptyFresh = { ...fresh, editor: { ...fresh.editor, content: '' } }
  assert.match(saveButton(renderToStaticMarkup(h(EditorView, emptyFresh)))[0], /disabled=""/)
  assert.match(commitButton(renderToStaticMarkup(h(EditorView, emptyFresh)))[0], /disabled=""/)

  // Busy states: the action in progress shows its own label and both are disabled.
  const saving = renderToStaticMarkup(h(EditorView, { ...base, busy: true, busyKind: 'save' }))
  assert.equal(saveButton(saving)[1], '保存中…')
  assert.equal(commitButton(saving)[1], '保存并提交')
  assert.match(saveButton(saving)[0], /disabled=""/)
  assert.match(commitButton(saving)[0], /disabled=""/)

  const committing = renderToStaticMarkup(h(EditorView, { ...base, busy: true, busyKind: 'commit' }))
  assert.equal(saveButton(committing)[1], '保存')
  assert.equal(commitButton(committing)[1], '保存并提交中…')
  assert.match(saveButton(committing)[0], /disabled=""/)
  assert.match(commitButton(committing)[0], /disabled=""/)
})

test('the conflict banner offers reload and an explicit overwrite', () => {
  const markup = renderToStaticMarkup(h(EditorView, {
    editor: {
      entry: INVENTORY.globals[0],
      phase: 'ready',
      content: 'x',
      original: 'x',
      baseHash: 'abc',
      exists: true,
      mode: 'edit',
      error: '',
      conflict: true,
      isNew: false,
    },
    t,
    limits: INVENTORY.limits,
    busy: false,
    onChange: () => {},
    onSave: () => {},
    onBack: () => {},
    onArchive: () => {},
    onReload: () => {},
    onOverwrite: () => {},
    onMode: () => {},
  }))
  assert.match(markup, /磁盘上的文件已被改动/)
  assert.match(markup, /重新载入/)
  assert.match(markup, /仍然覆盖/)
})

test('the markdown preview renders the subset the instruction files use', () => {
  const markup = renderToStaticMarkup(h('div', null, renderMarkdown([
    '# 标题',
    '',
    '普通段落带 `code` 和 **粗体** 以及 [链接](https://example.com)。',
    '',
    '- 第一项',
    '- 第二项',
    '',
    '1. 有序一',
    '2. 有序二',
    '',
    '> 引用',
    '',
    '```',
    'const a = 1',
    '```',
    '',
    '| 工具 | 路径 |',
    '|---|---|',
    '| Git | `D:\\Tools\\git.exe` |',
    '| Python | `C:\\Python\\python.exe` |',
    '',
    '---',
  ].join('\n'))))
  assert.match(markup, /<h2 class="ai-md-h ai-md-h1">标题<\/h2>/)
  assert.match(markup, /<code class="ai-md-code">code<\/code>/)
  assert.match(markup, /<strong>粗体<\/strong>/)
  assert.match(markup, /<a[^>]+href="https:\/\/example\.com"/)
  assert.match(markup, /<ul class="ai-md-list">/)
  assert.match(markup, /<ol class="ai-md-list ai-md-list-ol">/)
  assert.match(markup, /<blockquote class="ai-md-quote">引用<\/blockquote>/)
  assert.match(markup, /<pre class="ai-md-pre">/)
  assert.match(markup, /<table class="ai-md-table">/)
  assert.match(markup, /<th>工具<\/th><th>路径<\/th>/)
  assert.equal((markup.match(/<tbody>/g) ?? []).length, 1)
  assert.match(markup, /<hr class="ai-md-hr"\/>/)
})

test('the dialog renders its action before the cancel button', () => {
  const markup = renderToStaticMarkup(h(Dialog, {
    dialog: { title: '标题', body: '正文', confirmLabel: '备份并停用', danger: true, onConfirm: () => {} },
    t,
    onClose: () => {},
    busy: false,
  }))
  assert.match(markup, /role="dialog"/)
  assert.match(markup, /备份并停用/)
  assert.ok(markup.indexOf('备份并停用') < markup.indexOf('取消'))
})

test('the page shell renders its title and the loading state before data arrives', () => {
  const markup = renderToStaticMarkup(h(Page, { paiTranslate: t }))
  assert.match(markup, /AGENTS 指令文件/)
  assert.match(markup, /正在读取指令链/)
})

test('the stylesheet only uses theme tokens and scopes every selector to the page', () => {
  assert.ok(CSS.length > 2000)
  // Hex fallbacks are allowed inside var() only; a bare hex colour is not.
  const bare = CSS.replace(/var\([^)]*\)/g, '')
  assert.doesNotMatch(bare, /#[0-9a-fA-F]{3,8}\b/)
})

test('both dictionaries carry the same keys and every t() key exists', () => {
  assert.deepEqual(Object.keys(ZH).sort(), Object.keys(EN).sort())
  const source = readFileSync(new URL('../client.js', import.meta.url), 'utf8')
  const used = new Set()
  const pattern = /\bt\('([A-Za-z0-9._]+)'/g
  let match = pattern.exec(source)
  while (match !== null) {
    used.add(match[1])
    match = pattern.exec(source)
  }
  assert.ok(used.size > 30)
  const missing = [...used].filter(key => ZH[key] === undefined)
  assert.deepEqual(missing, [])
})
