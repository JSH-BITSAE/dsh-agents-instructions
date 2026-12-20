# AGENTS 指令文件（@JSH-BITSAE/dsh-agents-instructions）

> 非官方社区插件，由 JSH-BITSAE 独立开发维护，与 DeepSeek 官方无关。

DSH Web 左侧栏插件（入口名称「AGENTS指令文件」）：集中管理 **智能体指令文件**（AGENTS.md / CLAUDE.md 及其 `.local` 覆盖层）。
列出 DSH 当前会话真正会加载的那条“指令链”，显示每个文件的实际字节数与所在链的渲染预算
（默认 `64 KiB`），支持查看、预览、编辑、新建、「保存并提交」到 Git，以及「备份并停用」。

> 界面口径：`12.1 KB / 64 KB` = 这个文件的 UTF-8 字节数 / 它所在链的渲染预算。
> 全局链、项目链各自独立计预算（与 `@deepseek-ai/dsh-agent-instructions` 的
> `renderInstructionChains` 一致），所以两条链各显示一个“链路 x / 64 KB”。

## 面板里有什么

```
AGENTS 指令文件
  全局                                                  链路 15.2 KB / 64 KB
    主目录   <DSH_HOME 路径>                              ← $DSH_HOME
      AGENTS.md                                        15.2 KB / 64 KB
    共享根   <$DSH_AGENTS_HOME 路径>                      ← $DSH_AGENTS_HOME
      AGENTS.md                                        未创建      + 创建
  项目   [DSH搭建 · 工作目录 ▾]                          链路 0 B / 64 KB
    项目根   <工作区目录>
      AGENTS.md                                        未创建      + 创建
      CLAUDE.md                                        未创建      + 创建
```

- **全局**：`<DSH_HOME>/AGENTS.md` 与 `<DSH_AGENTS_HOME>/AGENTS.md`
  （后者默认是 `~/.agents/AGENTS.md`，与其它智能体工具共用）。
  两者是同一个候选组：内容完全相同时只渲染一次，主目录优先。
- **项目**：从项目根（向上找到的第一个含 `.git` 的目录；找不到就是工作目录本身）
  逐级到工作区目录，每一级列出 `AGENTS.md`、`CLAUDE.md`；
  `AGENTS.local.md` / `CLAUDE.local.md` 只在已存在时出现（它们是覆盖层，不预置空文件）。
- 列表框头右侧是**链路预算**（该链所有文件字节合计 / 上限），文件行右侧是**该文件预算**。
  超过上限时数字与进度条转为警告色，并提示 DSH 会省略或截断内容。
- 单文件超过 `maxSourceBytes`（默认 1 MiB）时整份被忽略，行上会直接标出。

## 为什么这样算大小

DSH 的指令加载由 `@deepseek-ai/dsh-agent-instructions` 负责，两个上限含义不同：

| 配置 | 默认 | 含义 | 面板表现 |
|---|---|---|---|
| `maxBytes` | 65536（64 KiB） | 每条链**渲染进上下文**的字节预算（全局链、项目链各一份） | 行内 `x / 64 KB` 与链路进度条 |
| `maxSourceBytes` | 1048576（1 MiB） | **单个文件**读入上限，超过即整份忽略 | 行上标「超过单文件读取上限，会被忽略」 |
| `instructionFileCandidates` | `AGENTS.md`、`CLAUDE.md` | 同目录基础候选 | 决定列表里出现哪些文件名 |
| `localInstructionFileCandidates` | `AGENTS.local.md`、`CLAUDE.local.md` | 同目录覆盖层候选 | 仅在文件已存在时列出 |

这些值不是写死的：插件通过 loader 读取**当前生效的 `agent-instructions` 行配置**，
所以改了 profile 里的 `maxBytes`，面板上的 64 KB 会跟着变；读不到时回退到基础 bundle 的默认值。

## 操作

| 操作 | 说明 |
|---|---|
| 点文件行 | 打开编辑器，默认「预览」；切到「编辑」可改，实时显示字节 / 字符 / 行数 |
| 项目选择 | 面板「项目」区块标题旁的下列框切换工作区；默认跟随正在运行的会话 |
| 保存 | 版本校验后原子写入；成功后提示「下一轮会话生效」，列表自动刷新 |
| 保存并提交 | 先执行「保存」（有未保存修改时），再把这个文件提交到它所在的 Git 仓库；成功提示 `已保存并提交 <短哈希>` |
| `Ctrl/Cmd + S` | 保存（编辑器内） |
| 创建 | 未创建的行点「+ 创建」：先给一份最小模板，保存时才落盘（新建时直接进编辑态） |
| 备份并停用 | 文件改名为 `<name>.bak-<YYYYMMDD-HHmmss>`，DSH 不再加载它；需要恢复时把文件改回原名 |

**本插件没有“彻底删除”**：停用只改名，不删除内容。

### 保存并提交（Git）

「保存并提交」只提交当前编辑的这一个指令文件，行为固定、不提供选项：

- **仓库定位**：从文件所在目录向上找 Git 仓库（`git rev-parse --show-toplevel`）。文件不在任何仓库里时不会自动 `git init`，提示「提交失败：该文件不在 Git 仓库中」，文件保持已保存。
- **提交范围**：`git add -- <该文件>` 后仅提交该路径；仓库里其它已暂存或未暂存的改动不受影响。不 push，不改 Git 配置，不绕过 hooks（超时 60 秒）。
- **提交信息**：自动生成——文件已在版本控制中为 `docs: 更新 <仓库内相对路径>`，新文件为 `docs: 新增 <仓库内相对路径>`。
- **没有改动**：该文件相对 HEAD 无变化时不产生空提交，提示「没有需要提交的更改」（有未保存修改时提示「已保存 · 没有需要提交的更改」）。
- **忽略规则**：只拒绝被 `.gitignore` 忽略的**未跟踪**文件（`GIT_IGNORED`，不会用 `-f` 把它们强行加入）。文件一旦已受版本控制，即使路径命中忽略规则也照常提交更新（例：`$DSH_HOME/AGENTS.md` 位于被忽略的 `data/` 目录内但早已被跟踪）。
- **其它拒绝的情况**：存在未解决的合并冲突（`GIT_UNMERGED`）、找不到 git 可执行文件（`GIT_UNAVAILABLE`）。保存成功但提交失败时文件不会回滚，提示「已保存，但提交失败：…」，可再次点击重试提交。
- **版本冲突**：保存阶段的 `CONFLICT` 处理与「保存」相同（见下方安全边界），冲突时不进入提交。
- **git 可执行文件**：依次取插件配置 `gitPath`、环境变量 `DSH_GIT_PATH`、Windows 标准安装位置（`C:\Program Files\Git\cmd\git.exe`、`C:\Program Files (x86)\Git\cmd\git.exe`、`%LOCALAPPDATA%\Programs\Git\cmd\git.exe`）、`PATH` 中的 `git`。Git 安装在别处时，在 DSH profile 的插件配置里设置 `gitPath`（或设置环境变量 `DSH_GIT_PATH`）。

### 安全边界

- **写路径白名单**：服务端只接受两个全局根，以及已注册工作区的项目链目录中的
  候选文件名；其他路径一律 `403`（`NAME_NOT_ALLOWED` / `DIR_NOT_ALLOWED`）；`commit` 同样先过白名单。
- **版本校验**：打开时记录内容的 sha256；保存时比对磁盘。文件被别处改过 →
  `409 CONFLICT`，界面给出「重新载入 / 仍然覆盖」，绝不静默覆盖。
- **原子写**：同目录临时文件 `rename` 覆盖，失败才退回直写。
- **Git 只在「保存并提交」时触碰**：「保存」「备份并停用」都不调用 git；提交仅限该文件，不改 profile。

## 安装

要求：DSH 0.3.0 或更新（Web profile）；「保存并提交」需要本机已安装 Git（见上方「保存并提交（Git）」）。

**在 DSH Web 里装**：**Plugins** → 安装插件，填入 `github:JSH-BITSAE/dsh-agents-instructions`，安装后启用本 bundle，再刷新页面（Ctrl+Shift+R）。

**命令行**：

```bash
dsh plugin --profile web add "github:JSH-BITSAE/dsh-agents-instructions"
```

装完在 Plugins 页确认已启用。（左侧栏出现「AGENTS指令文件」入口。）

> 请在 Plugins 页把本包作为 **bundle** 启用。不要手工往 profile 的 `cordis.patch.yml` 里插 `insert` 行加载它：那样官方插件页的开关会和实际加载状态不一致（插件显示「关闭」但仍在运行），DSH 0.3.0 起尤其明显。

**本地开发**：克隆本仓库后安装本地目录：

```bash
dsh plugin --profile web add "link:<本仓库路径>"
```

再在 `$DSH_HOME/profiles/web/cordis.patch.yml` 追加：

```yaml
- insert:
    - id: agents-instructions
      name: '@JSH-BITSAE/dsh-agents-instructions'
      config:
        rev: 1
```

`rev` 没有业务含义，改大即可让 loader 重新加载 Host 半；Client 半改动刷新页面即可。

**卸载**：`dsh plugin --profile web remove "@JSH-BITSAE/dsh-agents-instructions"`，再删掉 patch 里对应的 `insert` 段。

## 路由（Host 半）

| 方法 | 路径 | 用途 |
|---|---|---|
| GET | `/api/agents-instructions/inventory?workspace=<id\|path>` | 指令链、文件大小、预算、工作区列表、当前会话 cwd 提示 |
| POST | `/api/agents-instructions/file` | `{ op: 'read' \| 'save' \| 'archive' \| 'commit', path, content?, baseHash? }` |

响应统一带 `cache-control: no-store`。默认工作区由「正在运行的根智能体 cwd → 最新会话 cwd
→ 注册表第一个工作区」依次决定。

`op: 'commit'` 成功返回 `{ ok, path, committed, reason, hash?, message?, repoRoot, relativePath }`：
`committed: true` 时 `reason` 为 `committed`、`hash` 为短哈希、`message` 为提交信息；
无改动时 `committed: false`、`reason: 'clean'`。失败时返回对应错误码：
`NOT_FOUND` 404、`NOT_A_GIT_REPO` / `GIT_IGNORED` / `GIT_UNMERGED` 409、`GIT_UNAVAILABLE` 503、`GIT_FAILED` 500。

## 已知限制

- 只覆盖**已注册工作区**的项目链，且到工作区目录为止；会话若跑在更深子目录里，
  那一级（以及项目根之上到工作区之间的层级之外的目录）不会出现。要把深目录纳入，
  在 DSH 里把它加成工作区即可。
- 预览是轻量 Markdown 实现：标题、列表、引用、代码块、表格、粗体、行内代码、
  链接、分隔线；其他语法按原文显示。
- 不显示“加载/被丢弃”的运行时状态（如内容去重、被预算截断的具体文件），
  只按 DSH 的规则算字节并提示超限。
- 同一工作区若同时有 AGENTS.md 与 CLAUDE.md，面板分别列出，不判断内容是否重复。

## 目录

```
agents-instructions-plugin/
  package.json          # dsh.bundle.patch + dsh.client（platform web, immediately）
  cordis.patch.yml      # bundle patch：插入 host 行 agents-instructions
  index.js              # Host 半：链发现、预算读取、read/save/archive/commit 路由
  client.js             # Client 半：侧栏入口 + 全页面板（slots: sidebar.panellist / main）
  icon.svg              # 插件图标（16 viewBox 线稿，源于官方 context-injection 字形）
  locale/zh.json|en.json# 插件元信息（标题、说明）
  tests/host.test.mjs   # node --test：链顺序、读写、冲突、白名单、预算回退
  tests/client.test.mjs # renderToStaticMarkup：列表/编辑器/冲突/预览/样式与词典自检
  docs/save-and-commit-handover.md  # 「保存并提交」功能交接文档（含移植到同类插件的步骤）
```

## 自检

```powershell
cd <本仓库>
node --check index.js; node --check client.js
node --test tests/host.test.mjs
node --test tests/client.test.mjs      # 需要 tests/runtime/node_modules 里的 react
```

`tests/runtime/` 只提供 SSR 用的 react / react-dom（已被 `.gitignore` 排除），
`tests/*.test.mjs` 自身不联网、不触碰真实工作区。

## 参考的社区同类插件

设计前看过这些社区插件（只借鉴能力面与交互取舍，未复制代码）：

- `dsh-agents-md`（Sillykjs）—— 按“实际加载的链”列文件，显示各文件大小与 64 KiB 预算；
  本插件的“链 + 预算”口径与它最接近，另加了左栏入口和“备份停用”。
- `dsh-agent-instructions-editor`（MaRi23333）—— 设置页内编辑全局与项目指令、字节预算显示、保存冲突处理。
- `dsh-agents-viewer`（atrestandbed-bot）—— 右侧栏页签 + 一站到底的指令链视图。
- `dsh-custom-instructions`（huanghai-lab）—— Markdown 预览、模板、版本历史与导入导出。

差异：本插件**不做**历史/版本管理、AI 建议、导入导出，也不提供删除；重点是
“一眼看清每条链用了多少预算、谁在加载、改完立刻生效”。

## 许可

MIT，见 [LICENSE](LICENSE)。
