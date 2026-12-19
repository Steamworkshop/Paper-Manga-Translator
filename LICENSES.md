# 纸上 · 许可与分发说明

核查版本见 [模型清单](models.json)，每个下载地址固定到发布者提交，完整性以 SHA-256 校验。这里记录发布者声明和当前分发选择，不替代对代码来源及权属的确认。

| 组件 | 发布者声明 | 本版处理 |
|---|---|---|
| [LinguaGacha](https://github.com/neavo/LinguaGacha/tree/d26a368653635c126a2fae2f7c68d30e88a1ef88) | 此提交未找到明确的仓库许可证 | 不附带，不依赖，不安装。若移植其代码或素材，先向权利人确认 |
| [Kellenok/PP-OCRv6_manga](https://huggingface.co/Kellenok/PP-OCRv6_manga/tree/d65838996a00ef6b1c73ca3a700d7a8c5fbbef8a) | Apache-2.0 | 下载检测、识别、字典三个文件 |
| [neavo/LGTextMask-ONNX](https://huggingface.co/neavo/LGTextMask-ONNX/blob/c70db9e3b6cb457b87e9fbe9e25aa95903ad0f90/LICENSE) | Apache-2.0 | 下载文字掩膜模型 |
| [neavo/LGLaMa-ONNX](https://huggingface.co/neavo/LGLaMa-ONNX/tree/97975125bb845c568bddac5b1a6e4a390f6c0094) | 模型卡注明沿用 [AnimeMangaInpainting](https://huggingface.co/dreMaz/AnimeMangaInpainting) 的 MIT | 下载背景修复模型，若另行镜像请核实并保留上游版权和许可全文 |
| [HauhauCS Q4_K_M](https://huggingface.co/HauhauCS/Qwen3.5-4B-Uncensored-HauhauCS-Aggressive/tree/c09cdbcdb1fefad6d335809d445621b5f5ba0c6e) | 发布者与 [Qwen3.5-4B](https://huggingface.co/Qwen/Qwen3.5-4B) 均标注 Apache-2.0 | 下载第三方改版 GGUF，两个翻译预设共用 |

## 发布边界

- 纸上原创代码和界面按 [MIT](LICENSE) 发布。此授权不涵盖 LinguaGacha 代码、第三方模型或用户数据。
- 模型发布者未要求逐个登录或亲自下载。安装器向原站请求文件。若今后改为内置权重，按 [Apache 2.0 第 4 条](https://www.apache.org/licenses/LICENSE-2.0) 附全文、保留适用声明及 NOTICE、注明修改，按 [MIT](https://opensource.org/license/mit) 保留版权与许可声明。不要把模型换成纸上的许可证。
- 只分发未装配的 ZIP。Node.js、Electron、Python、npm 包及 Python wheels 由接收者电脑获取，保留各自许可。版本及来源见 setup.cjs、纸上.cmd、wheels.json、package-lock.json。依赖包含 LGPL 组件，另打离线整包前请核查动态库、源码提供及第三方通知义务。
- 不要上传已安装目录、个人漫画、翻译缓存、输出、日志或记忆库。对输入和成品的使用权需另行确认。
