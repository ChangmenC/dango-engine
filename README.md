<h1 align="center">🍡 团子引擎 · Dango Engine</h1>

<p align="center">
  <strong>Three.js 是给人手写图形代码设计的，团子是给 AI 时代重铸的 3D 网页游戏底座。</strong><br>
  深度整合 Three.js（WebGPU）、Rapier 物理与 AI 试玩验证闭环——写得更短、跑得更快、改完验通再交付。
</p>

<p align="center">
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-ec7894" alt="MIT"></a>
  <img src="https://img.shields.io/badge/Node.js-%E2%89%A522.15-699948" alt="Node.js 22.15+">
  <img src="https://img.shields.io/badge/Three.js-WebGPU-332848" alt="Three.js WebGPU">
  <img src="https://img.shields.io/badge/physics-Rapier-c99554" alt="Rapier">
  <img src="https://img.shields.io/badge/CLI-%2B%20MCP-437995" alt="CLI + MCP">
</p>

<p align="center">
  中文 · <a href="README.en.md">English</a> · <a href="#为什么是团子">为什么是团子</a> · <a href="#核心能力">核心能力</a> · <a href="#对比">实测数据</a> · <a href="#上手">快速上手</a> · <a href="#亲手试错">试玩闭环</a> · <a href="#示例">可玩示例</a> · <a href="#发展路线">发展路线</a>
</p>

[![团子引擎渲染的湖边小屋，夕阳映在码头和水面上](docs/media/cabin-lake.png)](docs/media/cabin-dock.png)

<p align="center">
  <sub><b>湖边小屋</b> · 团子引擎 + 自定义 Three.js 画质展示（不计入下方四款效率合计） · <a href="docs/media/cabin-dock.png">走近码头</a> · <a href="docs/media/cabin-comparison.jpg">同一句需求的两种画质</a></sub>
</p>

| 开发省 Token | 开发提速 | 渲染减负（WebGPU） | 重复物体帧率（1080p） |
| :---: | :---: | :---: | :---: |
| **−30% Token** | **−55% 耗时** | **4,007 → 369 绘制/帧** | **104 → 264 FPS** |
| 四款游戏合计（跳台单项 **−42%**） | 四款合计 50m → 23m（跳台 **−81%**） | 同集市自动合批+录制，**45 → 8.3 ms** | 5,000 重复方块，**2.54× 帧率** |

<p align="center">
  <sub>完整对照数据、测试条件、重测说明与慢下来的反例见 <a href="docs/benchmarks.md">实测报告</a>、<a href="showcase/usage.json">原始记录</a> 与 <a href="性能体检.md">性能体检</a>。</sub>
</p>

---

## 为什么是团子

过去十几年，在浏览器里写 3D 几乎默认用 Three.js。但它诞生在“人类逐行手写图形代码”的时代，并不是为 AI 写的。今天，就像构建工具、编辑器和运行时都在被 Rust 用新一代效率思路重铸一样，**当写游戏代码的主力换成 AI，网页 3D 也需要一套真正适配 AI 的底座**。

让 AI 直接手搓原生 Three.js 做游戏，几乎躲不开一连串隐性消耗：
- 光搭相机、灯光、碰撞、角色控制和 UI 就要吐几千行样板，Token 烧飞了玩法还没开始；
- 换个对话窗口就失忆，重新通读整个项目又是一轮上下文爆炸；
- AI 看不见自己画出的 3D 画面，也玩不了自己写的关卡，改一处经常把别处改坏；
- 物体一多就掉帧，每次刷怪、切画风都卡顿，打包发出去还可能双击黑屏。

重造 Three.js 生态没必要也不划算。**团子的做法很直接：站在 Three.js + WebGPU + Rapier 的肩膀上，把做 3D 网页游戏必需的模块整合在一起，把底层渲染与物理性能啃下来，再专门为 AI 补齐“查用法 → 写场景 → 试玩诊断 → 精准改值 → 断网验包”的完整闭环。**

---

## 一眼看实机

![团子引擎多游戏实机合集](docs/media/hero.webp)

<p align="center"><sub>多款实机运行画面：地形光照、赛车物理、角色动作与材质表现</sub></p>

![同一段跑动中的天气和画风变化](docs/media/journey.webp)

<p align="center"><sub><a href="showcase/ours/journey">一路换世界</a>：同一个角色在跑动中实时切换天气与艺术画风（卡通、水墨、像素、赛博等）</sub></p>

![F2 调整效果演示](docs/media/tune.webp)

<p align="center"><sub>开发版按 <code>F2</code> 现场拖滑块调天空、天气、画风与物体参数，确认后精准写回 <code>scene.json</code>（导出游戏自动剔除调试面板）</sub></p>

---

## 核心能力

### 1. 开箱即用的整合底座，不锁死原生 Three.js

| 维度 | 团子整合了什么 |
| :--- | :--- |
| **渲染与物理** | Three.js **WebGPU 优先**（无 WebGPU 自动回落 WebGL2）+ **确定性 Rapier 3D 物理**（Node 无头试玩与浏览器逐位一致） |
| **三层自由度** | 几十行 `scene.json` 就能出完整 3D 关卡；自定义玩法写 `logic.js`；想手写 Three.js 场景或 TSL 后处理随时进 `view.js` |
| **开箱游戏系统** | 24 种程序材质 `finish`、20 种表面 `skin`、天气与 10 种画风、大地形与无尽公路/河流（`land`/`endless`）、带悬挂与漂移的赛车（`cars`）、200 人同房权威联机（`host`）、自动骨骼重定向与布娃娃、贴花 `sim.mark`、关节与钩索、对话/商店/背包/任务/手柄与触屏 UI、Blender 导入与光照烘焙（`import`/`bake`） |
| **老项目无缝接入** | 已有 Three.js 项目不用推倒重来：`import { surface, batch, mirror } from 'dango-engine/parts'` 直接复用材质、自动合批和真实反射；`dango open` + `dango find "at 0.4 0.6"` 直接从画面点中物体反查源码 |

### 2. 不止做 AI 壳子：底层真啃下来的性能优化

Three.js 原生不会替你自动合并重复物体、录制静态场景或预编译动态实体，团子把这些全做进了底层：

| 实测场景 | 优化前 / 常规写法 | 团子引擎 | 怎么做到的 |
| :--- | ---: | ---: | :--- |
| **集市 720p（WebGPU, 4070 Ti）** | 4,007 次绘制 · 45 ms/帧 | **369 次绘制 · 8.3 ms/帧** | 自动合批 + WebGPU 静态录制整批重放（99.99% 像素一致） |
| **5,000 个重复方块（1080p）** | 104 FPS | **264 FPS（2.54×）** | 同类几何自动实例合批（`test/many.test.js` 防回归锁死） |
| **同一 `.glb` 模型放 100 份** | 1,882 次绘制 · 加载 3.5 s | **81 次绘制 · 加载 0.7 s** | 模型只读一次 + 同部件自动合批（CPU `14.7 → 1.3 ms`） |
| **300 个尖刺 / 150 团火** | 19 FPS / 129 FPS（载 35.5 s） | **299 FPS / 300 FPS（载 0.9 s）** | 特效粒子与重复物合并单次绘制 |
| **1,600 米大世界（1.5 万树石）** | 3,165 万三角形 · 物理 1.26 ms | **224 万三角形 · 物理 0.19 ms** | 视锥裁剪 + 远景简化替身 + 增量物理同步 |
| **运行时轮番刷 12 种新物体** | 最慢帧 267 ms（WebGL 1,117 ms） | **27 ms（WebGL 30 ms）** | 启动预读规则预编译着色器 + 后台无缝准备 |
| **200 盏实时照明光源** | 传统仅最近 12 盏生效 | **200 盏全亮仅增 ~0.3 ms/帧** | 桌面端多光源剔除（移动端按需降级） |

### 3. 替 AI 填平的那些隐性大坑

做 AI 游戏开发，最费时间的往往不是写第一版，而是改 Bug 和验收。团子把常见隐性坑逐一做成了工具命令（CLI 与 MCP 通用）：

| AI 开发中常踩的隐性坑 | 团子怎么解决 |
| :--- | :--- |
| **换窗口失忆，动不动通读整个引擎爆上下文** | `dango summary scene.json` 控长交接摘要；`dango how <主题>` 按需只回相关几行（含 51 张中英材质短卡，引擎没有的功能直说并给最近替代方案） |
| **写完盲改，根本不知道为什么赢不了** | `dango test` 无头跑物理，失败精准报出事件、对象 ID 和物理差值（例如金币在 `y=6`，角色跳跃极限约 `3.64`）；`dango roam` 让机器人自己逛图找死坑和够不到的道具 |
| **改一个数值顺手覆盖了别人刚调好的参数** | `dango patch scene.json c2.at.1 0.7 --was 6` 带乐观锁单点改值，旧值不符直接拒改，随时 `--undo` 撤回 |
| **Node 和浏览器算得不一样，修完偷偷回归** | 对齐两端的数学与物理确定性；`play --record` + `replay` 逐帧核对，篡改或漂移直接指出首个分叉帧 |
| **本地能跑，发给用户双击黑屏或按键失灵** | `dango pack scene.json game.html --verify` 真正起一个断网浏览器，实测启动、真实按键改变状态、`R` 重开和获胜路线，全过才产出**双击即玩的单文件 HTML** |
| **材质字段冲突被静默忽略、烘焙半途弄脏场景** | `dango check` 直接拦截冲突组合并给正确写法；`dango bake` 原子提交（全成或零改动）；`dango serve scene.json --watch` 保存即热更新 |

---

## 对比

### 开发效率：同一份跳台需求，AI 直接写 Three.js vs 使用团子

| AI 直接写 Three.js | AI 使用团子引擎 |
| :---: | :---: |
| ![直接写的跳台](docs/media/platform-three.png) | ![团子跳台](docs/media/platform-dango.png) |
| 25 次工具调用 · 49,277 字节 · 11 分 54 秒 | **14 次工具调用 · 1,997 字节（−96%）· 2 分 15 秒（−81%）** |

在积木、跳台、小岛、守住庭院四款游戏对照中，使用团子合计 **Token 少 30%（452,520 → 317,930）、制作耗时少 55%（3,026 → 1,375 秒）、游戏侧产物字节少 85%**；跳台单项最高省 **42% Token**（含重测及更复杂玩法如庭院的完整数据，见 [四组画面与原始数据](docs/benchmarks.md)）。

### 渲染性能：同一个集市，自动合批与静态录制关闭 vs 开启

| 关闭合批与录制 | 开启合批与录制（团子默认） |
| :---: | :---: |
| [![关闭合批的集市](docs/media/market-each.png)](docs/media/market-each.png) | [![开启合批的集市](docs/media/market-dango.png)](docs/media/market-dango.png) |
| 4,007 次绘制 · 45 ms/帧 | **369 次绘制（−91%）· 8.3 ms/帧（−82%）** |

WebGPU、720p、RTX 4070 Ti 同渲染器交替三次中位数，静帧 RGB 像素 99.99% 一致。更多帧率、慢电脑与功能开销拆解见 [性能体检](性能体检.md)。

---

## 上手

### 方式一：直接交给你的 AI（Claude Code / Cursor / Codex 等）

把下面这段直接复制发给能执行终端命令的 AI，把第一句换成你想做的游戏点子就行：

> 用团子引擎（https://github.com/ChangmenC/dango-engine ）做一个夜间跑酷 3D 游戏：吃齐两枚金币再冲线。请先检查 Node.js ≥22.15 并征得我同意后安装 `npm install -g github:ChangmenC/dango-engine`，在新目录运行 `dango doctor --quick`、`dango init --dry` 确认后执行 `dango init` 和 `dango start`，按需用 `dango how` 查写法。写好后自己试玩并保留获胜测试，修掉报错，最后交给我截图和通过 `dango pack scene.json game.html --verify` 的单文件 HTML。

### 方式二：自己 30 秒装好

需要 Git 与 Node.js ≥22.15：

```sh
npm install -g github:ChangmenC/dango-engine
mkdir my-game
cd my-game
dango doctor --quick
dango init --dry
dango init
dango start
```

<details>
<summary><b>展开查看：MCP 接入细节、撤销方式与老 Three.js 项目接入</b></summary>

- `dango init` 只写入当前项目目录的 `.mcp.json`、AI 技能与 `AGENTS.md` 提示，不满意随时 `dango init --undo` 原样还原；不接 MCP 也能全程走 CLI。
- 无头逻辑测试不依赖浏览器；截图和 `pack --verify` 需要本机浏览器与图形支持（缺环境运行 `dango doctor` 看指引）；Blender 仅模型导入与烘焙需要。
- **接手已有 Three.js 项目**：在项目目录运行 `dango guide`、`dango open index.html`，即可用 `dango find "at 0.4 0.6"` 从画面坐标反查源码，详见 [THREE.md](THREE.md)。
- **源码版 vs 安装包**：[完整仓库](https://github.com/ChangmenC/dango-engine)包含展示台与基准素材；普通安装包只含运行时与随包手册；需要 `F2` 调参面板请用源码版或 Release 里的 `dango-engine-debug` 包。
</details>

---

## 亲手试错

30 秒体验一次团子的“诊断 → 安全改值 → 断网验包”闭环。新建 `scene.json`：

```json
{
  "win": "goal+all-coins",
  "sky": "night",
  "player": {"at": [0, 0, 0]},
  "things": [
    {"id": "floor", "box": [40, 1, 12], "at": [12, -0.5, 0]},
    {"id": "c1", "kind": "coin", "at": [4, 0.7, 0]},
    {"id": "c2", "kind": "coin", "at": [9, 0.7, 0]},
    {"id": "end", "kind": "goal", "at": [16, 1, 0]}
  ]
}
```

先存一条能赢的测试（`scene.test.txt`），再故意把第二枚金币抬到 6 米高：

```sh
dango check scene.json
dango test scene.json "run: right 200 => won" --keep
dango patch scene.json c2.at.1 6 --was 0.7
dango test scene.json
```

不用猜哪里坏了，引擎直接精确指出对象 ID 和跳跃极限（退出码 1）：

```text
FAIL run: won  but won = false
     frame 200, playing, feet [19.55, 0.01, 0], last: 1 landed floor; 39 coin c1; 158 goal-locked end
     coins 1/2, not taken: c2 at [9, 6, 0] (out of reach: the floor under it is at y 0, a jump reaches about y 3.64)
```

把金币放回 0.7 米，原测试立刻通过，再交给 `pack --verify` 在断网浏览器里复跑这份保留的 `scene.test.txt` 并交付单文件 `game.html`：

```sh
dango patch scene.json c2.at.1 0.7 --was 6
dango test scene.json
dango pack scene.json game.html --verify
```

---

## 示例

克隆仓库一键启动交互式展示台，一套按键即可同时对比试玩多组实机场景：

```sh
git clone https://github.com/ChangmenC/dango-engine.git
cd dango-engine
npm ci
npm run showcase
```

| [山谷](showcase/ours/valley) · 大地形与光照 | [赛车](showcase/ours/race) · 悬挂操控与镜头 |
| :---: | :---: |
| ![山谷](docs/media/valley.jpg) | ![赛车](docs/media/race.jpg) |
| [角色](showcase/ours/figures) · 骨骼动作与造型 | [材质棚](showcase/ours/studio) · 24 种程序材质 |
| ![角色](docs/media/figures.jpg) | ![材质](docs/media/materials.jpg) |

### 速查文档

| 想做什么 | 入口 |
| :--- | :--- |
| 场景与核心玩法 | [一页手册](AGENTS.md) · `dango summary scene.json` · `dango how rain` |
| 截屏与逐帧回放 | `dango shot scene.json preview.png "right 30"` · `dango play scene.json "right 200" --record run.json` · `dango replay run.json` |
| 自定义规则与原生 Three.js | [进阶手册](MORE.md) · `logic.js` / `view.js` · [Three.js 接手指南](THREE.md) |
| 画风、地形、车辆与常见问答 | [天气与画风](MOOD.md) · [大地形](LAND.md) · [赛车](CARS.md) · [主题索引](HOW.md) |

---

## 发展路线

团子会持续迭代，核心目标始终只有一个：**让 AI 不只是“写得出”3D 网页游戏，而是能独立把一个游戏打磨到真正好玩、跑得稳、交付零意外。**

| 阶段 | 重点投入方向 | 目标效果 |
| :--- | :--- | :--- |
| **近期 · 自主探坑与交接** | 降低多轮接手成本，补强 `dango how` 与 AI 自主找 Bug 能力 | 换个 AI 靠极短摘要就能接手；自动变换跳跃时机、拾取顺序与重开点，把偶发卡关压缩成最短可复跑测试 |
| **近期 · 跨平台与真机性能** | 补齐 macOS / Linux / 移动真机实测与首屏提速 | 公开真机首次可操作时间与最慢帧数据，对比直接写、手优 Three.js 与团子，针对性削掉慢启动与首帧卡顿 |
| **下一步 · 美术预设与增量烘焙** | 材质挑选试错成本高、改一盏灯需整场重烘 | 同镜头快速预览材质预设；只增量重烘受影响的资产；按实测数据决定着色器预编译策略 |
| **长期 · 可复用高质量场景件** | 搭街道、建筑、关卡交互件费工且镜头易穿墙 | 沉淀自带碰撞、光影与通路自检的门窗/路灯/交互预制件；用统一输入回放评估坡道手感、落地与镜头遮挡 |

> 当前优先验证桌面端 Windows + Chromium 环境，移动端真机、macOS/Linux 与多客户端 MCP 体验正按上述路线持续推进。路线按实测与社区反馈调整，不写死日期——欢迎带着你的游戏场景或复现问题来 [提 Issue](https://github.com/ChangmenC/dango-engine/issues/new/choose) 一起决定下一批先做什么。

[贡献指南](CONTRIBUTING.md) · [更新记录](CHANGELOG.md) · [MIT 许可](LICENSE)

感谢 [Three.js](https://threejs.org)、[Rapier](https://rapier.rs) 与 [Playwright](https://playwright.dev)。
