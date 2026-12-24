<div align="center">

# PaperPonder

<picture>
  <source media="(max-width: 720px)" srcset="docs/brand/intro-zh-small.svg">
  <img src="docs/brand/intro-zh.svg" alt="一款为人文社科研究者设计的 Zotero AI 辅助阅读插件">
</picture>

**简体中文**　·　[English](README.en.md)

[功能特性](#features)　·　[三步安装](#install)　·　[自定义按钮](#custom)　·　[使用教程](docs/USER_GUIDE.md)　·　[贡献与支持](#support)

Zotero 10 / 11 桌面版　｜　8 种界面语言　｜　自备 API　｜　[MIT](LICENSE)

</div>

读一篇论文时，你可能想弄清楚三个问题。**作者在回应什么争论？用了哪些材料？这些材料能把结论推到哪一步？**

PaperPonder 把这些问题放进 Zotero 阅读器右侧栏。你可以选中难懂的段落直接提问，沿着论证回查原文，再把核对过的观点、引文和自己的批注存回文献，逐篇积累个人 AI 知识库的材料。

<p align="center">
<img src="docs/images/home-zh.png" width="360" alt="PaperPonder 白底首页，顶部是《孟子》寄语，中间为六个阅读工具，下方可直接提问">
</p>

<p align="center"><a href="https://github.com/Wangshuaiqi11/zotero-paperponder/releases/download/v0.1.20/paperponder-0.1.20.xpi"><strong>下载 PaperPonder 0.1.20（XPI）</strong></a>　·　<a href="https://github.com/Wangshuaiqi11/zotero-paperponder/releases/tag/v0.1.20">版本说明与校验</a></p>

<a id="features"></a>
## 功能特性

| 功能 | 设计目的 | 读完后可以带走什么 |
| --- | --- | --- |
| **快速导读** | 快速了解论文的研究问题，判断是否值得精读 | 问题的缘起、作者的主要回答和优先回读的位置 |
| **研究方法** | 理解作者怎样做研究，判断这种方法能否用于自己的课题 | 具体步骤、优缺点、适用范围和成立条件 |
| **研究逻辑** | 看清作者如何从提出问题走到结论，找到论证中可能缺失的一步 | 论点、依据、前提和可进一步检验的判断 |
| **资料提取** | 分清原始材料、他人转述和作者解释，为查证与写作保留出处 | 可筛选、复制、导出的史料、概念、引文和数据卡片 |
| **翻译** | 帮助理解外文术语、长句及文言文，保留对照原文的机会 | 选文与译文对照，或可单独复制的译文 |
| **生成文献笔记** | 用统一结构积累可复查、可复用的阅读记录，逐步建立个人 AI 知识库 | 六节可编辑笔记和本机追加的高亮、批注，可存为 Zotero 子笔记或导出 Markdown |

### 阅读中的三个常用操作

- **读到疑问，直接问。** 选中一句话，在下方提问框输入问题，按 Enter 发送，Shift + Enter 换行。没有选文时会附上可读全文。每次提问独立发送，上一条和下一条可以回看本篇的结果。
- **看到判断，回到原文。** 在「研究逻辑」中勾选一条判断，点「检验论证」，查看证据能支持到哪一步。能定位时点页码回读，引用前仍需核对印刷页码与上下文。
- **读完一篇，留下自己的判断。** 在笔记预览里补充质疑或后续查证计划，再点「保存为 Zotero 子笔记」。如果已有自己的 AI 知识库，可将核对过的 Markdown 导入支持该格式的工具。插件不会自动建立跨库索引。

<a id="install"></a>
## 安装与配置

### 第一步　安装 Zotero 桌面版

1. 打开 [Zotero 官方下载页](https://www.zotero.org/download/)，下载适合电脑系统的桌面客户端。浏览器里的 Zotero Connector 只在需要抓取网页文献时选装。
2. Windows 运行安装程序，macOS 打开 DMG 并将 Zotero 拖进「应用程序」，Linux 解压后进入程序目录运行 `./zotero`。
3. 启动 Zotero，打开「帮助 → 关于 Zotero」（macOS 在 Zotero 菜单中），确认主版本为 **10 或 11**。已安装兼容版本可直接进入第二步。

### 第二步　安装 PaperPonder

1. 点击[下载 XPI](https://github.com/Wangshuaiqi11/zotero-paperponder/releases/download/v0.1.20/paperponder-0.1.20.xpi)。也可以打开 [paperponder-0.1.20.xpi](packages/paperponder-0.1.20.xpi)，点击文件页右上方的下载图标 **Download raw file**。将文件保存到电脑，保留 `.xpi` 后缀，无需解压。
2. 在 Zotero 菜单打开「工具 → 插件」，把 XPI 拖进窗口。也可点击窗口右上角的齿轮，选择「从文件安装插件」，找到刚下载的文件。
3. 根据提示完成安装。检查列表中 **PaperPonder 0.1.20** 已启用，若提示重启就退出并重新打开 Zotero。
4. 双击文库中的 PDF，用 Zotero 内置阅读器打开。展开右侧栏，找到紫色书本图标和 **PaperPonder**。空文库可先[添加一篇带 PDF 的文献](docs/USER_GUIDE.md#first)。

### 第三步　输入 API 并测试

1. 向模型服务商获取 **HTTPS 基础地址、API 密钥、聊天模型名称**。选择兼容 OpenAI Chat Completions 的服务。插件不附带密钥或调用额度。
2. 点 PaperPonder 标题右侧的调节图标，进入「API 设置」。先填 API 地址，检查「密钥接收方」和路径。按服务商文档保留需要的 `/v1`，不追加 `/chat/completions`。截图中的示例域名不能用于连接。
3. 核对无误后，将密钥粘贴到「API 密钥」栏。等待模型列表加载，选中聊天模型。列表为空时点「刷新模型」，也可手动输入完整模型 ID。
4. 点「测试连接」，成功后点「保存设置」。个人电脑可勾选「在本机记住密钥」，下次在相同配置和地址下会自动读取。共用电脑请取消勾选再保存。
5. 返回阅读器，选中一小段允许发送的文字。确认输入框下显示「仅发送选文」，输入「请用一句话解释这段话的核心概念」，按 Enter。回答出现在侧栏，说明配置完成。

**发送前留意数据和费用。** 点击分析或发送问题会直接请求服务商，可能计费。提问和资料提取在有选文时使用选文，未选择时会发送可读全文。翻译仅发送选文。快速导读、研究方法、研究逻辑和生成文献笔记会读取可用全文。详见[数据与隐私](PRIVACY.md)。

<a id="custom"></a>
## 设置与自定义

| API 与语言 | 调整已有按钮 | 自主新建按钮 |
| :---: | :---: | :---: |
| ![语言选择、接口地址、模型和本机记忆](docs/images/settings-zh.png) | ![已有按钮的顺序、名称和提示词](docs/images/buttons-zh.png) | ![新增史料辨析按钮，选择发送范围并编写提示词](docs/images/custom-zh.png) |

- **更换首页工具。** 打开「设置 → 自定义按钮」，选中按钮后可以改名、上移、下移或移除。用「＋ 新增」补上自己常用的功能，最后点「保存按钮」。
- **自己写提示词。** 内置按钮可调整提示词，原有取材方式和结果格式会保留。需要完全自由的回答时，新建按钮，选择「仅选中文字」或「PDF 可读全文」。插件会自动附上材料，无需写变量。
- **随时恢复。** 当前修改未保存时点「撤销修改」。想重置内置提示词，点「恢复此按钮默认值」。移除的内置按钮可以从「加回默认按钮」找回。
- **切换语言。** 设置顶部可跟随 Zotero，或手动选择简体中文、英语、日语、韩语、西班牙语、法语、德语和巴西葡萄牙语。切换即时生效，自定义名称和提示词保留原文。

**试做一个「史料辨析」按钮。** 点「＋ 新增」，输入名称，选择「仅选中文字」，把下面这句话粘贴进提示词并保存。之后选中一段引文，点击新按钮即可。

> 仅依据选文，分列史料原文、作者的解释和待核实之处。引文保留原字句，缺少依据时写明“选文未说明”。

[详细使用教程](docs/USER_GUIDE.md) · [常见问题](docs/USER_GUIDE.md#faq) · [内置提示词](docs/PROMPTS.md) · [测试范围](docs/TESTING.md) · [更新记录](CHANGELOG.md)

<a id="support"></a>
## 贡献与支持

欢迎在 Issues 里提出阅读需求、报告问题，也欢迎通过 Pull Request 改进翻译、文档和代码。[反馈模板](docs/FEEDBACK.md) · [开发与测试](docs/DEVELOPMENT.md)

**如果觉得有用，请给个 ⭐ Star 支持一下！**

也可以用支付宝自愿打赏，支持 PaperPonder 后续维护。打赏与插件功能、模型服务费用相互独立。

<p align="center"><img src="docs/support/alipay.webp" width="260" alt="支持 PaperPonder 的支付宝收款码"></p>

## 许可证

项目代码采用 [MIT License](LICENSE)。
