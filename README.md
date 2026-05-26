# CodeBurn Visualization for Codex

一个面向 Windows 的 CodeBurn 可视化启动器，用来查看 OpenAI Codex 的 token 消耗、花费、每日趋势和项目分布。

<img width="1212" height="893" alt="屏幕截图 2026-05-26 143706" src="https://github.com/user-attachments/assets/4460f016-890b-4ecb-b506-1805ce6da82c" />


本项目基于 [getagentseal/codeburn](https://github.com/getagentseal/codeburn)，保留 CodeBurn CLI 的统计能力，并额外加入：

- Windows 双击启动器：`codex-usage.vbs`
- 本地 HTML dashboard：`windows-dashboard/`
- 简体中文界面：`<html lang="zh-CN">`
- Codex 专用数据源：`codeburn --provider codex --format json`

## 功能

- 查看今天、7 天、30 天、本月、全部周期的 Codex token 消耗。
- 查看当前筛选周期的调用次数、缓存命中率和 Token 构成。
- 在多日周期中查看每日消耗柱状图，鼠标悬浮可查看当天花费和 token 数。
- 点击每日消耗中的某一柱，切换到该日期的单日仪表盘视图。
- 在周期栏显示当前选中的日期，并在单日视图中展示对应日期的开销、调用次数、Token 总量和缓存命中率。
- 查看项目分布和模型分布，其中项目分布仅显示前 5 个条目，项目名显示路径末端文件夹名。
- 启动时隐藏命令行窗口，只打开稳定存在的可视化网页窗口。

## 环境要求

- Windows 10/11
- Node.js 22.13 或更高版本
- 已存在 Codex 本地使用记录

## 安装

```powershell
npm install
```

## 使用方式

### 双击启动

双击项目根目录中的：

```text
codex-usage.vbs
```

它会在后台启动本地服务，并打开：

```text
http://127.0.0.1:32107/
```

### 短命令启动

```powershell
.\codex-usage.cmd
```

如果服务已经在运行，启动器会直接打开 dashboard。

## 项目结构

```text
.
├─ codex-usage.cmd              # Windows 启动脚本
├─ codex-usage.vbs              # 隐藏命令行窗口的双击启动器
├─ windows-dashboard/
│  ├─ server.mjs                # 本地 HTTP 服务和 CodeBurn JSON 数据适配
│  └─ public/
│     ├─ index.html             # 简体中文 HTML 页面
│     ├─ app.js                 # dashboard 交互逻辑
│     └─ styles.css             # 可视化样式
├─ src/                         # CodeBurn CLI 源码
└─ package.json
```

## 数据来源

dashboard 后端会调用本仓库内的 CodeBurn CLI：

```powershell
node node_modules/tsx/dist/cli.mjs src/cli.ts report --provider codex --format json
node node_modules/tsx/dist/cli.mjs src/cli.ts status --provider codex --format json
```

本项目不会上传或同步本地 Codex 记录；所有统计都在本机读取和展示。

## 当前界面说明

- “今天”视图不显示每日消耗柱状图。
- 通过柱状图进入的选中日期视图同样不显示每日消耗柱状图，而是直接展示该日期的仪表盘数据。
- “工具使用”和“最高花费会话”板块已从当前 dashboard 版本中移除。

## 注意事项

- 花费金额使用 CodeBurn 返回的美元成本，不做人民币换算。
- 如果页面无数据，请先确认本机已有 Codex 使用记录，并在终端运行 `npm install`。
- 如果端口 `32107` 被占用，可以修改 `codex-usage.cmd` 和 `windows-dashboard/server.mjs` 中的端口。

## License

MIT. Upstream CodeBurn copyright belongs to AgentSeal and contributors.
