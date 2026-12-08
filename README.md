# WeChat 4.x Local Export（独立命令行版）

> 在 Windows 本机读取并导出微信 4.x 聊天记录为 HTML / CSV / TXT。
> 纯本地处理，无网络上传。无需安装 DSH / DeepSeek Harness 客户端。

## 这是什么

本项目基于 [`qiuleec/DSH-wechat-export`](https://github.com/qiuleec/DSH-wechat-export)（MIT）改造，
把原本依赖 DeepSeek Harness 桌面客户端的插件核心库拆出来，做成**可直接用 Node.js 命令行驱动**的独立版本。

上游插件本身是为 DSH 侧边栏面板设计的；本仓库保留了它的全部核心库
（SQLCipher 4 解密、会话解析、消息渲染、导出、增量水位），新增了一个通用 CLI 入口，
并把状态目录从 `~/.dsh/` 解耦为可配置的 `~/.wechat4-export/`。

### 为什么需要「捕获密钥」

微信 4.x 用 SQLCipher 4 加密本地数据库（4096 字节页 / 80 字节保留区 / PBKDF2-HMAC-SHA512 256000 次迭代）。
**4.1.12 之后明文密钥不再常驻进程内存**，事后内存扫描基本失效。

唯一可靠的办法是在**登录那一瞬间**挂钩 `SetDBKey` 拿到密钥。本项目随附的 `bin/wx_key.dll`
就是干这个的：脚本拉起微信 → 挂载钩子 → 你在手机确认登录 → 密钥落盘本机，之后长期复用（换账号才需重新捕获）。

## 环境要求

| 项目 | 要求 |
|---|---|
| 系统 | Windows 10/11 x64 |
| 微信 | 桌面版 4.x（已在 4.2.1.11 上验证） |
| Node | 22.5+（需要 `node:sqlite` 与 `zstdDecompressSync`，运行会提示实验特性警告，正常） |

## 安装

```bash
npm install          # 只装一个依赖：koffi（FFI，用来加载 wx_key.dll）
```

## 快速开始

### 1. 配置（一次性）

```bash
node wechat-cli.mjs config \
  --exe "C:\Program Files\Tencent\Weixin\Weixin.exe" \
  --data "D:\Documents\xwechat_files" \
  --out "D:\微信导出"
```

也可用环境变量替代参数：`WECHAT_EXE` / `WECHAT_DATA_ROOT` / `WECHAT_ACCOUNT_DIR` / `WECHAT_OUT_DIR`。
`--data` 是包含 `<账号目录>\db_storage` 的那一层；账号目录可省略，捕获密钥后会自动匹配。

### 2. 捕获密钥（一次性）

**先完全退出微信**（托盘图标右键退出，任务管理器确认无 `Weixin.exe` 进程），然后：

```bash
node wechat-cli.mjs capture
```

脚本会拉起微信并挂上钩子，按提示在手机确认登录。密钥一出现就写入
`~/.wechat4-export/key.txt`（权限 0600），不上传、不联网。

> 捕获脚本**不会**替你结束微信进程，也不接受"微信还开着"的状态——这是刻意的安全边界。

### 3. 查看 / 导出

```bash
node wechat-cli.mjs env                    # 环境自检：账号、密钥、DLL、微信路径
node wechat-cli.mjs list                   # 列出所有会话（群聊带 @chatroom 后缀）
node wechat-cli.mjs read <wxid> 200        # 预览某会话最近 200 条
node wechat-cli.mjs export <wxid>          # 导出 HTML/CSV/TXT/JSON
node wechat-cli.mjs daily <wxid>           # 增量导出（只导上次之后的新消息）
```

### 4. 每日自动总结

`daily <wxid>` 每次只导出增量消息并推进水位，很适合挂定时任务：

```bash
# 每天早 8 点跑增量导出，再交给你的 AI/脚本总结
node wechat-cli.mjs daily <你的群 wxid>
```

## 输出格式

每次导出在 `<outDir>/<YYYY-MM-DD>/` 下生成：

- `*.html` —— 按天分组的左右气泡时间线，可离线打开
- `*.csv` —— UTF-8 BOM，Excel 直开
- `*.txt` —— 制表符分隔，便于 grep
- `微信聊天记录-*.json` —— 汇总，便于交给 AI 分析

图片、语音、视频等媒体**只显示为占位符**（如 `[图片]`），不会复制媒体文件。

## 隐私与边界

- 全部处理在本机完成，仓库无任何网络请求代码
- 密钥单独存放，不进 git、不进设置文件
- 只能读取你自己登录的账号，且需要你在手机确认一次登录
- 请只导出你自己的记录，遵守当地法律与他人隐私

## 许可与署名

- 本项目改造部分：**MIT**
- 上游插件 `qiuleec/DSH-wechat-export`：**MIT**，见 [LICENSE](LICENSE)；上游完整说明见 [UPSTREAM-README.md](UPSTREAM-README.md)
- `bin/wx_key.dll`：来自 [Ray0612/WeChat-Export-Tool](https://github.com/Ray0612/WeChat-Export-Tool) v1.2.0，
  作者 Ray0612，按 **CC BY 4.0** 分发（非 MIT 覆盖）
- 上游另参考 `wechat-chat-export-general` v1.2.1（作者 Lee，CC BY 4.0）的技术说明

## 已知限制

- 密钥捕获只在登录瞬间可用；微信升级后若机制变化可能失效，需重新捕获
- macOS / Linux 无法使用密钥捕获（`wx_key.dll` 是 Windows x64 原生组件）
- 图片/卡片内容不可读（导出为占位符），如需识别需另接 OCR
