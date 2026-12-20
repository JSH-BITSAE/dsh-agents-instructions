window.__ModuleLoader__.load({
  id: '@JSH-BITSAE/dsh-agents-instructions',
  factory(require) {
    const React = require('react')
    const h = React.createElement
    const {
      useCallback,
      useEffect,
      useMemo,
      useRef,
      useState,
    } = React

    /* --------------------------------------------------------------------- */
    /* identity, routes, dictionaries                                        */
    /* --------------------------------------------------------------------- */

    /**
     * Module registration id. It MUST equal the package name: the client module
     * system keys factories by the boot-graph row id, and a mismatch makes this
     * bundle "load without registering" (the plugin then has no fiber at all).
     */
    const ID = '@JSH-BITSAE/dsh-agents-instructions'
    /** Locale namespace owned by this plugin. */
    const NS = 'agentsInstructions'
    /** Sidebar seat id and the `main` slot key it opens. They must be identical. */
    const PANEL_ID = 'agents-instructions'
    /** Document-relative routes (the GUI may be mounted below a prefix). */
    const ROUTE_INVENTORY = 'api/agents-instructions/inventory'
    const ROUTE_FILE = 'api/agents-instructions/file'

    const ZH = {
      'panel.agents': 'AGENTS指令文件',
      'page.title': 'AGENTS 指令文件',
      'page.project': '项目',
      'action.refresh': '刷新',
      'action.create': '创建',
      'action.save': '保存',
      'action.saving': '保存中…',
      'action.saveCommit': '保存并提交',
      'action.savingCommit': '保存并提交中…',
      'action.edit': '编辑',
      'action.preview': '预览',
      'action.back': '全部指令',
      'action.archive': '备份并停用',
      'action.reload': '重新载入',
      'action.overwrite': '仍然覆盖',
      'action.cancel': '取消',
      'action.retry': '重试',
      'action.discard': '放弃修改',
      'section.global': '全局',
      'section.project': '项目',
      'budget.used': '{used} / {max}',
      'budget.chain': '链路 {used} / {max}',
      'budget.none': '预算未设置',
      'budget.off': '预算已关闭',
      'budget.over': '超出链路预算，DSH 会省略或截断部分内容',
      'group.dsh': '主目录',
      'group.agents': '共享根',
      'role.root': '项目根',
      'role.cwd': '工作目录',
      'role.dir': '子目录',
      'tag.cwd': '工作目录',
      'tag.root': '根',
      'file.missing': '未创建',
      'file.overSource': '超过单文件读取上限，会被忽略',
      'empty.project': '这个项目还没有项目级指令文件。',
      'empty.projectBody': '在项目根创建一个 AGENTS.md，写入只属于这个项目的约定。',
      'empty.workspace': '没有已注册的工作区',
      'empty.workspaceBody': '打开任意会话后，这里会列出该项目的指令链。',
      'empty.chain': '这些目录都还没有指令文件',
      'error.load': '读取指令链失败：{error}',
      'error.read': '读取文件失败：{error}',
      'error.save': '保存失败：{error}',
      'error.commit': '提交失败：{error}',
      'error.commitAfterSave': '已保存，但提交失败：{error}',
      'error.commitNotRepo': '该文件不在 Git 仓库中',
      'error.commitIgnored': '该文件被 .gitignore 忽略',
      'error.commitNoGit': '未找到可用的 git',
      'error.archive': '操作失败：{error}',
      'error.tooLarge': '文件 {size}，超过单文件读取上限 {max}；DSH 会直接忽略它。',
      'notice.saved': '已保存 · 下一轮会话生效',
      'notice.created': '已创建 · 下一轮会话生效',
      'notice.savedCommitted': '已保存并提交 {hash}',
      'notice.committed': '已提交 {hash}',
      'notice.savedNothingToCommit': '已保存 · 没有需要提交的更改',
      'notice.nothingToCommit': '没有需要提交的更改',
      'notice.archived': '已停用，原文件备份为 {name}',
      'notice.refreshed': '已刷新',
      'editor.unsaved': '未保存',
      'editor.chars': '{n} 字符',
      'editor.lines': '{n} 行',
      'editor.bytes': '{n}',
      'editor.empty': '文件为空。写一点上下文或约定，或者离开此页。',
      'editor.reloadHint': '重新载入会丢弃当前修改。',
      'conflict.title': '磁盘上的文件已被改动',
      'conflict.body': '为避免覆盖别处的修改，本次保存已停止。重新载入最新内容，或确认覆盖。',
      'archive.title': '备份并停用这个文件？',
      'archive.body': '文件会被改名为「{name}.bak-时间戳」，DSH 不再加载它。需要恢复时把文件改回原名即可。',
      'discard.title': '放弃未保存的修改？',
      'discard.body': '离开后本次编辑不会保留。',
      'template.global': '# 全局工作约定\n\n## 通用约定\n- \n\n## 注意\n- 只写跨项目通用的内容；项目专属规则写进项目的 AGENTS.md。\n',
      'template.project': '# 项目指令\n\n## 背景\n- \n\n## 约定\n- \n',
      'create.title': '创建 {name}',
      'create.body': '位置：{path}',
      'state.loading': '正在读取指令链…',
      'state.error': '读取失败',
      'state.retry': '重试',
      'state.missingDir': '工作区目录不存在',
    }

    const EN = {
      'panel.agents': 'AGENTS files',
      'page.title': 'AGENTS instruction files',
      'page.project': 'Project',
      'action.refresh': 'Refresh',
      'action.create': 'Create',
      'action.save': 'Save',
      'action.saving': 'Saving…',
      'action.saveCommit': 'Save & commit',
      'action.savingCommit': 'Saving & committing…',
      'action.edit': 'Edit',
      'action.preview': 'Preview',
      'action.back': 'All instructions',
      'action.archive': 'Back up and disable',
      'action.reload': 'Reload',
      'action.overwrite': 'Overwrite anyway',
      'action.cancel': 'Cancel',
      'action.retry': 'Retry',
      'action.discard': 'Discard changes',
      'section.global': 'Global',
      'section.project': 'Project',
      'budget.used': '{used} / {max}',
      'budget.chain': 'chain {used} / {max}',
      'budget.none': 'No budget',
      'budget.off': 'Budget disabled',
      'budget.over': 'Over the chain budget: DSH omits or truncates part of the content',
      'group.dsh': 'Harness home',
      'group.agents': 'Shared root',
      'role.root': 'Project root',
      'role.cwd': 'Working directory',
      'role.dir': 'Subdirectory',
      'tag.cwd': 'cwd',
      'tag.root': 'root',
      'file.missing': 'not created',
      'file.overSource': 'Over the per-file read cap, ignored',
      'empty.project': 'This project has no project-level instruction file yet.',
      'empty.projectBody': 'Create an AGENTS.md in the project root with the conventions that belong to this project only.',
      'empty.workspace': 'No registered workspace',
      'empty.workspaceBody': 'Open a session and the instruction chain of that project shows up here.',
      'empty.chain': 'No instruction files in these directories yet',
      'error.load': 'Could not read the instruction chain: {error}',
      'error.read': 'Could not read the file: {error}',
      'error.save': 'Save failed: {error}',
      'error.commit': 'Commit failed: {error}',
      'error.commitAfterSave': 'Saved, but the commit failed: {error}',
      'error.commitNotRepo': 'this file is not inside a Git repository',
      'error.commitIgnored': 'this file is ignored by .gitignore',
      'error.commitNoGit': 'no usable git executable was found',
      'error.archive': 'Action failed: {error}',
      'error.tooLarge': 'File is {size}, over the {max} per-file read cap, so DSH ignores it.',
      'notice.saved': 'Saved · applied on the next turn',
      'notice.created': 'Created · applied on the next turn',
      'notice.savedCommitted': 'Saved and committed {hash}',
      'notice.committed': 'Committed {hash}',
      'notice.savedNothingToCommit': 'Saved · nothing to commit',
      'notice.nothingToCommit': 'Nothing to commit',
      'notice.archived': 'Disabled; the original is backed up as {name}',
      'notice.refreshed': 'Refreshed',
      'editor.unsaved': 'unsaved',
      'editor.chars': '{n} chars',
      'editor.lines': '{n} lines',
      'editor.bytes': '{n}',
      'editor.empty': 'The file is empty. Add some context or conventions, or leave this page.',
      'editor.reloadHint': 'Reloading discards the current edits.',
      'conflict.title': 'The file changed on disk',
      'conflict.body': 'The save was stopped so the other edit is not overwritten. Reload the latest content, or overwrite it deliberately.',
      'archive.title': 'Back up and disable this file?',
      'archive.body': 'The file is renamed to "{name}.bak-<timestamp>" and DSH stops loading it. Rename it back to restore it.',
      'discard.title': 'Discard unsaved changes?',
      'discard.body': 'Edits are lost when you leave this page.',
      'template.global': '# Global conventions\n\n## General\n- \n\n## Notes\n- Keep only cross-project rules here; project-specific rules belong in the project AGENTS.md.\n',
      'template.project': '# Project instructions\n\n## Context\n- \n\n## Conventions\n- \n',
      'create.title': 'Create {name}',
      'create.body': 'Location: {path}',
      'state.loading': 'Reading the instruction chain…',
      'state.error': 'Read failed',
      'state.retry': 'Retry',
      'state.missingDir': 'The workspace directory does not exist',
    }

    function interpolate(text, params) {
      if (typeof text !== 'string' || params === undefined || params === null) return text
      return text.replace(/\{(\w+)\}/g, (match, name) => (params[name] === undefined ? match : String(params[name])))
    }

    function dictionaryText(key) {
      const zh = ZH[key]
      return zh === undefined ? key : zh
    }

    /**
     * Build the panel translator. The locale service is optional: when it is not
     * available yet the Chinese dictionary is used, then `{name}` interpolation.
     * @param ctx - browser plugin context.
     * @returns `(key, params?) => string`.
     */
    function createTranslator(ctx) {
      let bound = null
      try {
        bound = typeof ctx.locale?.bind === 'function' ? ctx.locale.bind(NS) : null
      } catch {
        bound = null
      }
      return (key, params) => {
        let value
        if (bound !== null) {
          try {
            value = bound(key)
          } catch {
            value = undefined
          }
        }
        if (value === undefined || value === null || value === key) value = dictionaryText(key)
        return interpolate(value, params)
      }
    }

    /* --------------------------------------------------------------------- */
    /* formatting helpers                                                    */
    /* --------------------------------------------------------------------- */

    /** Human byte size with a fixed, comparable shape (`4.2 KB`, `64 KB`, `1 MB`, `0 B`). */
    function formatBytes(bytes) {
      if (typeof bytes !== 'number' || !Number.isFinite(bytes) || bytes <= 0) return '0 B'
      if (bytes < 1024) return `${Math.round(bytes)} B`
      const kb = bytes / 1024
      if (kb < 10) return `${kb.toFixed(2).replace(/\.?0+$/, '')} KB`
      if (kb < 100) return `${kb.toFixed(1).replace(/\.0$/, '')} KB`
      if (kb < 1024) return `${Math.round(kb)} KB`
      return `${(kb / 1024).toFixed(1).replace(/\.0$/, '')} MB`
    }

    function byteLengthOf(text) {
      if (typeof text !== 'string' || text === '') return 0
      if (typeof TextEncoder === 'function') return new TextEncoder().encode(text).length
      return unescape(encodeURIComponent(text)).length
    }

    function ratioOf(used, max) {
      if (typeof max !== 'number' || !Number.isFinite(max) || max <= 0) return 0
      return Math.max(0, Math.min(1, used / max))
    }

    function basenameOf(path) {
      if (typeof path !== 'string') return ''
      const parts = path.split(/[\\/]/)
      return parts[parts.length - 1] || path
    }

    /** Join a directory and a bare file name with the separator the path already uses. */
    function joinPath(dir, name) {
      if (typeof dir !== 'string' || dir === '') return name
      const separator = dir.includes('\\') ? '\\' : '/'
      return /[\\/]$/.test(dir) ? `${dir}${name}` : `${dir}${separator}${name}`
    }

    function messageOf(error) {
      if (error === null || error === undefined) return 'unknown error'
      if (typeof error === 'string') return error
      if (typeof error.message === 'string' && error.message !== '') return error.message
      return String(error)
    }

    /* --------------------------------------------------------------------- */
    /* API client                                                            */
    /* --------------------------------------------------------------------- */

    class ClientApiError extends Error {
      constructor(message, code, status) {
        super(message)
        this.name = 'ClientApiError'
        this.code = code
        this.status = status
      }
    }

    function withQuery(path, params) {
      const entries = Object.entries(params ?? {}).filter(([, value]) => value !== undefined && value !== null && value !== '')
      if (entries.length === 0) return path
      const query = new URLSearchParams(entries).toString()
      return `${path}?${query}`
    }

    async function readApiResponse(response) {
      let body
      try {
        body = await response.json()
      } catch {
        body = undefined
      }
      if (!response.ok || body === null || typeof body !== 'object' || body.ok === false) {
        const code = body !== null && typeof body === 'object' && typeof body.code === 'string' ? body.code : `HTTP_${response.status}`
        const message = body !== null && typeof body === 'object' && typeof body.error === 'string'
          ? body.error
          : `request failed with status ${response.status}`
        throw new ClientApiError(message, code, response.status)
      }
      return body
    }

    async function apiGet(path) {
      const response = await fetch(path, {
        method: 'GET',
        credentials: 'same-origin',
        headers: { accept: 'application/json' },
      })
      return readApiResponse(response)
    }

    async function apiPost(path, payload) {
      const response = await fetch(path, {
        method: 'POST',
        credentials: 'same-origin',
        headers: { accept: 'application/json', 'content-type': 'application/json' },
        body: JSON.stringify(payload),
      })
      return readApiResponse(response)
    }

    function loadInventory(workspace) {
      return apiGet(withQuery(ROUTE_INVENTORY, workspace === undefined || workspace === '' ? {} : { workspace }))
    }

    function fileOperation(op, payload) {
      return apiPost(ROUTE_FILE, { op, ...payload })
    }

    /* --------------------------------------------------------------------- */
    /* Markdown-lite preview                                                 */
    /* --------------------------------------------------------------------- */

    const INLINE_PATTERN = /(`[^`]+`|\*\*[^*]+\*\*|\[[^\]]+\]\([^)\s]+\))/g

    /**
     * Render the inline subset the instruction files actually use: inline code,
     * bold and links. Everything else stays literal text.
     * @param text - one line of source.
     * @param keyPrefix - React key prefix for the produced siblings.
     * @returns React children.
     */
    function renderInline(text, keyPrefix) {
      const nodes = []
      let last = 0
      let index = 0
      INLINE_PATTERN.lastIndex = 0
      let match = INLINE_PATTERN.exec(text)
      while (match !== null) {
        if (match.index > last) nodes.push(text.slice(last, match.index))
        const token = match[0]
        if (token.startsWith('`')) {
          nodes.push(h('code', { key: `${keyPrefix}-c${index}`, className: 'ai-md-code' }, token.slice(1, -1)))
        } else if (token.startsWith('**')) {
          nodes.push(h('strong', { key: `${keyPrefix}-b${index}` }, token.slice(2, -2)))
        } else {
          const link = /^\[([^\]]+)\]\(([^)\s]+)\)$/.exec(token)
          if (link === null) {
            nodes.push(token)
          } else {
            nodes.push(h('a', {
              key: `${keyPrefix}-a${index}`,
              className: 'ai-md-link',
              href: link[2],
              target: '_blank',
              rel: 'noreferrer noopener',
            }, link[1]))
          }
        }
        index += 1
        last = match.index + token.length
        match = INLINE_PATTERN.exec(text)
      }
      if (last < text.length) nodes.push(text.slice(last))
      return nodes
    }

    const LIST_PATTERN = /^\s*(?:[-*+]|\d+\.)\s+/
    const HEADING_PATTERN = /^(#{1,6})\s+(.*)$/
    const FENCE_PATTERN = /^\s*```/
    const TABLE_ROW_PATTERN = /^\s*\|.*\|\s*$/
    const TABLE_SEPARATOR_PATTERN = /^\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?$/

    function splitTableRow(row) {
      return row.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map(cell => cell.trim())
    }

    /**
     * Render a light Markdown preview: headings, lists, quotes, fenced code,
     * rules and paragraphs. Tables and raw HTML stay literal on purpose.
     * @param text - full file content.
     * @returns React nodes.
     */
    function renderMarkdown(text) {
      const lines = String(text ?? '').split('\n')
      const blocks = []
      let paragraph = []
      let list = null
      let key = 0

      const flushParagraph = () => {
        if (paragraph.length === 0) return
        const body = paragraph.join(' ')
        paragraph = []
        blocks.push(h('p', { key: `p${key++}`, className: 'ai-md-p' }, renderInline(body, `p${key}`)))
      }
      const flushList = () => {
        if (list === null) return
        const Tag = list.ordered ? 'ol' : 'ul'
        const items = list.items
        list = null
        blocks.push(h(Tag, { key: `l${key++}`, className: `ai-md-list${Tag === 'ol' ? ' ai-md-list-ol' : ''}` }, items.map((item, itemIndex) => h('li', { key: `li${itemIndex}` }, renderInline(item, `li${key}-${itemIndex}`)))))
      }
      const flushAll = () => {
        flushParagraph()
        flushList()
      }

      let index = 0
      while (index < lines.length) {
        const line = lines[index]
        if (FENCE_PATTERN.test(line)) {
          flushAll()
          index += 1
          const code = []
          while (index < lines.length && !FENCE_PATTERN.test(lines[index])) {
            code.push(lines[index])
            index += 1
          }
          index += 1
          blocks.push(h('pre', { key: `code${key++}`, className: 'ai-md-pre' }, h('code', null, code.join('\n'))))
          continue
        }
        if (/^\s*$/.test(line)) {
          flushAll()
          index += 1
          continue
        }
        const heading = HEADING_PATTERN.exec(line)
        if (heading !== null) {
          flushAll()
          const level = Math.min(4, heading[1].length)
          blocks.push(h(`h${level + 1}`, { key: `h${key++}`, className: `ai-md-h ai-md-h${level}` }, renderInline(heading[2], `h${key}`)))
          index += 1
          continue
        }
        if (/^\s*(?:-{3,}|\*{3,}|_{3,})\s*$/.test(line)) {
          flushAll()
          blocks.push(h('hr', { key: `hr${key++}`, className: 'ai-md-hr' }))
          index += 1
          continue
        }
        if (TABLE_ROW_PATTERN.test(line)) {
          flushAll()
          const rawRows = []
          while (index < lines.length && TABLE_ROW_PATTERN.test(lines[index])) {
            rawRows.push(lines[index])
            index += 1
          }
          const parsedRows = rawRows.map(splitTableRow)
          // A GFM table is `header | --- | body`; without the separator the rows
          // are just data, so the first row is not promoted to a header.
          const hasHeader = rawRows.length > 1 && TABLE_SEPARATOR_PATTERN.test(rawRows[1].replace(/\s/g, ''))
          const header = hasHeader ? parsedRows[0] : null
          const rest = hasHeader ? parsedRows.slice(2) : parsedRows
          blocks.push(h('div', { key: `tbl${key++}`, className: 'ai-md-table-wrap' },
            h('table', { className: 'ai-md-table' },
              header === null ? null : h('thead', null, h('tr', null, header.map((cell, cellIndex) => h('th', { key: `th${cellIndex}` }, renderInline(cell, `th${cellIndex}`))))),
              rest.length === 0 ? null : h('tbody', null, rest.map((row, rowIndex) => h('tr', { key: `tr${rowIndex}` }, row.map((cell, cellIndex) => h('td', { key: `td${cellIndex}` }, renderInline(cell, `td${rowIndex}-${cellIndex}`)))))),
            ),
          ))
          continue
        }
        if (LIST_PATTERN.test(line)) {
          flushParagraph()
          const ordered = /^\s*\d+\./.test(line)
          if (list === null || list.ordered !== ordered) {
            flushList()
            list = { ordered, items: [] }
          }
          list.items.push(line.replace(LIST_PATTERN, ''))
          index += 1
          continue
        }
        if (/^\s*>\s?/.test(line)) {
          flushAll()
          blocks.push(h('blockquote', { key: `q${key++}`, className: 'ai-md-quote' }, renderInline(line.replace(/^\s*>\s?/, ''), `q${key}`)))
          index += 1
          continue
        }
        flushList()
        paragraph.push(line.trim())
        index += 1
      }
      flushAll()
      if (blocks.length === 0) return null
      return blocks
    }

    /* --------------------------------------------------------------------- */
    /* small building blocks                                                 */
    /* --------------------------------------------------------------------- */

    /** Sidebar seat glyph: the official "context injection" mark, in currentColor. */
    function PanelIcon(props) {
      const size = props === undefined || props === null ? undefined : props.size
      const edge = Number.isFinite(size) ? size : 16
      return h('svg', {
        viewBox: '0 0 16 16',
        width: edge,
        height: edge,
        fill: 'none',
        stroke: 'currentColor',
        strokeWidth: 1.3,
        strokeLinecap: 'round',
        strokeLinejoin: 'round',
        'aria-hidden': 'true',
        'data-dsh-panel-entry': PANEL_ID,
      },
      h('path', { key: 'sheet', d: 'M5 2.5H3.5C3.23478 2.5 2.98043 2.60536 2.79289 2.79289C2.60536 2.98043 2.5 3.23478 2.5 3.5V13.5C2.5 13.7652 2.60536 14.0196 2.79289 14.2071C2.98043 14.3946 3.23478 14.5 3.5 14.5H12.5C12.7652 14.5 13.0196 14.3946 13.2071 14.2071C13.3946 14.0196 13.5 13.7652 13.5 13.5V3.5C13.5 3.23478 13.3946 2.98043 13.2071 2.79289C13.0196 2.60536 12.7652 2.5 12.5 2.5H11' }),
      h('path', { key: 'arrow', d: 'M8 0.5V7.5' }),
      h('path', { key: 'head', d: 'M5.5 5L8 7.5L10.5 5' }),
      h('path', { key: 'body', d: 'M5.5 11H10.5' }),
      )
    }

    /**
     * Budget readout: the used/total pair plus a slim fill bar. The bar turns to
     * the warning colour past the budget instead of growing a second meaning.
     */
    function Budget(props) {
      const { used, max, t, over, chain } = props
      const off = typeof max !== 'number' || !Number.isFinite(max) || max <= 0
      const ratio = ratioOf(used, max)
      const isOver = over === true || (off !== true && used > max)
      const text = off
        ? t('budget.off')
        : chain === true ? t('budget.chain', { used: formatBytes(used), max: formatBytes(max) }) : t('budget.used', { used: formatBytes(used), max: formatBytes(max) })
      return h('span', { className: `ai-budget${isOver ? ' ai-budget-over' : ''}` },
        h('span', { className: 'ai-budget-num' }, text),
        off ? null : h('span', { className: `ai-bar${isOver ? ' ai-bar-over' : ''}`, 'aria-hidden': 'true' },
          h('span', { className: 'ai-bar-fill', style: { width: `${Math.round(ratio * 100)}%` } }),
        ),
      )
    }

    function Tag(props) {
      return h('span', { className: `ai-tag ai-tag-${props.tone ?? 'muted'}` }, props.children)
    }

    /* --------------------------------------------------------------------- */
    /* page: list                                                            */
    /* --------------------------------------------------------------------- */

    function groupKeyOf(entry) {
      return entry.abs.slice(0, entry.abs.length - entry.name.length).replace(/[\\/]+$/, '')
    }

    /**
     * One directory inside a chain: a precedence bar, the directory label and the
     * candidate files living in it.
     */
    function ChainGroup(props) {
      const { title, path, depth, entries, t, onOpen, onCreate, limits } = props
      const depthClass = `ai-group-d${Math.min(3, depth)}`
      return h('section', { className: 'ai-group', 'data-dsi-group': path },
        h('span', { className: `ai-group-bar ${depthClass}`, 'aria-hidden': 'true' }),
        h('div', { className: 'ai-group-body' },
          h('div', { className: 'ai-group-head' },
            h('span', { className: 'ai-group-title' }, title),
            h('span', { className: 'ai-group-path', title: path }, path),
          ),
          h('div', { className: 'ai-files' }, entries.map((entry) => h(FileRow, {
            key: entry.abs,
            entry,
            t,
            limits,
            onOpen,
            onCreate,
          }))),
        ),
      )
    }

    /** One candidate file: present files open the editor, missing ones offer creation. */
    function FileRow(props) {
      const { entry, t, limits, onOpen, onCreate } = props
      const missing = entry.exists !== true
      const overSource = typeof limits?.maxSourceBytes === 'number' && entry.size > limits.maxSourceBytes
      const used = entry.size
      const max = limits?.maxBytes
      if (missing) {
        return h('div', { className: 'ai-file ai-file-missing', 'data-dsi-file': entry.abs, 'data-state': 'missing' },
          h('span', { className: 'ai-file-name' }, entry.name),
          h('span', { className: 'ai-file-side' },
            h(Tag, { tone: 'muted' }, t('file.missing')),
            h('button', {
              type: 'button',
              className: 'ai-mini',
              onClick: () => onCreate(entry),
              'aria-label': `${t('action.create')} ${entry.name}`,
            }, `+ ${t('action.create')}`),
          ),
        )
      }
      return h('button', {
        type: 'button',
        className: 'ai-file',
        'data-dsi-file': entry.abs,
        'data-state': 'present',
        title: entry.abs,
        onClick: () => onOpen(entry),
      },
      h('span', { className: 'ai-file-name' }, entry.name),
      overSource ? h(Tag, { tone: 'warn' }, t('file.overSource')) : null,
      h('span', { className: 'ai-file-side' },
        h(Budget, { used, max, t }),
      ),
      )
    }

    function PageHeader(props) {
      const { t, onRefresh, busy } = props
      return h('header', { className: 'ai-head' },
        h('div', { className: 'ai-heading' },
          h('h1', { className: 'ai-title' }, t('page.title')),
        ),
        h('div', { className: 'ai-tools' },
          h('button', {
            type: 'button',
            className: 'ai-btn',
            onClick: onRefresh,
            disabled: busy === true,
          }, t('action.refresh')),
        ),
      )
    }

    /** Project selector, rendered inside the project section header. */
    function WorkspacePicker(props) {
      const { inventory, t, onSelect } = props
      const workspaces = Array.isArray(inventory?.workspaces) ? inventory.workspaces : []
      if (workspaces.length === 0) return null
      return h('select', {
        className: 'ai-select',
        value: inventory?.selected?.id ?? '',
        onChange: (event) => onSelect(event.target.value),
        'aria-label': t('page.project'),
      }, workspaces.map((workspace) => h('option', { key: workspace.id, value: workspace.id, title: workspace.path }, workspace.isCurrent ? `${workspace.title} · ${t('tag.cwd')}` : workspace.title)))
    }

    function SectionHead(props) {
      const { title, used, max, t, control } = props
      return h('div', { className: 'ai-section-head' },
        h('div', { className: 'ai-section-titles' },
          h('span', { className: 'ai-section-title' }, title),
          control === undefined ? null : control,
        ),
        h(Budget, { used, max, t, over: used > max, chain: true }),
      )
    }

    function EmptyState(props) {
      return h('div', { className: 'ai-empty' },
        h('span', { className: 'ai-empty-title' }, props.title),
        props.body === undefined ? null : h('span', { className: 'ai-empty-body' }, props.body),
        props.action === undefined ? null : props.action,
      )
    }

    /** Group entries of one chain by their directory, preserving chain order. */
    function groupEntries(entries) {
      const groups = []
      const index = new Map()
      for (const entry of entries) {
        const key = groupKeyOf(entry)
        let group = index.get(key)
        if (group === undefined) {
          group = { key, dir: key, entries: [] }
          index.set(key, group)
          groups.push(group)
        }
        group.entries.push(entry)
      }
      return groups
    }

    /** Map one chain directory to its display role inside the project chain. */
    function roleOf(selected, dir, chainIndex) {
      if (chainIndex === 0) return 'root'
      if (selected !== null && selected.path !== undefined && dir === selected.path) return 'cwd'
      return 'dir'
    }

    /* --------------------------------------------------------------------- */
    /* page: editor                                                          */
    /* --------------------------------------------------------------------- */

    function EditorView(props) {
      const { editor, t, onChange, onSave, onSaveCommit, onBack, onArchive, onReload, onOverwrite, onMode, busy, busyKind, limits } = props
      const content = editor.content
      const dirty = editor.isNew === true ? content !== '' : content !== editor.original
      const stats = useMemo(() => ({
        chars: content.length,
        lines: content === '' ? 0 : content.split('\n').length,
        bytes: byteLengthOf(content),
      }), [content])
      const maxBytes = typeof limits?.maxBytes === 'number' && Number.isFinite(limits.maxBytes) && limits.maxBytes > 0 ? limits.maxBytes : 0
      const overBudget = maxBytes > 0 && stats.bytes > maxBytes
      const budgetLabel = maxBytes > 0 ? `${formatBytes(stats.bytes)} / ${formatBytes(maxBytes)}` : formatBytes(stats.bytes)
      const disabled = busy === true || editor.phase !== 'ready'

      return h('div', { className: 'ai-editor', 'data-dsi-editor': editor.entry.abs },
        h('div', { className: 'ai-editor-top' },
          h('button', { type: 'button', className: 'ai-btn ai-btn-ghost ai-back', onClick: onBack }, `← ${t('action.back')}`),
          h('div', { className: 'ai-editor-title' },
            h('div', { className: 'ai-editor-titleline' },
              h('span', { className: 'ai-editor-name' }, editor.entry.name),
              dirty ? h('span', { className: 'ai-dirty', title: t('editor.unsaved') }, ' ●') : null,
              h(Tag, { tone: 'muted' }, editor.entry.kind === 'global'
                ? (editor.entry.home === 'agents' ? t('group.agents') : t('group.dsh'))
                : t('section.project')),
            ),
            h('span', { className: 'ai-editor-path', title: editor.entry.abs }, editor.entry.abs),
          ),
          h('div', { className: 'ai-editor-actions' },
            editor.exists ? h('button', { type: 'button', className: 'ai-btn ai-btn-quiet', onClick: onArchive, disabled: disabled }, t('action.archive')) : null,
            h('button', { type: 'button', className: 'ai-btn', 'data-dsi-action': 'save', onClick: onSave, disabled: disabled || dirty === false }, busy === true && busyKind === 'save' ? t('action.saving') : t('action.save')),
            h('button', { type: 'button', className: 'ai-btn ai-btn-primary', 'data-dsi-action': 'save-commit', onClick: onSaveCommit, disabled: disabled || (dirty === false && editor.exists !== true) }, busy === true && busyKind === 'commit' ? t('action.savingCommit') : t('action.saveCommit')),
          ),
        ),
        h('div', { className: 'ai-editor-meta' },
          h('div', { className: 'ai-seg', role: 'group' },
            h('button', { type: 'button', className: `ai-seg-btn${editor.mode === 'preview' ? ' ai-seg-on' : ''}`, onClick: () => onMode('preview') }, t('action.preview')),
            h('button', { type: 'button', className: `ai-seg-btn${editor.mode === 'edit' ? ' ai-seg-on' : ''}`, onClick: () => onMode('edit') }, t('action.edit')),
          ),
          h('span', { className: overBudget ? 'ai-count ai-count-over' : 'ai-count' }, budgetLabel),
          h('span', { className: 'ai-sep', 'aria-hidden': 'true' }, '·'),
          h('span', { className: 'ai-count' }, t('editor.chars', { n: stats.chars })),
          h('span', { className: 'ai-count' }, t('editor.lines', { n: stats.lines })),
          overBudget ? h(Tag, { tone: 'warn' }, t('budget.over')) : null,
        ),
        editor.conflict === true ? h('div', { className: 'ai-banner ai-banner-error' },
          h('div', { className: 'ai-banner-text' },
            h('strong', { className: 'ai-banner-title' }, t('conflict.title')),
            h('span', { className: 'ai-banner-body' }, t('conflict.body')),
          ),
          h('div', { className: 'ai-banner-actions' },
            h('button', { type: 'button', className: 'ai-btn', onClick: onReload, disabled: disabled, title: t('editor.reloadHint') }, t('action.reload')),
            h('button', { type: 'button', className: 'ai-btn ai-btn-warn', onClick: onOverwrite, disabled: disabled }, t('action.overwrite')),
            ),
        ) : null,
        editor.phase === 'loading' ? h('div', { className: 'ai-state' }, t('state.loading')) : null,
        editor.phase === 'error' ? h('div', { className: 'ai-banner ai-banner-error' },
          h('div', { className: 'ai-banner-text' }, h('span', { className: 'ai-banner-body' }, t('error.read', { error: editor.error }))),
        ) : null,
        editor.phase === 'ready' ? (editor.mode === 'preview'
          ? h('article', { className: 'ai-preview', 'data-dsi-preview': 'true' },
            content.trim() === '' ? h('p', { className: 'ai-md-empty' }, t('editor.empty')) : renderMarkdown(content),
          )
          : h('textarea', {
            className: 'ai-textarea',
            value: content,
            spellCheck: false,
            onChange: (event) => onChange(event.target.value),
            'aria-label': editor.entry.name,
          })) : null,
      )
    }

    /* --------------------------------------------------------------------- */
    /* dialog                                                                */
    /* --------------------------------------------------------------------- */

    function Dialog(props) {
      const { dialog, t, onClose, busy } = props
      return h('div', { className: 'ai-overlay', role: 'presentation', onClick: (event) => { if (event.target === event.currentTarget) onClose() } },
        h('div', { className: 'ai-dialog', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'ai-dialog-title' },
          h('h2', { className: 'ai-dialog-title', id: 'ai-dialog-title' }, dialog.title),
          h('p', { className: 'ai-dialog-body' }, dialog.body),
          h('div', { className: 'ai-dialog-actions' },
            h('button', { type: 'button', className: `ai-btn${dialog.danger === true ? ' ai-btn-danger' : ' ai-btn-primary'}`, onClick: dialog.onConfirm, disabled: busy === true }, dialog.confirmLabel),
            h('button', { type: 'button', className: 'ai-btn', onClick: onClose }, t('action.cancel')),
          ),
        ),
      )
    }

    /* --------------------------------------------------------------------- */
    /* the page                                                              */
    /* --------------------------------------------------------------------- */

    function Page(props) {
      const t = typeof props?.paiTranslate === 'function' ? props.paiTranslate : (key, params) => interpolate(dictionaryText(key), params)
      const [inventory, setInventory] = useState(null)
      const [phase, setPhase] = useState('loading')
      const [loadError, setLoadError] = useState('')
      const [editor, setEditor] = useState(null)
      const [notice, setNotice] = useState(null)
      const [busy, setBusy] = useState(false)
      const [busyKind, setBusyKind] = useState(null)
      const [dialog, setDialog] = useState(null)
      const requestRef = useRef(0)
      const noticeTimer = useRef(null)

      const showNotice = useCallback((kind, text) => {
        setNotice({ kind, text })
        if (noticeTimer.current !== null) {
          clearTimeout(noticeTimer.current)
          noticeTimer.current = null
        }
        noticeTimer.current = setTimeout(() => {
          setNotice(null)
          noticeTimer.current = null
        }, 5200)
      }, [])

      useEffect(() => () => {
        if (noticeTimer.current !== null) clearTimeout(noticeTimer.current)
      }, [])

      const refresh = useCallback(async (workspace, options) => {
        const nonce = requestRef.current + 1
        requestRef.current = nonce
        if (options?.quiet !== true) setPhase((current) => (current === 'ready' ? 'ready' : 'loading'))
        try {
          const data = await loadInventory(workspace)
          if (nonce !== requestRef.current) return null
          setInventory(data)
          setPhase('ready')
          setLoadError('')
          return data
        } catch (error) {
          if (nonce !== requestRef.current) return null
          setPhase('error')
          setLoadError(messageOf(error))
          return null
        }
      }, [])

      useEffect(() => {
        void refresh('')
      }, [refresh])

      const selectedId = inventory?.selected?.id ?? ''

      const onSelect = useCallback((id) => {
        setEditor(null)
        void refresh(id)
      }, [refresh])

      const onRefresh = useCallback(() => {
        void refresh(selectedId).then((data) => {
          if (data !== null) showNotice('ok', t('notice.refreshed'))
        })
      }, [refresh, selectedId, showNotice, t])

      const openFile = useCallback(async (entry) => {
        // Existing files open as a reading view; writing is an explicit second step.
        setEditor({ entry, phase: 'loading', content: '', original: '', baseHash: null, exists: entry.exists === true, mode: 'preview', error: '', conflict: false, isNew: false })
        try {
          const data = await fileOperation('read', { path: entry.abs })
          if (data.tooLarge === true) {
            const message = t('error.tooLarge', { size: formatBytes(data.size), max: formatBytes(data.maxSourceBytes) })
            setEditor((current) => {
              if (current === null || current.entry.abs !== entry.abs) return current
              return { ...current, phase: 'error', error: message, exists: true, size: data.size }
            })
            return
          }
          setEditor((current) => {
            if (current === null || current.entry.abs !== entry.abs) return current
            return {
              ...current,
              phase: 'ready',
              content: data.exists === true ? data.content : '',
              original: data.exists === true ? data.content : '',
              baseHash: data.exists === true ? data.hash : null,
              exists: data.exists === true,
              size: data.size,
              error: '',
            }
          })
        } catch (error) {
          setEditor((current) => (current === null ? current : { ...current, phase: 'error', error: messageOf(error) }))
        }
      }, [t])

      const openCreate = useCallback((entry) => {
        const template = entry.kind === 'global' ? t('template.global') : t('template.project')
        setEditor({
          entry,
          phase: 'ready',
          content: template,
          original: '',
          baseHash: null,
          exists: false,
          mode: 'edit',
          error: '',
          conflict: false,
          isNew: true,
        })
      }, [t])

      const save = useCallback(async (overrideHash) => {
        const current = editor
        if (current === null || current.phase !== 'ready' || busy === true) return
        setBusy(true)
        setBusyKind('save')
        try {
          const data = await fileOperation('save', {
            path: current.entry.abs,
            content: current.content,
            baseHash: overrideHash === undefined ? current.baseHash : overrideHash,
          })
          setEditor((state) => (state === null ? state : {
            ...state,
            original: current.content,
            baseHash: data.hash,
            exists: true,
            isNew: false,
            conflict: false,
            tooLarge: false,
          }))
          showNotice('ok', data.created === true ? t('notice.created') : t('notice.saved'))
          void refresh(selectedId, { quiet: true })
        } catch (error) {
          if (error instanceof ClientApiError && error.code === 'CONFLICT') {
            setEditor((state) => (state === null ? state : { ...state, conflict: true }))
          } else {
            showNotice('error', t('error.save', { error: messageOf(error) }))
          }
        } finally {
          setBusy(false)
          setBusyKind(null)
        }
      }, [busy, editor, refresh, selectedId, showNotice, t])

      /** Turn a commit failure into the text shown in the notice. */
      const commitErrorText = useCallback((error) => {
        if (error instanceof ClientApiError) {
          if (error.code === 'NOT_A_GIT_REPO') return t('error.commitNotRepo')
          if (error.code === 'GIT_IGNORED') return t('error.commitIgnored')
          if (error.code === 'GIT_UNAVAILABLE') return t('error.commitNoGit')
        }
        return messageOf(error)
      }, [t])

      /**
       * Save the edited file when it has unsaved changes, then commit that path
       * to its Git repository. A failed commit never rolls back the save.
       */
      const saveCommit = useCallback(async () => {
        const current = editor
        if (current === null || current.phase !== 'ready' || busy === true) return
        const dirtyNow = current.isNew === true ? current.content !== '' : current.content !== current.original
        if (dirtyNow === false && current.exists !== true) return
        setBusy(true)
        setBusyKind('commit')
        let saved = null
        try {
          if (dirtyNow) {
            saved = await fileOperation('save', {
              path: current.entry.abs,
              content: current.content,
              baseHash: current.baseHash,
            })
            setEditor((state) => (state === null ? state : {
              ...state,
              original: current.content,
              baseHash: saved.hash,
              exists: true,
              isNew: false,
              conflict: false,
              tooLarge: false,
            }))
          }
        } catch (error) {
          setBusy(false)
          setBusyKind(null)
          if (error instanceof ClientApiError && error.code === 'CONFLICT') {
            setEditor((state) => (state === null ? state : { ...state, conflict: true }))
          } else {
            showNotice('error', t('error.save', { error: messageOf(error) }))
          }
          return
        }
        try {
          const result = await fileOperation('commit', { path: current.entry.abs })
          if (result.committed === true) {
            showNotice('ok', saved !== null ? t('notice.savedCommitted', { hash: result.hash }) : t('notice.committed', { hash: result.hash }))
          } else {
            showNotice('ok', saved !== null ? t('notice.savedNothingToCommit') : t('notice.nothingToCommit'))
          }
        } catch (error) {
          showNotice('error', saved !== null
            ? t('error.commitAfterSave', { error: commitErrorText(error) })
            : t('error.commit', { error: commitErrorText(error) }))
        } finally {
          setBusy(false)
          setBusyKind(null)
          if (saved !== null) void refresh(selectedId, { quiet: true })
        }
      }, [busy, commitErrorText, editor, refresh, selectedId, showNotice, t])

      const overwrite = useCallback(async () => {
        const current = editor
        if (current === null) return
        setBusy(true)
        try {
          const latest = await fileOperation('read', { path: current.entry.abs })
          const hash = latest.exists === true ? latest.hash : null
          setBusy(false)
          await save(hash)
        } catch (error) {
          setBusy(false)
          showNotice('error', t('error.read', { error: messageOf(error) }))
        }
      }, [editor, save, showNotice, t])

      const reload = useCallback(async () => {
        const current = editor
        if (current === null) return
        await openFile(current.entry)
      }, [editor, openFile])

      const closeEditor = useCallback(() => {
        setEditor(null)
        void refresh(selectedId, { quiet: true })
      }, [refresh, selectedId])

      const isDirty = useCallback((state) => {
        if (state === null) return false
        return state.isNew === true ? state.content.trim() !== '' : state.content !== state.original
      }, [])

      const back = useCallback(() => {
        if (isDirty(editor) === false) {
          closeEditor()
          return
        }
        setDialog({
          title: t('discard.title'),
          body: t('discard.body'),
          confirmLabel: t('action.discard'),
          danger: true,
          onConfirm: () => {
            setDialog(null)
            closeEditor()
          },
        })
      }, [closeEditor, editor, isDirty, t])

      const archive = useCallback(() => {
        const current = editor
        if (current === null) return
        const name = current.entry.name
        setDialog({
          title: t('archive.title'),
          body: t('archive.body', { name }),
          confirmLabel: t('action.archive'),
          danger: true,
          onConfirm: async () => {
            setDialog(null)
            setBusy(true)
            try {
              const data = await fileOperation('archive', { path: current.entry.abs })
              setBusy(false)
              showNotice('ok', t('notice.archived', { name: basenameOf(data.archivedTo) }))
              setEditor(null)
              void refresh(selectedId, { quiet: true })
            } catch (error) {
              setBusy(false)
              showNotice('error', t('error.archive', { error: messageOf(error) }))
            }
          },
        })
      }, [editor, refresh, selectedId, showNotice, t])

      const onMode = useCallback((mode) => {
        setEditor((state) => (state === null ? state : { ...state, mode }))
      }, [])

      useEffect(() => {
        if (editor === null || typeof window === 'undefined') return undefined
        const onKeyDown = (event) => {
          const meta = event.metaKey || event.ctrlKey
          if (meta && (event.key === 's' || event.key === 'S')) {
            event.preventDefault()
            void save()
          }
        }
        window.addEventListener('keydown', onKeyDown)
        return () => window.removeEventListener('keydown', onKeyDown)
      }, [editor, save])

      if (editor !== null) {
        return h('div', { className: 'ai-page', 'data-dsi-page': 'editor' },
          h('div', { className: 'ai-shell' }, h(EditorView, {
            editor,
            t,
            limits: inventory?.limits,
            busy,
            busyKind,
            onChange: (value) => setEditor((state) => (state === null ? state : { ...state, content: value })),
            onSave: () => void save(),
            onSaveCommit: () => void saveCommit(),
            onBack: back,
            onArchive: archive,
            onReload: () => void reload(),
            onOverwrite: () => void overwrite(),
            onMode,
          })),
          notice === null ? null : h('div', { className: `ai-notice ai-notice-${notice.kind}`, role: 'status' }, notice.text),
          dialog === null ? null : h(Dialog, { dialog, t, onClose: () => setDialog(null), busy }),
        )
      }

      const limits = inventory?.limits
      const maxBytes = typeof limits?.maxBytes === 'number' ? limits.maxBytes : 65536
      const globals = Array.isArray(inventory?.globals) ? inventory.globals : []
      const projectEntries = Array.isArray(inventory?.project) ? inventory.project : []
      const selected = inventory?.selected ?? null
      const globalGroups = groupEntries(globals)
      const projectGroups = selected === null ? [] : groupEntries(projectEntries)
      const chainMeta = selected === null ? new Map() : new Map((selected.chain ?? []).map((node) => [node.dir, node]))

      return h('div', { className: 'ai-page', 'data-dsi-page': 'list' },
        h('div', { className: 'ai-shell' },
          h(PageHeader, { t, onRefresh, busy: phase === 'loading' }),
          loadError !== '' ? h('div', { className: 'ai-banner ai-banner-error' },
            h('div', { className: 'ai-banner-text' },
              h('strong', { className: 'ai-banner-title' }, t('state.error')),
              h('span', { className: 'ai-banner-body' }, t('error.load', { error: loadError })),
            ),
            h('div', { className: 'ai-banner-actions' },
              h('button', { type: 'button', className: 'ai-btn', onClick: onRefresh }, t('action.retry')),
            ),
          ) : null,
          inventory === null
            ? (phase === 'error' ? null : h('div', { className: 'ai-state' }, t('state.loading')))
            : h(React.Fragment, null,
              h('section', { className: 'ai-section', 'data-dsi-section': 'global' },
                h(SectionHead, {
                  title: t('section.global'),
                  used: inventory?.totals?.global ?? 0,
                  max: maxBytes,
                  t,
                }),
                globalGroups.map((group) => {
                  const first = group.entries[0]
                  const isAgentsHome = first?.home === 'agents'
                  return h(ChainGroup, {
                    key: group.key,
                    title: isAgentsHome ? t('group.agents') : t('group.dsh'),
                    path: isAgentsHome ? (inventory?.homes?.agents?.path ?? group.dir) : (inventory?.homes?.dsh?.path ?? group.dir),
                    depth: 0,
                    entries: group.entries,
                    t,
                    limits,
                    onOpen: openFile,
                    onCreate: openCreate,
                  })
                }),
              ),
              h('section', { className: 'ai-section', 'data-dsi-section': 'project' },
                h(SectionHead, {
                  title: t('section.project'),
                  used: inventory?.totals?.project ?? 0,
                  max: maxBytes,
                  t,
                  control: h(WorkspacePicker, { inventory, t, onSelect }),
                }),
                selected === null
                  ? h(EmptyState, { title: t('empty.workspace'), body: t('empty.workspaceBody') })
                  : selected.exists === false
                    ? h(EmptyState, { title: t('state.missingDir'), body: selected.path })
                    : projectGroups.length === 0
                      ? h(EmptyState, {
                        title: t('empty.project'),
                        body: t('empty.projectBody'),
                        action: h('button', {
                          type: 'button',
                          className: 'ai-btn ai-btn-primary',
                          onClick: () => openCreate({
                            kind: 'project',
                            name: 'AGENTS.md',
                            dir: selected.path,
                            abs: joinPath(selected.path, 'AGENTS.md'),
                            rel: '.',
                            exists: false,
                          }),
                        }, t('action.create')),
                      })
                      : projectGroups.map((group, index) => {
                        const node = chainMeta.get(group.dir)
                        const role = node === undefined ? 'dir' : node.role
                        const title = role === 'root' ? t('role.root') : role === 'cwd' ? t('role.cwd') : (node === undefined ? group.dir : node.rel)
                        return h(ChainGroup, {
                          key: group.key,
                          title,
                          path: group.dir,
                          depth: index,
                          entries: group.entries,
                          t,
                          limits,
                          onOpen: openFile,
                          onCreate: openCreate,
                        })
                      }),
              ),
            ),
        ),
        notice === null ? null : h('div', { className: `ai-notice ai-notice-${notice.kind}`, role: 'status' }, notice.text),
        dialog === null ? null : h(Dialog, { dialog, t, onClose: () => setDialog(null), busy }),
      )
    }

    /* --------------------------------------------------------------------- */
    /* stylesheet                                                            */
    /* --------------------------------------------------------------------- */

    const CSS = `
.ai-page{
  --ai-ink:var(--dsw-alias-label-primary,#1f2328);
  --ai-ink-2:var(--dsw-alias-label-secondary,#57606a);
  --ai-ink-3:var(--dsw-alias-label-tertiary,#8c959f);
  --ai-line:var(--dsw-alias-border-l1,#e1e5ea);
  --ai-line-2:var(--dsw-alias-border-l2,#d0d7de);
  --ai-surface:var(--dsw-alias-bg-layer-1,#fff);
  --ai-sunken:var(--dsw-alias-bg-layer-2,#f2f4f7);
  --ai-accent:var(--dsw-alias-state-business-primary,var(--dsw-alias-link,#3f6ad8));
  --ai-warn:var(--dsw-alias-state-warn-primary,#b45309);
  --ai-ok:var(--dsw-alias-state-success-primary,#2f9e6e);
  --ai-danger:var(--dsw-alias-state-error-primary,#d64545);
  --ai-hover:var(--dsw-alias-interactive-bg-hover,#0000000a);
  --ai-on-accent:var(--dsw-alias-label-primary-foreground,#fff);
  --ai-mono:var(--dsh-font-family-code,ui-monospace,SFMono-Regular,Consolas,'Liberation Mono',monospace);
  height:100%;overflow-y:auto;box-sizing:border-box;
  padding:26px clamp(18px,3.2vw,40px) 56px;
  color:var(--ai-ink);font-size:14px;line-height:1.6;
  -webkit-font-smoothing:antialiased;
}
html[data-platform='darwin'] .ai-page{padding-top:calc(26px + var(--dsh-frame-top-clearance,0px))}
.ai-page *,.ai-page *::before,.ai-page *::after{box-sizing:border-box}
.ai-shell{max-width:880px;margin:0 auto;display:flex;flex-direction:column;gap:30px}
.ai-head{display:flex;align-items:flex-start;justify-content:space-between;gap:18px;flex-wrap:wrap}
.ai-heading{min-width:0;display:flex;flex-direction:column;gap:3px}
.ai-title{margin:0;font-size:20px;line-height:1.3;font-weight:600;letter-spacing:-.015em}
.ai-tools{display:flex;align-items:center;gap:8px;flex-wrap:wrap;padding-top:3px}
.ai-select{
  height:30px;max-width:240px;padding:0 8px;border:1px solid var(--ai-line-2);border-radius:7px;
  background:var(--ai-surface);color:var(--ai-ink);font:inherit;font-size:12.5px;cursor:pointer;
}
.ai-select:focus-visible{outline:2px solid color-mix(in srgb,var(--ai-accent) 60%,transparent);outline-offset:1px}

/* buttons */
.ai-btn{
  appearance:none;height:32px;padding:0 12px;border-radius:8px;border:1px solid var(--ai-line-2);
  background:var(--ai-surface);color:var(--ai-ink);font:inherit;font-size:13px;font-weight:500;
  display:inline-flex;align-items:center;justify-content:center;gap:6px;cursor:pointer;white-space:nowrap;
  transition:background-color .13s,border-color .13s,color .13s,opacity .13s;
}
.ai-btn:hover:not(:disabled){background:var(--ai-hover)}
.ai-btn:disabled{opacity:.42;cursor:default}
.ai-btn:focus-visible{outline:2px solid color-mix(in srgb,var(--ai-accent) 60%,transparent);outline-offset:1px}
.ai-btn-primary{background:var(--ai-accent);border-color:transparent;color:var(--ai-on-accent)}
.ai-btn-primary:hover:not(:disabled){background:color-mix(in srgb,var(--ai-accent) 86%,var(--ai-ink));border-color:transparent}
.ai-btn-quiet{border-color:transparent;background:transparent;color:var(--ai-ink-2)}
.ai-btn-quiet:hover:not(:disabled){background:var(--ai-hover);color:var(--ai-ink)}
.ai-btn-ghost{border-color:transparent;background:transparent;color:var(--ai-ink-2);padding-left:4px}
.ai-btn-ghost:hover:not(:disabled){background:transparent;color:var(--ai-ink)}
.ai-btn-danger{background:var(--ai-danger);border-color:transparent;color:var(--ai-on-accent)}
.ai-btn-warn{color:var(--ai-warn);border-color:color-mix(in srgb,var(--ai-warn) 42%,var(--ai-line-2))}
.ai-btn-warn:hover:not(:disabled){background:color-mix(in srgb,var(--ai-warn) 10%,transparent);border-color:color-mix(in srgb,var(--ai-warn) 60%,var(--ai-line-2))}
.ai-mini{
  appearance:none;border:0;background:transparent;color:var(--ai-accent);font:inherit;font-size:12px;
  font-weight:550;padding:3px 6px;border-radius:6px;cursor:pointer;white-space:nowrap;
}
.ai-mini:hover{background:color-mix(in srgb,var(--ai-accent) 10%,transparent)}
.ai-mini:focus-visible{outline:2px solid color-mix(in srgb,var(--ai-accent) 60%,transparent);outline-offset:1px}

/* section + budget */
.ai-section{display:flex;flex-direction:column;gap:4px}
.ai-section-head{display:flex;align-items:flex-end;justify-content:space-between;gap:16px;padding-bottom:9px;border-bottom:1px solid var(--ai-line-2)}
.ai-section-titles{display:flex;align-items:center;gap:9px;flex-wrap:wrap;min-width:0}
.ai-section-title{font-size:14px;font-weight:650;letter-spacing:-.005em}
.ai-budget{display:inline-flex;flex-direction:column;align-items:stretch;gap:5px;flex:none;width:124px}
.ai-budget-num{font-family:var(--ai-mono);font-size:11.5px;color:var(--ai-ink-2);letter-spacing:.01em;white-space:nowrap;text-align:right}
.ai-bar{width:100%;height:4px;border-radius:999px;background:color-mix(in srgb,var(--ai-ink) 10%,transparent);overflow:hidden}
.ai-bar-fill{display:block;height:100%;border-radius:999px;background:var(--ai-accent);transition:width .2s ease}
.ai-bar-over .ai-bar-fill{background:var(--ai-warn)}
.ai-budget-over .ai-budget-num{color:var(--ai-warn)}

/* chain groups */
.ai-group{display:grid;grid-template-columns:2px minmax(0,1fr);gap:14px;padding-top:8px}
.ai-group-bar{border-radius:1px;background:var(--ai-line-2)}
.ai-group-bar.ai-group-d1{background:color-mix(in srgb,var(--ai-accent) 30%,var(--ai-line-2))}
.ai-group-bar.ai-group-d2{background:color-mix(in srgb,var(--ai-accent) 52%,var(--ai-line-2))}
.ai-group-bar.ai-group-d3{background:color-mix(in srgb,var(--ai-accent) 74%,var(--ai-line-2))}
.ai-group-body{min-width:0;display:flex;flex-direction:column;gap:1px;padding-bottom:6px}
.ai-group-head{display:flex;align-items:baseline;gap:9px;min-width:0;padding:2px 0 3px}
.ai-group-title{font-size:12.5px;font-weight:650;color:var(--ai-ink-2);white-space:nowrap;letter-spacing:.005em}
.ai-group-path{font-family:var(--ai-mono);font-size:11.5px;color:var(--ai-ink-3);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;min-width:0}
.ai-files{display:flex;flex-direction:column;gap:0;min-width:0}

/* file rows */
.ai-file{
  appearance:none;display:flex;align-items:center;gap:10px;width:100%;min-height:40px;
  padding:7px 10px;border:0;border-radius:8px;background:transparent;color:inherit;
  font:inherit;text-align:left;cursor:pointer;transition:background-color .12s;
}
.ai-file:hover{background:var(--ai-hover)}
.ai-file:focus-visible{outline:2px solid color-mix(in srgb,var(--ai-accent) 55%,transparent);outline-offset:-1px}
.ai-file-name{font-family:var(--ai-mono);font-size:13.5px;font-weight:500;color:var(--ai-ink);letter-spacing:-.01em;white-space:nowrap}
.ai-file-side{margin-left:auto;display:inline-flex;align-items:center;gap:10px;flex:none}
.ai-file-missing{display:flex;align-items:center;gap:10px;width:100%;min-height:40px;padding:7px 10px;border-radius:8px;color:var(--ai-ink-3);border:1px dashed var(--ai-line);cursor:default}
.ai-file-missing .ai-file-name{color:var(--ai-ink-3);font-weight:450}
.ai-tag{
  display:inline-flex;align-items:center;height:19px;padding:0 7px;border-radius:999px;
  font-size:11px;font-weight:550;letter-spacing:.01em;white-space:nowrap;
}
.ai-tag-muted{color:var(--ai-ink-3);background:color-mix(in srgb,var(--ai-ink) 6%,transparent)}
.ai-tag-warn{color:var(--ai-warn);background:color-mix(in srgb,var(--ai-warn) 12%,transparent)}

/* empty + states */
.ai-empty{display:flex;flex-direction:column;align-items:flex-start;gap:6px;padding:26px 2px 18px}
.ai-empty-title{font-size:13.5px;font-weight:600;color:var(--ai-ink-2)}
.ai-empty-body{font-size:12.5px;color:var(--ai-ink-3);max-width:52ch;line-height:1.65}
.ai-empty .ai-btn{margin-top:6px}
.ai-state{padding:40px 2px;font-size:13px;color:var(--ai-ink-3)}

/* banners */
.ai-banner{border:1px solid color-mix(in srgb,var(--ai-danger) 30%,transparent);background:color-mix(in srgb,var(--ai-danger) 7%,transparent);border-radius:10px;padding:11px 13px;display:flex;align-items:flex-start;gap:14px;flex-wrap:wrap}
.ai-banner-text{display:flex;flex-direction:column;gap:2px;min-width:0;flex:1 1 260px}
.ai-banner-title{font-size:13px;font-weight:600;color:var(--ai-ink)}
.ai-banner-body{font-size:12.5px;color:var(--ai-ink-2);line-height:1.6}
.ai-banner-actions{display:flex;align-items:center;gap:8px;flex:none}

/* editor */
.ai-editor{display:flex;flex-direction:column;gap:14px}
.ai-editor-top{display:flex;align-items:center;gap:12px;flex-wrap:wrap}
.ai-back{font-size:12.5px;height:28px;padding:0 6px}
.ai-editor-title{display:flex;flex-direction:column;gap:1px;min-width:0;flex:1}
.ai-editor-titleline{display:flex;align-items:center;gap:8px;min-width:0}
.ai-editor-name{font-family:var(--ai-mono);font-size:16px;font-weight:600;letter-spacing:-.01em}
.ai-dirty{color:var(--ai-warn);font-size:13px}
.ai-editor-path{font-family:var(--ai-mono);font-size:11.5px;color:var(--ai-ink-3);overflow-wrap:anywhere}
.ai-editor-actions{display:flex;align-items:center;gap:8px;flex:none}
.ai-editor-meta{display:flex;align-items:center;gap:10px;flex-wrap:wrap;font-size:11.5px;color:var(--ai-ink-3)}
.ai-count{font-family:var(--ai-mono);font-size:11.5px;color:var(--ai-ink-2);letter-spacing:.01em}
.ai-count-over{color:var(--ai-warn)}
.ai-sep{color:var(--ai-line-2)}
.ai-seg{display:inline-flex;align-items:center;padding:2px;border-radius:7px;background:color-mix(in srgb,var(--ai-ink) 6%,transparent);gap:2px}
.ai-seg-btn{appearance:none;border:0;background:transparent;color:var(--ai-ink-2);font:inherit;font-size:12px;font-weight:500;padding:3px 10px;border-radius:5px;cursor:pointer}
.ai-seg-btn:hover{color:var(--ai-ink)}
.ai-seg-btn:focus-visible{outline:2px solid color-mix(in srgb,var(--ai-accent) 55%,transparent);outline-offset:0}
.ai-seg-on{background:var(--ai-surface);color:var(--ai-ink);font-weight:600;box-shadow:var(--dsw-shadow-lv1,0 1px 2px #00000012)}
.ai-textarea{
  width:100%;min-height:min(58vh,640px);resize:vertical;
  font-family:var(--ai-mono);font-size:13px;line-height:1.75;tab-size:2;
  padding:16px 18px;border:1px solid var(--ai-line-2);border-radius:10px;
  background:var(--ai-surface);color:var(--ai-ink);outline:none;
  transition:border-color .14s,box-shadow .14s;
}
.ai-textarea:focus{border-color:color-mix(in srgb,var(--ai-accent) 55%,var(--ai-line-2));box-shadow:0 0 0 3px color-mix(in srgb,var(--ai-accent) 12%,transparent)}
.ai-preview{
  min-height:min(58vh,640px);padding:20px 24px;border:1px solid var(--ai-line);border-radius:10px;
  background:var(--ai-surface);overflow-wrap:anywhere;
}

/* markdown-lite */
.ai-md-h{margin:20px 0 8px;font-weight:650;letter-spacing:-.01em;line-height:1.4}
.ai-md-h:first-child{margin-top:0}
.ai-md-h1{font-size:18px}
.ai-md-h2{font-size:16px}
.ai-md-h3{font-size:14.5px}
.ai-md-h4{font-size:13.5px;color:var(--ai-ink-2)}
.ai-md-p{margin:0 0 11px;font-size:13.5px;line-height:1.7}
.ai-md-list{margin:0 0 12px;padding-left:20px;font-size:13.5px;line-height:1.7}
.ai-md-list li{margin:2px 0}
.ai-md-list-ol{list-style:decimal}
.ai-md-code{font-family:var(--ai-mono);font-size:12.5px;padding:1px 5px;border-radius:4px;background:var(--ai-sunken);color:var(--ai-ink)}
.ai-md-pre{font-family:var(--ai-mono);font-size:12.5px;line-height:1.65;margin:0 0 12px;padding:12px 14px;border-radius:8px;background:var(--ai-sunken);overflow-x:auto}
.ai-md-pre code{font-family:inherit;white-space:pre}
.ai-md-quote{margin:0 0 12px;padding:2px 0 2px 12px;border-left:2px solid var(--ai-line-2);color:var(--ai-ink-2);font-size:13px}
.ai-md-table-wrap{margin:0 0 14px;overflow-x:auto;border:1px solid var(--ai-line);border-radius:8px}
.ai-md-table{width:100%;border-collapse:collapse;font-size:12.5px;line-height:1.55}
.ai-md-table th,.ai-md-table td{text-align:left;padding:7px 10px;border-bottom:1px solid var(--ai-line);vertical-align:top}
.ai-md-table tbody tr:last-child td{border-bottom:0}
.ai-md-table th{font-weight:600;color:var(--ai-ink-2);background:var(--ai-sunken);white-space:nowrap}
.ai-md-table td{color:var(--ai-ink);overflow-wrap:anywhere}
.ai-md-hr{border:0;border-top:1px solid var(--ai-line);margin:18px 0}
.ai-md-link{color:var(--dsw-alias-link,var(--ai-accent));text-decoration:none}
.ai-md-link:hover{text-decoration:underline}
.ai-md-empty{margin:0;font-size:13px;color:var(--ai-ink-3)}

/* notice */
.ai-notice{
  position:fixed;right:24px;bottom:24px;z-index:60;max-width:min(360px,calc(100vw - 48px));
  padding:10px 14px;border-radius:9px;font-size:12.5px;line-height:1.55;
  background:var(--ai-surface);color:var(--ai-ink);
  border:1px solid var(--ai-line-2);box-shadow:var(--dsw-shadow-lv2,0 8px 24px #00000024);
  animation:ai-rise .18s ease;
}
.ai-notice-ok{border-left:3px solid var(--ai-ok)}
.ai-notice-error{border-left:3px solid var(--ai-danger)}
@keyframes ai-rise{from{opacity:0;transform:translateY(6px)}to{opacity:1;transform:none}}

/* dialog */
.ai-overlay{
  position:fixed;inset:0;z-index:70;display:flex;align-items:center;justify-content:center;padding:20px;
  background:rgb(0 0 0 / 34%);animation:ai-fade .14s ease;
}
.ai-dialog{
  width:min(440px,100%);background:var(--dsw-alias-bg-overlay,var(--ai-surface));color:var(--ai-ink);
  border:1px solid var(--ai-line-2);border-radius:12px;padding:20px 20px 16px;
  display:flex;flex-direction:column;gap:10px;box-shadow:var(--dsw-shadow-lv3,0 18px 48px #00000033);
  animation:ai-rise .16s ease;
}
.ai-dialog-title{margin:0;font-size:15px;font-weight:650;letter-spacing:-.01em}
.ai-dialog-body{margin:0;font-size:13px;line-height:1.65;color:var(--ai-ink-2)}
.ai-dialog-actions{display:flex;justify-content:flex-end;gap:8px;margin-top:6px}
@keyframes ai-fade{from{opacity:0}to{opacity:1}}

@media (max-width:760px){
  .ai-page{padding-left:16px;padding-right:16px}
  .ai-shell{gap:24px}
  .ai-head{gap:10px}
  .ai-tools{width:100%}
  .ai-select{max-width:min(200px,52vw)}
  .ai-bar{width:88px}
  .ai-editor-actions{width:100%;justify-content:flex-end}
  .ai-preview{padding:16px 14px}
}
@media (prefers-reduced-motion:reduce){
  .ai-textarea,.ai-btn,.ai-file,.ai-bar-fill{transition:none}
  .ai-notice,.ai-dialog,.ai-overlay{animation:none}
}
@media (pointer:coarse){
  .ai-select,.ai-textarea{font-size:16px}
}
`

    /* --------------------------------------------------------------------- */
    /* plugin entry                                                          */
    /* --------------------------------------------------------------------- */

    /**
     * Register the sidebar seat, the panel page, the dictionaries and the styles.
     * @param ctx - browser plugin context.
     */
    function apply(ctx) {
      const t = createTranslator(ctx)

      ctx.effect(() => {
        try {
          return ctx.locale.register(NS, {
            zh: ZH,
            en: EN,
            ja: EN,
            es: EN,
            fr: EN,
            de: EN,
            pt: EN,
            ru: EN,
          })
        } catch {
          return () => {}
        }
      }, 'agents-instructions: dictionaries')

      ctx.effect(() => {
        if (typeof document === 'undefined') return () => {}
        const tag = document.createElement('style')
        tag.dataset.plugin = ID
        tag.textContent = CSS
        document.head.appendChild(tag)
        return () => {
          tag.remove()
        }
      }, 'agents-instructions: styles')

      const injectedFace = { paiTranslate: t }

      ctx.effect(() => {
        const disposers = []
        disposers.push(ctx.slots.inject('sidebar.panellist', () => ctx.slots.register({
          name: 'sidebar.panellist',
          id: PANEL_ID,
          order: 14,
          label: () => t('panel.agents'),
          locale: NS,
        }, PanelIcon)))
        disposers.push(ctx.slots.inject('main', () => ctx.slots.register({
          name: 'main',
          key: PANEL_ID,
          locale: NS,
          inject: () => injectedFace,
          children: {},
        }, Page)))
        return () => {
          for (const dispose of disposers.splice(0)) {
            try {
              dispose()
            } catch {
              // The owning shell seat may already be gone.
            }
          }
        }
      }, 'agents-instructions: panel seats')

      if (typeof window !== 'undefined') {
        window.__agentsInstructions = {
          id: ID,
          panelId: PANEL_ID,
          load: () => loadInventory(''),
          translate: t,
        }
      }
    }

    return {
      inject: ['slots', 'locale', 'layout'],
      apply,
      // Read-only handles for the package's own render smoke tests.
      __test: {
        Page,
        PanelIcon,
        EditorView,
        Dialog,
        ChainGroup,
        formatBytes,
        renderMarkdown,
        renderInline,
        groupEntries,
        CSS,
        ZH,
        EN,
        PANEL_ID,
        ROUTE_INVENTORY,
        ROUTE_FILE,
      },
    }
  },
})
