# 开发与构建

0.1.19 在 0.1.18 的已核验源码上修改。构建只需 Python 3 标准库。运行离线测试还需 Node.js，已测试 Python 3.12 和 Node.js 24。无需安装 npm 依赖或配置 API 密钥。

## 从干净副本开始

在项目根目录执行以下命令。Windows 可将 `python3` 换为本机对应的 Python 3 启动命令。

~~~sh
python3 scripts/check.py
~~~

脚本依次检查源码语法、运行五个离线测试文件，并调用构建脚本。只需打包时可执行 `python3 scripts/build.py`。产物保存在 `dist/`。安装时请选择生成的 XPI。

构建脚本读取 `src/manifest.json` 中的版本号，按 `scripts/files.txt` 的顺序压缩。新增、删除或重命名源文件时同步更新清单。文件缺失、未列入清单、重复或存在符号链接时会停止。清单文件中的路径相对于 `src/`，因此 XPI 根目录直接包含 manifest.json。文档、测试、配置和 Git 元数据不进入安装包。

### 0.1.19 多语言构建

仅生成 `dist/paper-lens-0.1.19.xpi`，含 36 个源码文件和根目录的 LICENSE，共 37 项。SHA-256 为 `d9729eb4edbdbe9c3336e2da5782f80c5ce21571c03560055c16100f02cb0b57`。

- `src/content/core/messages.js` 保存语言本名、界面字符串、非中文指令模板和章节标题。中文原文是查找键。仅向 T 传入开发者定义的静态字符串，用户文本和模型输出单独转义。
- `core/i18n.js` 处理自动匹配、界面语言、内置任务的输出要求和笔记章节。写入 `zpaper.language` 后重绘表单和侧栏。内置按钮的默认值由当前语言生成，自定义值按原文保留。
- 新增语言时补齐所有查找键、六个标题和标注标题，在 `tests/languages.js` 更新语言数，并验证切换、重启及跨语言草稿。不得通过模型翻译设置页内容。

### 0.1.15 的历史校验基准

- 34 个文件，安装包 119,956 字节。
- SHA-256 为 `2c856a686672bd4b4bc78801a8112d289f9def1aa31cf77a8bf1503a6eaf0dc8`。
- 打包脚本固定文件次序、日期与压缩等级。若压缩库版本不同导致包摘要不同，请解压后逐文件核对内容，确认差异来源再安装。

## 从界面追踪到文件

| 位置 | 主要职责 |
| --- | --- |
| `src/manifest.json`、`src/bootstrap.js`、`src/prefs.js` | 插件标识、兼容范围、注册、启停和偏好默认值 |
| `src/content/main.js` | 加载模块、组装依赖、管理本机凭据、会话密钥与偏好 |
| `src/content/zotero/`、`src/content/preferences/` | 右侧栏、偏好面板与配置交互 |
| `src/content/ui/` | 按钮、右侧栏状态、任务、历史、渲染与笔记预览 |
| `src/content/compat/zotero.js` | PDF 读取与版本、阅读器定位、标注与子笔记保存 |
| `src/content/core/` | 文献标识、材料筛选、提示词、请求组装、结果校验、合并与会话记录 |
| `src/content/api/` | HTTPS 地址、模型发现、聊天补全、流式响应、超时和重试 |
| `src/locale/` | Zotero 宿主的面板标题及工具提示 |

## 改动时应保持的行为

1. **同篇、同一版本。** 记录身份包含文库、父条目、附件键及文件版本。提取、发送、重试、保存和回读时注意异步等待期间可能切换文献。回读时核对目标附件，不能把其他附件的页码套给当前文献。
2. **范围最小化。** 直接提问在 `ui/host.js` 组装问题与选文或正文。其他任务经 `scopes.js` 与 `request-builder.js` 选择材料。选区失效时不要自动改发全文。个人标注只在本地追加。新增入口需同时测试正常输入和禁止发送的输入。
3. **笔记写入。** 先检查父条目、目标笔记、删除状态、归属与用户手改。保存失败时保留草稿。不能把缓存中已经改变的文字当作数据库写入成功的证据。
4. **默认提示词。** 运行时从 `prompts.generated.js` 按任务标识取值，`prompts.js` 处理任务约束。六段默认文本可查阅[提示词文档](PROMPTS.md)。仅改 Markdown 不会改变插件。维护默认值时同步更新文本、长度、摘要及版本来源，运行测试，并分别验证默认按钮和本地自定义按钮。当前仓库不包含旧提示词生成器。
5. **升级与发布。** 延续同一插件 ID 才能覆盖升级。清单中的更新网址是占位符。构建、测试与 Git 提交都不产生发布版本。不要把凭据、真实文献、私有证书、调试日志或 Zotero 配置目录提交到仓库。

修改后按照[回归清单](TESTING.md)在独立测试文库验证。涉及数据写入的用例不要在日常文库中执行。

## 页面维护

中英文首页对应 README.md 和 README.en.md，教程对应 USER_GUIDE.md 和 ENGLISH.md。更新一个入口时同步核对另一个入口的版本、功能范围、截图和锚点。[版本说明](release/0.1.19.md)按仓库内预览编排。日后如获准公开发布，先将相对链接改为该版本可访问的固定链接，确认图片权限、安装包摘要和发布状态，再从无登录会话验证下载。不要在公开页面留下私有仓库地址或测试凭据。

| 参考项目 | 本项目采用的做法 |
| --- | --- |
| [Better Notes](https://github.com/windingwind/zotero-better-notes) | 把第一次操作和安装入口放在前面，补充 Firefox 保存 XPI 的方法 |
| [PDF Translate](https://github.com/windingwind/zotero-pdf-translate) · [版本页](https://github.com/windingwind/zotero-pdf-translate/releases) | 分开写设置、排错、版本变化和已知限制 |
| [Zotero Style](https://github.com/MuiseDestiny/zotero-style) | 首页保留简短入口，完整教程独立维护 |

截图均来自 Paper Lens 测试环境。截图只展示插件，使用空白 PDF。仓库内 packages/ 下的私有测试包须与构建产物逐字节核对。收款码仅存于 docs/support/，不得打入 XPI。反馈前请参阅[脱敏清单](FEEDBACK.md)。
