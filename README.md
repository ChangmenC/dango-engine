# 团子引擎 dango-engine

给 AI 用的网页 3D 工具，底层是 Three.js 和 Rapier 物理。你说想做什么，AI 用它来做；你不需要自己学。

两种用法：

- **做新游戏**：整个关卡是一个 `scene.json`。天气、夜景、霓虹灯、火焰、十种画风都是一行开关。做完 `dango pack` 打成一个网页文件，双击就能玩，手机也行。
- **改旧项目**：任何 Three.js 项目，`dango open` 之后 AI 能从画面上的东西直接找到源码那一行，改完自动对比前后画面。

## 安装

需要 Node.js 22.15 以上。两个包选一个：

| 包 | 适合谁 |
|---|---|
| `dango-engine` | 默认。只有 AI 用的部分 |
| `dango-engine-debug` | 你也想自己动手调：开发时按 F2 点东西、拖滑块。打包出来的正式版里没有它 |

`npm install -g <包文件>`，再运行一次 `npx playwright-core install chromium`（AI 看画面用的浏览器）。

然后对你的 AI 说：“用 dango 做，先看它的 AGENTS.md”。旧项目里运行一次 `dango install`，Claude Code 会自己认得它。
