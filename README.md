# Prism

Ubuntu / GNOME 的 `Alt + Space` 浮空搜索栏与 AI 助手，采用「黑曜石核心 + 边缘/底部透光」液态玻璃交互，支持三态渐进形变、240Hz 原生 X11 自由拖拽、跨工作区常驻置顶、本地离线语音输入（`Ctrl + N` 长按说话）、多模型与主题色联动（Codex / Gemini / DeepSeek）、本地文件/应用检索与项目上下文引用。

---

## 界面一览

<table>
  <tr>
    <td align="center" width="50%">
      <img src="docs/screenshots/01-compact.png" alt="紧凑输入胶囊与 Show Results 小胶囊" width="420"><br>
      <sub><b>1. 紧凑输入态</b>：顶部居中短胶囊，命中本地文件/应用时在下方浮出 <code>Show Results</code> 小胶囊</sub>
    </td>
    <td align="center" width="50%">
      <img src="docs/screenshots/02-peek.png" alt="模型自主摘要气泡" width="420"><br>
      <sub><b>2. 模型自主摘要气泡（Peek）</b>：回车提问后先呈现 2–3 行导语，点击或下拉把手展开全文</sub>
    </td>
  </tr>
  <tr>
    <td align="center" width="50%">
      <img src="docs/screenshots/03-card-chat.png" alt="一体化悬浮对话卡" width="420"><br>
      <sub><b>3. 一体化悬浮卡</b>：黑曜石阅读核心 + 底部透光输入坞、来源聚合胶囊与右上角 ChatGPT 直达入口</sub>
    </td>
    <td align="center" width="50%">
      <img src="docs/screenshots/04-card-tools-deepseek.png" alt="左下角工具浮层与 DeepSeek 图标" width="420"><br>
      <sub><b>4. 工具浮层与模型切换</b>：左下角 <code>+</code> 呼出全部工具；切到 DeepSeek 时右上角自动换为大肥鱼图标直达 DSH Next</sub>
    </td>
  </tr>
</table>

---

## 快速上手：核心操作逻辑

### 1. 三态形变、拖拽与收起

- **呼出 / 隐藏**：在任意窗口或工作区按 `Alt + Space` 呼出顶部居中短胶囊；再次按 `Alt + Space` 直接收起。
- **紧凑输入态（Compact）**：
  - 直接打字并按 `Enter` 发送给 AI，会先平滑过渡到 **摘要气泡（Peek）**；如果输入的是网址则直接用浏览器打开。
  - 输入内容命中本地文件或应用时，胶囊正下方会自动浮出毛玻璃 **`Show Results`** 小胶囊；点击它或按 `↓` 立即展开完整悬浮卡查看结果。
  - 点击胶囊外任意位置会自动关闭。
- **模型自主摘要气泡（Peek）**：
  - 由模型自主判断回答结构：一两句话能答完的直接停在紧凑气泡里读完；需要展开长文时先展示首段 1–2 句导语并亮出底部白色下拉把手（点击、向下拖拽把手或按 `↓` / `Enter` 平滑展开全文）；若模型直接输出代码块或表格则自动展开为完整悬浮卡。
- **一体化悬浮卡（Card）**：
  - 展开后输入框自动下移到底部透光输入坞（`+` ｜ 凹陷输入框 ｜ 语音/发送/停止按钮），正文区上下采用柔边渐隐。
  - **自由拖拽**：按住顶栏 `✕` 与右上角图标之间的空白区域，可通过 `window.py` 的 **240Hz 原生 X11 拖拽循环**把卡片拖到屏幕任意角落，边看文档/代码边问，跨工作区置顶悬浮。
  - **全屏避让**：当其他应用进入全屏且 Prism 失去焦点时，会自动隐藏避让。
- **逐层返回（`Esc`）**：
  - 按 `Esc` 会按当前层级逐步退回：**取消进行中的语音录音 → 关闭 `+` 工具浮层 → 文件预览 → 上一子视图（项目来源 / 记事本 / 模型设置）→ 收回为紧凑胶囊 → 隐藏窗口**。

### 2. 键盘快捷键

| 快捷键 | 作用 |
| --- | --- |
| `Alt + Space` | 全局呼出 / 收起 Prism |
| `Ctrl + N`（长按） | 按住说话，松手本地离线识别并填入输入框（紧凑态、展开卡与记事本均可用） |
| `↓` / `↑` | 展开悬浮卡，并在结果或选项列表中上下移动选中项；在 Peek 气泡下按 `↓` 展开全文 |
| `Enter` | 紧凑态直接提问 AI（或打开网址）；展开态执行当前选中项或发送问题 |
| `Esc` | 取消语音录音，或逐层关闭浮层、返回上一视图、收起为短胶囊、隐藏窗口 |
| `Ctrl + S` | 在「本机记事本」编辑框中立即保存 |

---

## 功能与界面说明

### 对话与来源聚合

- **一站式输入**：未进入多轮对话时，输入内容同步匹配本地文件、本机应用与网址链接。
- **联网搜索与日历查询**（Codex · Luna）：
  - 需要最新公开信息时自动联网搜索，回答末尾自动把 HTTPS 网页链接与本轮引用的本地文件聚合成紧凑的**来源胶囊**（如 `github.com +2`），点击即可展开打开或预览。
  - 询问个人日程、空档或截止时间时，可只读查询已登录账号关联的 iCloud Calendar。
- **极简操作栏**：生成中可点击底部停止按钮中断；生成完成后在回复底部提供纯图标快捷按钮——**复制**、**记一笔（追加进本机记事本）**与**开启新对话**。会话为临时会话，退出 Prism 后自动清空。

### 本地离线语音输入（Push-to-Talk）

- **按住说话，松手出字**：输入框空闲时底部右侧为麦克风按钮（打字时切换为 `↑` 发送，生成中切换为 `■` 停止）；支持**按住麦克风按钮**或在任意界面**长按 `Ctrl + N`** 录音，松手后自动识别并插入光标处（支持中英混说、自动标点与数字规整）。
- **本地离线低延迟**：基于 `sherpa-onnx` + 官方 `SenseVoice-Small (int8)`（通过系统 `parecord` 采集 16kHz 音频），纯 CPU 推理约 120–150ms 出字、零显存占用；录音时伴随随音量响应的液态玻璃光晕，按 `Esc` 可随时取消。

### 右上角模型直达入口与主题色联动

展开卡片右上角的圆形玻璃按钮与全界面强调色（思考深度选中胶囊、模型状态光点、项目胶囊、语音录音光环、顶缘玻璃微光）会随当前所选模型自动切换：

- **Codex · Luna（薄荷翡翠绿）**：显示 OpenAI 图标，点击优先拉起本机 `chatgpt.desktop`（不可用时回退打开 `https://chatgpt.com`）。
- **Gemini · Hydrogen（双子星蓝紫粉）**：显示 Gemini 四角星图标，点击优先拉起本机 `gemini.desktop` / `google-gemini.desktop`（不可用时回退打开 `https://gemini.google.com`）。
- **DeepSeek · Flash（大肥鱼深海冰蓝）**：显示 DeepSeek 大肥鱼图标，点击优先拉起本机 `dsh-desktop-next.desktop` / `dsh.desktop`（DeepSeek Harness，不可用时回退打开 `https://chat.deepseek.com`）。

### 左下角 `+` 工具浮层

点击底部输入框左侧的 `+` 按钮即可呼出毛玻璃工具浮层，一站式切换 Prism 的全部本地能力：

- **对话模式 / 本地文件**：本地文件检索覆盖**文档、桌面、下载**及已添加的项目目录（自动忽略 `.git`、`node_modules`、虚拟环境及凭据/密钥文件），支持**按文件名**与**按内容**（全文检索）切换，点击文件可预览并**引用到对话**（单次最多引用 8 个文件，以可移除贴条展示在输入框上方）。
- **项目来源**：选择或手动添加本地项目目录，自动识别状态/交接文档、协作动态、`collab/agents/*/{outputs,notes}` 下的 Agent 产出以及最近 Git 提交。选中项目后，普通问答会搜索该项目的文档，最多将 4 份相关摘录随问题发送。可通过顶部项目胶囊 `×`、来源页顶部、换项目页或 `+` 菜单随时手动**退出项目**；关闭搜索栏后也会**自动退出当前项目**并清理该项目的临时引用。
- **快捷提示词**：内置**查项目进度**、**汇总 Agent 产出**、**整理待办与交接**三个开箱模板，自动挂载项目核心资料并填入可编辑提示词。
- **本机记事本**：随时查看或编辑本机 `~/.config/Prism/notes.md`，按 `Ctrl + S` 或点「保存」写入。
- **模型设置**：
  - **Codex · Luna**（默认）：使用本机已登录的 Codex CLI（`gpt-6-luna`，Fast 1.5×），运行在只读沙盒中，禁止执行命令与修改本地文件；支持在设置页直接切换思考深度（`Low` / `Medium` / `High` / `Max`，默认 `Max`）。
  - **Gemini · Hydrogen**：使用本机已登录的 Antigravity CLI（`agy`，`gemini-4-hydrogen-*`，Google OAuth 复用个人/订阅额度），沙盒只读运行并支持实时网页搜索；支持在设置页直接切换思考深度（`Low` / `Medium` / `High` / `XHigh`，默认 `Medium`）。
  - **DeepSeek · Flash**：在设置中填入 DeepSeek API Key（桌面密钥环可用时自动加密保存，不可用时仅本次运行有效），或在启动环境变量中配置 `DEEPSEEK_API_KEY`。

---

## 视觉效果与多屏适配

- **黑曜石液态玻璃与实时 GPU 模糊**：配合本机 `Shared Glass Backdrop`（`glass-backdrop@linreburn.local`）GNOME 扩展使用时，合成器层启用与显示器刷新率同步的原生 GPU 圆角背景模糊；正文区采用高对比度黑曜石核心确保白底文档下文字锐利清晰，底部输入坞与胶囊边缘则保持通透磨砂折射。无扩展环境下自动降级为软件毛玻璃与半分辨率无条带 SDF 投影。
- **多屏与缩放**：每次呼出时自动定位到当前鼠标所在屏幕顶部居中，并随屏幕比例、分辨率与显示缩放倍率实时校准位置、尺寸与 X11 点击穿透区域。

---

## 安装与运行

### 环境要求

- Ubuntu / GNOME 桌面环境
- Node.js 22.12 或更新版本
- 系统自带的 Python 3 + PyGObject（`gi`）
- `ripgrep`（`rg`，用于快速检索本地文件与内容）

### 安装与绑定快捷键

```bash
npm ci
npm run setup
npm run voice:setup      # 可选：安装本地离线语音识别（sherpa-onnx + SenseVoice-Small）
npm run shortcut:install
npm start
```

安装完成后即可通过 `Alt + Space` 随时呼出 Prism。

如需使用 **Gemini · Hydrogen**，先安装官方 Antigravity CLI（`agy`）并完成一次 Google 账号授权（如已登录 Antigravity 桌面端会自动复用）：

```bash
curl -fsSL https://antigravity.google/cli/install.sh | bash
agy   # 首次运行按提示完成 Google OAuth 登录即可
```

### 退出与卸载快捷键

- 仅退出当前运行中的 Prism 进程：
  ```bash
  ./scripts/launch --quit
  ```
- 移除 `Alt + Space` 绑定并恢复 GNOME 原有窗口菜单快捷键：
  ```bash
  npm run shortcut:remove
  ```

### 补充说明

Ubuntu 限制非特权用户命名空间时，启动脚本 `scripts/launch` 会自动复用系统已安装的 Chromium 沙盒辅助程序（默认优先使用 Microsoft Edge 自带的 `/opt/microsoft/msedge/msedge-sandbox`）。如需指定其他兼容程序，可通过环境变量 `CHROME_DEVEL_SANDBOX` 传入不含空格的绝对路径。
