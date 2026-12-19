# 纸上 · 离线漫画翻译

把一整话日文漫画拖进窗口，得到保留原目录结构的简中 PNG。纸上在 Windows 本机完成日文识别、对白翻译、消字和嵌字。模型和依赖装好后无需翻译 API 或账号。原图保持不变。

![纸上工作台](preview.png)

**[下载 Windows x64 一键装配包](https://github.com/Steamworkshop/Paper-Manga-Translator/releases/latest/download/Paper-Windows-x64.zip)** · [发行记录](https://github.com/Steamworkshop/Paper-Manga-Translator/releases) · [MIT 许可](LICENSE)

## Windows 一键装配

1. 在 Windows 10/11 x64 将 ZIP 完整解压到可写的短路径，例如 D:\Paper，建议预留 10 GB 空间。
2. 双击 **纸上.cmd**。首次启动需要访问 Node.js、Python、GitHub、PyPI、npm 和 Hugging Face。会自动安装私有运行环境、下载六个文件并校验，模型和字典共约 2.83 GB。无需预装开发环境或管理员权限。
3. 窗口打开后拖入自有漫画文件夹，在原文件夹旁的「· 简中」目录查看 PNG。先试一页并查看待检查项。重复处理会覆盖同版同名成品。此后仍双击同一个文件，可离线启动。

### 连接或启动失败

- 下载中断后关闭安装窗口再双击。可恢复的分段文件会续传。若原站无法访问，可从 [固定版本清单](models.json) 对应 url 另行取得文件，按 name 保存到 models 目录后重试。请勿随意改名替换其他权重。
- 若提示校验失败，请把提示中的文件移出目录后重试。若提示缺少 VCRUNTIME 或 MSVCP 组件，请安装 [微软 x64 运行库](https://aka.ms/vs/17/release/vc_redist.x64.exe)。
- 在文件夹地址栏输入 cmd 打开命令提示符。运行 纸上.cmd --check 复查模型及窗口，或在关闭程序后运行 纸上.cmd --repair 重新装配。显存不足时先执行 set PAPER_CPU=1 再启动。
- 程序和模型在当前目录，个人设置与翻译记忆位于 %APPDATA%\PaperCommunity。成品目录的 .paper-cache 包含原文和排版。不要把已装配目录当作发布包。

## 哪些人用得上

- **希望本地处理的读者**可以导入 JPG、PNG、静态 WebP 或文件夹，先读初稿，再集中看「待检查」和「失败」页。
- **校对和嵌字人员**可以先选「只译正文」，尽量保留拟声词和装饰字。使用同页或相邻页已有对白帮助判断省略句。确认过的译文可以复用，手工校对稿优先。
- **想调试对白风格的开发者**可以用试译面板比较同一句话。保真版和强势版共用一份 Qwen3.5 4B 权重，分别保存设置、分别输出。两版可能相同。

目前聚焦日语到简中。手写字、密集小字、讽刺语气和复杂背景都可能出错。需要直接编辑 .lg 工程、多语言项目管理或免配置安装的用户，请先看下方限制。

## 与 LinguaGacha 的关系

这是独立运行的社区工具，拥有自己的 Electron 主进程、窗口、任务队列和设置。无需覆盖 [LinguaGacha](https://github.com/neavo/LinguaGacha) 的安装目录。不能直接读写 .lg 或同步项目状态。已有兼容 JSON 时可尝试单页转换，先备份同名文件。

~~~powershell
node batch.cjs --import book.json scan.json 01.webp.ocr.json pageId
~~~

将 pageId 换成实际页面 ID。book.pages[].regions[] 需有 regionId 和 box，scan.pages[].records[] 需有 regionId 和 message，可带 translation。把生成的文件放在 01.webp 旁再导入。未验证所有上游版本的导出格式。

## 许可与模型来源

纸上原创代码和界面采用 [MIT 许可证](LICENSE)。第三方模型、依赖及运行时各自适用原许可，详见 [许可与分发说明](LICENSES.md)。

本项目独立维护，与 LinguaGacha 无官方隶属关系。默认下载第三方 Qwen3.5 4B Uncensored 量化模型，部分提示词及测试示例含粗口或成人用语。请只处理有权使用的内容。
