# 「保存并提交」功能交接文档

参考实现：`@JSH-BITSAE/dsh-agents-instructions`（AGENTS 指令文件插件，版本 `0.2.0`）。仓库：GitHub `JSH-BITSAE/dsh-agents-instructions`，本地目录 `agents-instructions-plugin`。

适用对象：要在另一个带文件编辑器的 DSH 插件中实现同一能力（保存内容到磁盘，并提交到文件所在 Git 仓库）的维护者。

---

## 1. 功能定义

编辑器的动作区并列两个按钮：「保存」与「保存并提交」。

| 维度 | 约定 |
|---|---|
| 「保存」 | 保持原行为：版本校验、原子写、不触碰 Git |
| 「保存并提交」 | 有未保存修改时先执行一次完整保存，保存成功后对**同一个文件**执行 Git 提交；无未保存修改时直接尝试提交该文件已有的未提交改动 |
| 提交范围 | 仅该文件；同仓库其它已暂存、未暂存的改动保持原样 |
| 提交信息 | 自动生成，无输入框 |
| 网络与仓库 | 不 `git push`、不 `git init`、不改 Git 配置、不绕过 hooks |
| 失败语义 | 保存失败（冲突、超限等）则不进入提交；保存成功而提交失败时文件保持已保存状态，不回滚 |

按钮主次：「保存并提交」为主按钮（强调色），「保存」为普通描边按钮。动作区顺序：`备份并停用`（仅已存在的文件）→ `保存` → `保存并提交`。

### 1.1 行为矩阵

| 场景 | 发起的请求 | 结果 | 提示 |
|---|---|---|---|
| 有未保存修改；仓库可提交 | `save` → `commit` | 已保存并生成提交 | `已保存并提交 <短哈希>` |
| 有未保存修改；保存后相对 HEAD 无差异 | `save` → `commit` | 已保存，不产生空提交 | `已保存 · 没有需要提交的更改` |
| 无未保存修改；文件相对 HEAD 有改动或未跟踪 | `commit` | 生成提交 | `已提交 <短哈希>` |
| 无未保存修改；相对 HEAD 无差异 | `commit` | 不产生提交，HEAD 不变 | `没有需要提交的更改` |
| 有未保存修改；保存时版本冲突 | `save`（返回 409） | 不写盘，不进入提交；显示原有冲突横幅 | 冲突横幅（重新载入 / 仍然覆盖） |
| 保存成功；文件不在 Git 仓库 | `save` → `commit`（409 `NOT_A_GIT_REPO`） | 文件保持已保存，可重试 | `已保存，但提交失败：该文件不在 Git 仓库中` |
| 保存成功；文件被忽略（未跟踪） | `save` → `commit`（409 `GIT_IGNORED`） | 文件保持已保存 | `已保存，但提交失败：该文件被 .gitignore 忽略` |
| 提交失败（其它原因） | `save` → `commit`（500/503） | 文件保持已保存 | `已保存，但提交失败：<git 摘要>` |

---

## 2. 服务端契约（Host）

### 2.1 路由

沿用插件已有的文件操作路由，在 `op` 上增加一个取值，不新开路径。

```http
POST /api/agents-instructions/file
Content-Type: application/json

{ "op": "commit", "path": "<绝对路径，必须已通过白名单校验>" }
```

成功响应（HTTP 200）：

```json
{
  "ok": true,
  "path": "D:\\work\\project\\data\\AGENTS.md",
  "committed": true,
  "reason": "committed",
  "hash": "4441929",
  "message": "docs: 更新 data/AGENTS.md",
  "repoRoot": "D:\\work\\project",
  "relativePath": "data/AGENTS.md"
}
```

无改动响应（HTTP 200）：

```json
{ "ok": true, "path": "…", "committed": false, "reason": "clean", "repoRoot": "…", "relativePath": "…" }
```

失败响应（沿用插件的统一错误体）：`{ "ok": false, "code": "…", "error": "…" }`。

| HTTP | code | 触发条件 | 界面内层错误文本 |
|---|---|---|---|
| 400 | `UNKNOWN_OP` / `BAD_JSON` / `MISSING_PATH` / `BAD_PATH` | 请求本身不合法 | 服务端 `error` 文本 |
| 403 | `NAME_NOT_ALLOWED` / `DIR_NOT_ALLOWED` | 路径不在指令文件白名单内 | 服务端 `error` 文本 |
| 404 | `NOT_FOUND` | 目标文件已不存在 | 服务端 `error` 文本（`file does not exist`） |
| 409 | `NOT_A_GIT_REPO` | 文件所在目录向上找不到 Git 仓库 | `该文件不在 Git 仓库中` |
| 409 | `GIT_IGNORED` | 文件未跟踪且命中忽略规则 | `该文件被 .gitignore 忽略` |
| 409 | `GIT_UNMERGED` | 该路径存在未解决的合并冲突 | 服务端文本 `the file has unresolved merge conflicts` |
| 503 | `GIT_UNAVAILABLE` | git 可执行文件无法启动 | `未找到可用的 git` |
| 500 | `GIT_FAILED` | 其它 git 命令失败（钩子、锁、签名等） | git 摘要（首条非 `hint:` 行，去 `fatal:` 前缀，截断 300 字符） |

客户端呈现规则：内层错误文本前加 `提交失败：`；若同一操作中刚完成保存，前缀改为 `已保存，但提交失败：`。`commitErrorText` 只映射 `NOT_A_GIT_REPO`、`GIT_IGNORED`、`GIT_UNAVAILABLE` 三个码，其余透传服务端文本。

### 2.2 实现要点

1. **路径来源**：`path` 先经插件原有的白名单校验（`requireInstructionPath`）再进入提交逻辑。移植到别的插件时，应沿用该插件自己的定位方式（通常由条目 id / 名称在服务端解析出绝对路径），不直接信任浏览器传入的任意路径。
2. **不通过 shell**：`node:child_process.execFile(binary, args, options)`，参数以数组传递；路径参数前加 `--`，避免被当作选项。
3. **git 可执行文件**：按顺序取 `rawConfig.gitPath` → 环境变量 `DSH_GIT_PATH` → Windows 标准安装位置（`C:\Program Files\Git\cmd\git.exe`、`C:\Program Files (x86)\Git\cmd\git.exe`、`%LOCALAPPDATA%\Programs\Git\cmd\git.exe`，存在时）→ `PATH` 中的 `git`。Git 安装在别处时由插件配置 `gitPath` 或环境变量指定。超时 60 秒（给 pre-commit 钩子留余量），`windowsHide: true`，`encoding: 'utf8'`，`maxBuffer: 4 MiB`。
4. **环境清理**：设置 `GIT_TERMINAL_PROMPT=0`、`GIT_OPTIONAL_LOCKS=0`；删除继承的 `GIT_DIR`、`GIT_WORK_TREE`、`GIT_INDEX_FILE`、`GIT_COMMON_DIR`、`GIT_OBJECT_DIRECTORY`、`GIT_ALTERNATE_OBJECT_DIRECTORIES`、`GIT_NAMESPACE`、`GIT_PREFIX`，避免受宿主进程环境影响。
5. **仓库定位**：`git -C <文件所在目录> rev-parse --show-toplevel` 得到仓库根；把 git 输出的正斜杠路径 `resolve()` 成本机形式，再用 `relative(repoRoot, file)` 计算仓库内相对路径并统一成正斜杠传给后续命令。校验 `resolve(repoRoot, rel)` 与目标文件相等（大小写不敏感比较），不相等则按 `NOT_A_GIT_REPO` 处理。
6. **已跟踪判定**：`git -C repoRoot ls-files --error-unmatch -- <rel>`，退出码 0 表示已在索引中。
7. **忽略规则**：仅对**未跟踪**文件执行 `git check-ignore --quiet -- <rel>`，退出码 0 → `GIT_IGNORED`，退出码 1 → 放行，其它 → `GIT_FAILED`。已跟踪文件跳过忽略检查，暂存时使用 `git add -f -- <rel>`（原因见 2.4）。
8. **改动检测**：`git -C repoRoot -c core.quotepath=false status --porcelain=v1 --untracked-files=all -- <rel>`；输出为空 → 返回 `committed: false, reason: 'clean'`；状态首两字符属于 `DD AU UD UA DU AA UU` → `GIT_UNMERGED`。
9. **暂存**：`git -C repoRoot add -- <rel>`（未跟踪）或 `git -C repoRoot add -f -- <rel>`（已跟踪）。`add` 失败且输出含 `ignored by one of your .gitignore files` → `GIT_IGNORED`，否则 `GIT_FAILED`（取 git 首条非 `hint:` 行，去掉 `fatal:` 前缀，截断 300 字符）。
10. **提交**：`git -C repoRoot commit -m <message> -- <rel>`。这是路径限定的 partial commit：仅提交该路径的工作树内容，索引中其它已暂存内容不会被带入，也不会被清掉。失败输出含 `nothing to commit` / `no changes added to commit` → 视为 `clean`；含忽略文案 → `GIT_IGNORED`；无法启动 → `GIT_UNAVAILABLE`；其它 → `GIT_FAILED`。
11. **提交信息**：`` `docs: ${tracked ? '更新' : '新增'} ${rel}` ``，例如 `docs: 更新 data/AGENTS.md`、`docs: 新增 CLAUDE.md`。`rel` 用仓库根相对路径（正斜杠）。
12. **短哈希**：提交成功后 `git -C repoRoot rev-parse --short HEAD`。
13. **导出以便单测**：`commitInstructionFile`、`resolveGitBinary`、`gitDetail` 放入模块的 `__test` 导出；`handleFile(ctx, request, rawConfig)` 透传 loader 行配置（`rawConfig` 来自 `apply(ctx, rawConfig)`）。

### 2.3 参考代码（index.js，可直接移植）

以下为参考实现中 git 相关的完整片段（`index.js` 第 548–719 行附近）。错误类型 `ApiError(status, code, message)` 与响应工具 `json/fail` 沿用各插件自身的约定。

```js
/** Upper bound for one git invocation; pre-commit hooks can take a while. */
const GIT_TIMEOUT_MS = 60000

/**
 * Pick the git executable: explicit `config.gitPath`, then `$DSH_GIT_PATH`,
 * then the standard Git for Windows install locations, then `git` from PATH.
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

/** Run one git command without a shell and resolve with its exit information. */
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
```

依赖：`probeFile(path)` 返回 `{ exists }`（参考实现基于 `statSync`）；`samePath(a, b)` 在 Windows 上大小写不敏感、其余平台区分大小写；`import { execFile } from 'node:child_process'`、`existsSync`、`relative`。

`handleFile` 中的分支（放在白名单校验 `const file = requireInstructionPath(...)` 之后）：

```js
  if (op === 'commit') {
    const result = await commitInstructionFile(rawConfig, file)
    return json({ ok: true, path: file, ...result })
  }
```

`apply` 路由中把 loader 行配置传给处理器：

```js
      fetch: async (request) => {
        try {
          return await handleFile(ctx, request, rawConfig)
        } catch (error) {
          return fail(error)
        }
      },
```

> 注意：`handleFile` 内部已返回 `Response`（`json(...)`），路由层直接 `return await handleFile(...)`，不要再包一层 `json()`。

### 2.4 关键陷阱：已跟踪但位于被忽略目录内的文件

真实案例：某仓库的 `.gitignore` 含 `data/`，而位于该目录下的指令文件 `data/AGENTS.md` 在更早的时候以 `git add -f` 加入并已提交。对它的修改点「保存并提交」时出现：

```
提交失败：The following paths are ignored by one of your .gitignore files:
```

原因：

- `git check-ignore <path>` 默认**不报告已跟踪路径**（退出码 1，即“未被忽略”），所以“先 check-ignore，再 add”的写法会放行；
- `git add -- <path>` 对**祖先目录被忽略**的已跟踪文件仍会拒绝（目录级忽略），提示需要 `-f`；
- 实测（git 2.56.0）：忽略规则是文件级模式（`*.md`、`CLAUDE.md`、`*`）时，已跟踪文件的普通 `git add` 不会报错；只有文件位于被忽略目录之下才会触发。

正确顺序：

1. 先用 `git ls-files --error-unmatch -- <rel>` 判定是否已跟踪（以索引为准）。
2. 未跟踪：`git check-ignore --quiet` 命中则拒绝为 `GIT_IGNORED`，否则普通 `git add`。
3. 已跟踪：跳过忽略检查，暂存用 `git add -f -- <rel>`。已跟踪文件的忽略规则本就不影响其跟踪状态；`-f` 只覆盖 `add` 的忽略拒绝，不会影响其它文件。

最小复现（在临时目录执行）：

```bash
git init -q -b main
git config user.name t && git config user.email t@t
printf 'data/\n' > .gitignore
git add .gitignore && git commit -qm init
mkdir data && echo v1 > data/AGENTS.md
git add -f data/AGENTS.md && git commit -qm tracked
echo v2 > data/AGENTS.md
git check-ignore -v -- data/AGENTS.md       # 无输出，退出码 1
git add -- data/AGENTS.md                    # 退出码 1，提示被忽略
git add -f -- data/AGENTS.md                 # 退出码 0
```

另一个相关现象：失败的 `git add` 已经部分更新了该路径的索引（`git status` 显示 `MM`）。因此不要依赖“先 add，失败再判断”的方案；先判定再决定用哪种 `add`。

### 2.5 其它边界与实测结论

| 情形 | 行为（git 2.56.0 / Windows 实测） |
|---|---|
| 仓库尚无任何提交（unborn HEAD） | `git add` + `git commit -m … -- rel` 可完成首次提交；提交后 `rev-parse --short HEAD` 正常 |
| 同仓库存在其它已暂存或未暂存的改动 | 提交只含目标文件；其它文件的暂存/工作树状态不变 |
| 目标路径有未解决合并冲突 | `git status --porcelain` 首两字符为 `UU/AA/…` → `GIT_UNMERGED`，不尝试提交 |
| 存在 pre-commit 等钩子 | 正常执行；超过 60 秒被终止，报 `GIT_FAILED` |
| 签名配置不可用（`commit.gpgsign=true` 而无密钥） | 提交失败，摘要来自 git 输出，文件保持已保存 |
| 仓库没有 `user.name`/`user.email` | git 报错 → `GIT_FAILED`，不代填身份 |
| 文件已删除 | 404 `NOT_FOUND` |
| 文件未跟踪且在 `.gitignore` 中 | 409 `GIT_IGNORED`，文件保留在磁盘，不进入索引 |

---

## 3. 客户端实现（Client）

### 3.1 状态设计

- 原有 `busy: boolean` 保留，另外增加 `busyKind: 'save' | 'commit' | null`。`save()` 设 `busyKind='save'`，`saveCommit()` 设 `busyKind='commit'`，两者都在 `finally` 中复位。
- 两个按钮在 `busy === true` 时都禁用；只有正在执行的那一个显示进行中文案（`保存中…` / `保存并提交中…`）。
- 旧代码里「保存中…」的条件是 `busy === true`，引入第二种动作后需要改为 `busy === true && busyKind === 'save'`，否则提交过程中「保存」也会显示“保存中…”。

### 3.2 按钮（EditorView）

```js
          h('div', { className: 'ai-editor-actions' },
            editor.exists ? h('button', { type: 'button', className: 'ai-btn ai-btn-quiet', onClick: onArchive, disabled: disabled }, t('action.archive')) : null,
            h('button', { type: 'button', className: 'ai-btn', 'data-dsi-action': 'save', onClick: onSave, disabled: disabled || dirty === false }, busy === true && busyKind === 'save' ? t('action.saving') : t('action.save')),
            h('button', { type: 'button', className: 'ai-btn ai-btn-primary', 'data-dsi-action': 'save-commit', onClick: onSaveCommit, disabled: disabled || (dirty === false && editor.exists !== true) }, busy === true && busyKind === 'commit' ? t('action.savingCommit') : t('action.saveCommit')),
          ),
```

- `disabled = busy === true || editor.phase !== 'ready'`。
- `dirty` 的定义与原保存按钮一致：`isNew === true ? content !== '' : content !== original`。
- 「保存」在 `dirty === false` 时禁用；「保存并提交」在 `dirty === false && editor.exists !== true` 时禁用（新建但清空内容的文件两者都不可用；已存在且干净的文件仍可点提交，用于重试或提交编辑器外造成的改动）。
- 用 `data-dsi-action="save"` / `"save-commit"` 便于测试与自动化定位；两个按钮放在同一 `div.ai-editor-actions` 内并列。

### 3.3 saveCommit 流程

1. 取当前 editor；`phase !== 'ready'` 或 `busy` 时直接返回。
2. 计算 `dirtyNow`；`dirtyNow === false && current.exists !== true` 时直接返回。
3. `setBusy(true); setBusyKind('commit')`；局部变量 `saved = null`。
4. 若 `dirtyNow`：调用既有保存接口，成功后立刻把 editor 状态更新为保存后的状态（`original = 新内容`、`baseHash = saved.hash`、`exists = true`、`isNew = false`、`conflict = false`）；保存失败：`CONFLICT` → 设置原有 `conflict: true` 横幅，其它 → `error.save` 提示，复位 busy 并返回（不提交）。
5. 调用 `commit` 接口（仅 `path`）。
   - `result.committed === true`：`saved !== null` 用 `notice.savedCommitted`（带 `hash`），否则 `notice.committed`。
   - `committed === false`：`saved !== null` 用 `notice.savedNothingToCommit`，否则 `notice.nothingToCommit`。
6. `commit` 抛错：`saved !== null` 用 `error.commitAfterSave`，否则 `error.commit`；内层 `{error}` 由 `commitErrorText(error)` 转换：`NOT_A_GIT_REPO` → `error.commitNotRepo`，`GIT_IGNORED` → `error.commitIgnored`，`GIT_UNAVAILABLE` → `error.commitNoGit`，其余用 `messageOf(error)`。
7. `finally`：复位 busy/busyKind；若 `saved !== null` 则静默刷新列表（`refresh(selectedId, { quiet: true })`）。

```js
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
```

编辑器视图传参处同步添加 `busyKind` 与 `onSaveCommit: () => void saveCommit()`。`Ctrl/Cmd + S` 仍只调用普通保存，不触发提交。

### 3.4 词条

中英文都补齐（参考实现的词典一致性测试会断言两份键集相同，且 `t('…')` 出现的每个键都存在）。

| 键 | 中文 | English |
|---|---|---|
| `action.saveCommit` | 保存并提交 | Save & commit |
| `action.savingCommit` | 保存并提交中… | Saving & committing… |
| `notice.savedCommitted` | 已保存并提交 {hash} | Saved and committed {hash} |
| `notice.committed` | 已提交 {hash} | Committed {hash} |
| `notice.savedNothingToCommit` | 已保存 · 没有需要提交的更改 | Saved · nothing to commit |
| `notice.nothingToCommit` | 没有需要提交的更改 | Nothing to commit |
| `error.commit` | 提交失败：{error} | Commit failed: {error} |
| `error.commitAfterSave` | 已保存，但提交失败：{error} | Saved, but the commit failed: {error} |
| `error.commitNotRepo` | 该文件不在 Git 仓库中 | this file is not inside a Git repository |
| `error.commitIgnored` | 该文件被 .gitignore 忽略 | this file is ignored by .gitignore |
| `error.commitNoGit` | 未找到可用的 git | no usable git executable was found |

界面只添加按钮文字、进行中文案与结果提示；行为规则写入 README，不在编辑器里放说明段落。

---

## 4. 测试

### 4.1 Host 单测

文件：`tests/host.test.mjs`（`node --test tests/host.test.mjs`）。`scratch()` 在系统临时目录创建 DSH home、agents home 与带 `.git` 标记目录的工作区；git 相关用例在 `scratch().project` 里执行真实 `git init`（`-b main`，仓库级 `user.name`/`user.email`/`commit.gpgsign=false`/`core.autocrlf=false`，其中 `core.autocrlf=false` 保证提交内容与写入字节一致）。辅助函数 `git(repo, args)` 用 `execFileSync(resolveGitBinary(), ['-C', repo, ...args])`；`call(ctx, body, rawConfig)` 把 `handleFile` 的 `ApiError` 转成 `{ status, body }`。

| 用例 | 覆盖点 |
|---|---|
| `commit stages and commits only the instruction file` | 已跟踪文件的修改：HEAD 前进、提交只含 `AGENTS.md`、`HEAD:AGENTS.md` 为保存后的字节、同仓库另一文件仍处于已暂存未提交状态 |
| `commit adds an untracked instruction file, including in an empty repository` | 空仓库（无提交）首次提交新文件；随后新文件再次独立提交；提交信息 `docs: 新增 …` |
| `commit reports a clean tree without creating a commit` | 无改动返回 `committed:false, reason:'clean'`，HEAD 不变 |
| `commit refuses files outside a repository, ignored files, missing files and foreign paths` | `NOT_A_GIT_REPO`、`GIT_IGNORED`（未跟踪且被忽略，文件保留且不进索引）、`NOT_FOUND`、白名单 403 |
| `the git binary can be overridden through config` | `resolveGitBinary({ gitPath })` 与默认值 |
| `commit still updates a tracked instruction file that matches an ignore rule` | 忽略目录内已跟踪文件可提交（`-f`）；同目录未跟踪且被忽略的文件仍拒绝 |

### 4.2 Client SSR 测试

文件：`tests/client.test.mjs`（`node --test tests/client.test.mjs`，依赖 `tests/runtime/node_modules` 中的 react / react-dom，已被 `.gitignore` 排除）。用 `renderToStaticMarkup` 渲染 `EditorView`，用例 `the editor offers save and save-with-commit as two separate buttons` 断言：

- 干净且已存在的文件：「保存」禁用且无 `ai-btn-primary`；「保存并提交」可用、带 `ai-btn ai-btn-primary`；DOM 顺序上「保存」在「保存并提交」之前；
- 有未保存修改：两者都可用；
- 新建文件带模板：两者都可用；清空内容后两者都禁用；
- `busy + busyKind='save'`：「保存」显示 `保存中…`，「保存并提交」显示 `保存并提交`，两者禁用；
- `busy + busyKind='commit'`：「保存」显示 `保存`，「保存并提交」显示 `保存并提交中…`，两者禁用。

### 4.3 验收记录（参考实现实测，2026-12-20）

测试在隔离的临时工作区与临时 `git init` 仓库上完成，并在父级临时仓库上复现“被忽略目录内已跟踪文件”场景；测试用的 `.git`、`.gitignore`、`CLAUDE.md` 在验证后全部删除，工作区恢复原状。

| 场景 | 实测结果 |
|---|---|
| 工作区无 Git 仓库，新建文件点「保存并提交」 | 文件落盘；提示「已保存，但提交失败：该文件不在 Git 仓库中」 |
| 仓库 `.gitignore` 忽略 `CLAUDE.md`，点「保存并提交」 | 提示「提交失败：该文件被 .gitignore 忽略」，文件仍在 |
| 解除忽略后对未跟踪文件点「保存并提交」 | `已提交 4441929`；提交只含 `CLAUDE.md`；同仓库中另一处未提交的删除未被带入 |
| 无改动再点 | `没有需要提交的更改`，HEAD 不变 |
| 编辑内容后点「保存并提交」 | `已保存并提交 d728d25`；`git log` 为 `docs: 更新 CLAUDE.md` |
| 编辑内容后只点「保存」 | `已保存 · 下一轮会话生效`；工作树为已修改，HEAD 未动；随后点「保存并提交」得到 `已提交 3d7b6be` |
| 被忽略目录内已跟踪文件（复现原报错场景） | `已保存并提交 2f4a8ac`；`git log` 为 `docs: 更新 Disposable_test/CLAUDE.md`，提交只含该文件 |

### 4.4 宿主重载

- 安装形态为 bundle（`dsh.profile.bundles` 中含包名，`cordis.patch.yml` 的 row 由插件自身提供）。Host 代码变更用官方插件开关做一次“停用→启用”即可重载该行，无需重启 DSH；客户端变更刷新页面即可（也可同时重启插件）。
- 自检命令：

```powershell
cd <仓库目录>
node --check index.js; node --check client.js
node --test tests/host.test.mjs
node --test tests/client.test.mjs
```

---

## 5. 移植到另一个同类插件的步骤

### 5.1 先读清目标插件的现状

1. 打开目标的 `index.js`：找到“保存”动作的服务端分支（可能叫 `save`、`skill.save`、`write` 等）以及它如何把请求参数解析为**真实文件路径**、如何做白名单/可写判定、成功返回哪些字段（尤其是新的内容哈希与是否存在标志）。
2. 打开目标的 `client.js`：找到全局保存函数（发请求、更新本地状态、清未保存标记、刷新列表的地方）、编辑器动作区的渲染位置、busy 状态的表示方式、toast/notice 工具与其自动清除机制、词典对象（中英文两份）以及“所有 `t()` 键都存在”的测试。
3. 检查目标是否具备：版本哈希 / 冲突横幅、新建文件流程（先落盘才存在）、只读条目、强制覆盖。

### 5.2 服务端改动

1. 把 2.3 的 git 辅助函数（`resolveGitBinary`、`gitEnvironment`、`runGit`、`gitDetail`、`isIgnoredPathError`、`commitInstructionFile`）加入目标 `index.js`（或抽为同目录 `git-commit.js` 模块）。若目标插件没有 `ApiError`，可保留同样的 `{ status, code }` 语义或改为目标自己的错误类；`probeFile`/`samePath` 若不存在需补上（`statSync` 包装、Windows 大小写不敏感比较）。
2. 在保存动作所在的路由/分支处增加 commit 动作。请求体只需目标插件已能定位文件的那组字段（如 `name` 或 `id` 加可选 `scope`）；**不要**让客户端传绝对路径给 commit，路径由服务端从实时目录/注册表解析。若目标现有实现已接受客户端路径（如参考实现），沿用现有的白名单校验。
3. 成功响应沿用目标的包裹格式，但保留这几个语义字段：`committed`（布尔）、`reason`（`'committed'` / `'clean'`）、`hash`、`message`、`repoRoot`、`relativePath`；失败用下表错误码（或目标的等价码），客户端据此映射文案。
4. 若目标插件用“统一 action 路由 + 若干 `action` 值”的结构，把 `commit` 做成其中一个 action，复用同一条鉴权与错误处理管道。

### 5.3 客户端改动

1. 在编辑状态旁增加“进行中的动作”标记（参考实现为 `busyKind`），让两个按钮各自的进行中文案互不串台；两个按钮在任一动作进行时都禁用。
2. 添加 `saveCommit()`：
   - 需要提交前保存时，**调用目标插件原有的保存函数一次**，取得其结果（新哈希等）并更新编辑器状态（清未保存标记、更新基准哈希）；不要在 `saveCommit` 里重新实现保存逻辑；
   - 原保存函数若以 `throw` 表示冲突（例如 409 `CONFLICT`），保留其原有冲突处理（横幅/弹窗），并在冲突分支直接结束，不调用 commit；
   - 若目标的保存函数在成功时直接关闭了编辑器/弹窗，需要让 `saveCommit` 走“保存后不关闭”的路径，或把提交并入保存流程的尾部再统一关闭；
   - 提交成功/无改动/失败按 1.1 矩阵给出提示；保存成功而提交失败时必须让编辑器保持打开、保持已保存状态，允许再次点击重试；
   - 提交结果若改变了列表信息（如是否存在），静默刷新列表。
3. 动作区：在目标编辑器的动作条中于「保存」旁边加入「保存并提交」按钮；沿用目标的按钮样式类，将其设为主按钮，把原「保存」改为普通按钮；保持原有的“备份/停用/删除/关闭”等按钮次序不变。
4. 词典：把 3.4 的 11 个键加入目标的中英词典（或按目标已有的命名习惯映射），运行词典一致性测试。
5. 不在界面增加解释性文字；把 1.1 的行为规则补进目标 README 的“操作”表与相应说明段。

### 5.4 目标插件的差异对照

| 目标结构 | 处理方式 |
|---|---|
| 保存走 `POST /api/<name>/action`，请求带 `{ action: 'skill.save', name, content, baseHash, force? }`，路径由服务端按技能名解析（dsh-skill-manager 风格） | 增加 `action: 'skill.commit'`（或同名路由的 `commit` 分支），请求只需 `{ name }`；服务端复用其 `resolveSkillPath` 一类逻辑得到真实路径并沿用只读判定（`node_modules`、归档副本、虚拟技能直接拒绝或由前端隐藏按钮） |
| 编辑器是模态弹窗，保存成功即关闭（dsh-skill-manager 的全文编辑弹窗风格） | 单独给「保存并提交」一条保存路径：保存成功后不关闭，刷新条目哈希，再调用 commit；提交失败时显示原因并保留弹窗；提交成功后回到列表或按目标原逻辑收尾 |
| 保存支持“强制覆盖”冲突（`force: true`） | 强制覆盖保存成功后继续提交，基准哈希用强制保存返回的新值；普通保存遇冲突仍不提交 |
| 目标文件可能是新建且尚未落盘 | 保存接口返回后才有真实文件；只有保存成功（文件存在）才调用 commit；空的新建文件不呈现可点击状态 |
| 条目只读（包内、归档、虚拟） | 复用目标的可写判定：不可写时「保存并提交」与「保存」一起禁用或不渲染 |
| 文件所在目录大多没有 `.git`（如 `$DSH_HOME/skills` 未纳入版本管理） | 保持“不自动 init”的默认行为与明确提示；若产品上要支持初始化仓库，应作为独立决定实现并在 README 写明，且只在用户显式操作时发生 |

### 5.5 移植检查清单

- [ ] 服务端 commit 只提交该文件，其它暂存/未暂存改动保持不变（在真实临时仓库中核对 `git status` 与 `git show --name-only HEAD`）。
- [ ] 已跟踪文件的提交使用 `git add -f`，未跟踪且被忽略的文件被拒绝并给出 `GIT_IGNORED`。
- [ ] 未跟踪且未被忽略的新文件，在仓库无任何提交时也能首次提交成功。
- [ ] 无改动时返回 `committed:false, reason:'clean'`，不产生空提交。
- [ ] 保存冲突路径不会调用 commit；保存成功但提交失败时界面保持已保存状态并可重试。
- [ ] `resolveGitBinary` 的优先级、`--` 隔离、环境变量清理与超时均已保留；未使用 shell 拼接。
- [ ] 两个按钮的主次样式、禁用条件、进行中文案在客户端 SSR 测试中均有断言。
- [ ] 中英词典键集一致，`t()` 使用的键全部存在。
- [ ] README 的操作表、Git 行为说明、错误码已更新。
- [ ] 真实界面走通 4.3 的矩阵（至少：保存并提交成功、仅保存不提交、非仓库报错、被忽略报错、无改动提示）；测试产物已清理。
- [ ] 目标插件仓库提交信息覆盖功能、修复与文档；未执行未授权的推送或发版。

---

## 6. 文件与提交索引（参考实现）

| 文件 | 位置 / 说明 |
|---|---|
| `index.js` | git 辅助函数与 `commitInstructionFile`：第 549–719 行；`handleFile` 的 `commit` 分支：第 818–821 行；`apply` 透传 `rawConfig`；`__test` 导出 `commitInstructionFile`、`resolveGitBinary`、`gitDetail` |
| `client.js` | 词典键：ZH 约第 37–41、72–84、91–99 行，EN 对应约第 117–121、152–164、171–179 行（以实际文件为准）；`EditorView` 动作区：第 735–739 行；`busyKind` 状态与 `save()` 的 `setBusyKind('save')`：约第 810–946 行；`commitErrorText` 与 `saveCommit`：第 948–1013 行；编辑器视图传参：第 1110–1116 行 |
| `tests/host.test.mjs` | `git()` / `initRepo()` / `useTree()` 辅助函数与 6 个 commit 用例（见 4.1） |
| `tests/client.test.mjs` | `the editor offers save and save-with-commit as two separate buttons` |
| `README.md` | 「操作」表两行；「保存并提交（Git）」小节；「安全边界」中 Git 相关两条；路由表的 `op` 取值与 `op:'commit'` 返回/错误码说明；目录树里 `index.js` 的注释 |
| `docs/save-and-commit-handover.md` | 本文件 |

发布记录：

| 版本 | 内容 |
|---|---|
| `v0.2.0` | 编辑器「保存并提交」按钮（Host commit 操作、Client 按钮与流程、测试、README）；包含两处后续修正：被忽略目录内已跟踪文件的提交（以索引判断已跟踪、`add -f`、忽略文案映射、回归用例）与 Git 可执行文件探测改为标准安装位置 + `PATH` + 配置/环境变量覆盖；另含本交接文档 |

---

## 7. 已知限制与后续

- 版本：该功能随 `v0.2.0` 发布，`package.json` 的 `dsh.engines.dsh` 要求 DSH `>=0.3.0-0`。
- 提交信息固定为 `docs: 更新 <相对路径>` / `docs: 新增 <相对路径>`，没有自定义输入；移植时若目标插件采用别的类型前缀，只需改 `message` 一行，并在其 README 写明。
- 目标路径若被多个 Git 仓库覆盖（嵌套仓库、子模块），以 `rev-parse --show-toplevel` 从文件所在目录向上找到的第一个仓库为准。
- 钩子运行时间计入 60 秒超时；被钩子拒绝、签名失败、索引锁冲突等都会以 `GIT_FAILED` 返回 git 的摘要，界面不进一步分类。
- 「备份并停用」（以及其他既有的重命名类操作）不触发提交；如需纳入，按同一提交函数扩展即可。
- Git 可执行文件探测顺序为：插件配置 `gitPath` → 环境变量 `DSH_GIT_PATH` → Windows 标准安装位置（`C:\Program Files\Git\cmd\git.exe`、`C:\Program Files (x86)\Git\cmd\git.exe`、`%LOCALAPPDATA%\Programs\Git\cmd\git.exe`）→ `PATH` 中的 `git`。安装在非标准位置的环境通过 `gitPath` 或 `DSH_GIT_PATH` 指定。
