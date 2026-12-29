<h1 align="center">🍡 团子引擎 · Dango Engine</h1>
<p align="center"><strong>让 AI 自己玩一遍它写的 3D 游戏。</strong><br>
从“为什么赢不了”到“修好了，浏览器里也能赢”。</p>
<p align="center">中文　·　<a href="README.en.md">English</a>　·　<a href="#上手">交给 AI</a>　·　<a href="#亲手试错">复现一次失败</a>　·　<a href="#对比">实测对比</a>　·　<a href="#示例">可玩示例</a>　·　<a href="#发展路线">发展路线</a></p>

<p align="center">
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-ec7894" alt="MIT"></a>
  <img src="https://img.shields.io/badge/Node.js-%E2%89%A522.15-699948" alt="Node.js 22.15+">
  <img src="https://img.shields.io/badge/Three.js-WebGPU-332848" alt="Three.js WebGPU">
  <img src="https://img.shields.io/badge/physics-Rapier-c99554" alt="Rapier">
  <img src="https://img.shields.io/badge/CLI-%2B%20MCP-437995" alt="CLI + MCP">
</p>

[![团子引擎渲染的湖边小屋，夕阳映在码头和水面上](docs/media/cabin-lake.png)](docs/media/cabin-dock.png)

<p align="center"><b>湖边小屋</b> · 团子引擎 + 自定义 Three.js 场景　<a href="docs/media/cabin-dock.png">走近码头</a>　·　<a href="docs/media/cabin-comparison.jpg">看同一需求的两种实现</a></p>

基于 **Three.js、WebGPU 和 Rapier** 的开源网页游戏引擎。你设计玩法，AI 写 `scene.json`，用命令行或 MCP 操作游戏、读事件、改场景、重跑测试。最后交付一个能双击打开的 HTML。已有 Three.js 项目也能从画面找代码。

| 少写多少 | 少等多久 | 一帧画多少次 |
| :--- | :--- | :--- |
| **−42% token** | **11 分 54 秒 → 2 分 15 秒** | **4,007 → 369 次** |
| 跳台样例，113,084 → 66,039 | 同一组跳台开发记录，耗时少 81% | 同一集市，开关自动合批与录制 |

前两项是四个游戏里节省 token 比例最高的一次对照，跳台修过引擎后重做过。四款合计 **token 少 30%，制作耗时少 55%**。集市单独测渲染。查看[原始记录](showcase/usage.json)和[测试条件、对照图与慢下来的场景](docs/benchmarks.md)。

## 上手

**把下面这段发给能运行终端的 AI。** 把第一句换成你的点子就行。

> 做个夜间跑酷游戏，吃齐两枚金币再冲线。用 https://github.com/ChangmenC/dango-engine ，先检查 Git、Node.js ≥22.15 和现有 dango。缺少时说明安装动作，经我同意再装，团子安装命令是 `npm install -g github:ChangmenC/dango-engine`。在新目录运行 `dango doctor --quick`、`dango init --dry`，确认写入范围后运行 `dango init`、`dango start`。只查需要的 `dango how` 主题。写好场景后自己试玩，保存一条能赢的测试，遇到失败先看事件和对象 ID，修复后重跑。给我截图、实际测试结果和通过 `dango pack scene.json game.html --verify` 的文件。没跑通的地方明确告诉我。不要上传文件。

<details>
<summary><b>自己安装，或接到现有 AI 客户端</b></summary>

需要 Git 和 Node.js ≥22.15。以下命令从 GitHub 安装当前版本，示例目录请选一个新名字。

```sh
npm install -g github:ChangmenC/dango-engine
mkdir my-game
cd my-game
dango doctor --quick
dango init --dry
dango init
dango start
```

`init` 写入项目级 `.mcp.json`、Claude 技能和 `AGENTS.md` 提示，可用 `dango init --undo` 撤销接入。重开项目，按客户端提示核对本地 MCP 命令。只支持终端的助手也能走 CLI。测试逻辑可无浏览器运行，截图和导出验收需要浏览器及相应图形支持。缺浏览器时先读 `dango doctor` 输出。Blender 仅部分资产工作流需要。

遇到未知命令先查 `dango help` 和安装来源。源码示例请和同一提交的 CLI 配套使用。[完整仓库](https://github.com/ChangmenC/dango-engine)包含示例和图表，安装包只带运行所需内容与随包手册。
</details>

## 亲手试错

**终点就在眼前，为什么还赢不了？** 新建 `scene.json`，先存下一次能赢的操作，再故意把第二枚金币升高。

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

```sh
dango check scene.json
dango test scene.json "run: right 200 => won" --keep
dango patch scene.json c2.at.1 6 --was 0.7
dango test scene.json
```

最后一条应该失败，并返回退出码 1。这里截取了实际输出。

```text
FAIL run: won  but won = false
     frame 200, playing, feet [19.55, 0.01, 0], last: 1 landed floor; 39 coin c1; 158 goal-locked end
     coins 1/2, not taken: c2 at [9, 6, 0] (out of reach: the floor under it is at y 0, a jump reaches about y 3.64)
```

第 158 帧碰到终点时还少一枚。金币在 6 米，跳跃只到约 3.64 米。把它放回路线，沿用原测试。方才保存的 `scene.test.txt` 也会用来验证网页。

```sh
dango patch scene.json c2.at.1 0.7 --was 6
dango test scene.json
dango pack scene.json game.html --verify
```

`--was 6` 能防止覆盖别人刚调过的值。看到 `1 of 1 ok` 后，还要等浏览器验收通过，再双击 `game.html`。这条测试证明给定路线能赢，手感和画面仍值得你亲手玩一次。

## 对比

**同一份跳台需求，两种实现。** 左右都是项目保留的原图。可在下方展示台同时操作两边。

| AI 直接写 Three.js | AI 使用团子引擎 |
| :---: | :---: |
| ![直接写的跳台](docs/media/platform-three.png) | ![团子跳台](docs/media/platform-dango.png) |
| 25 次工具调用 · 49,277 字节 | 14 次工具调用 · 1,997 字节 |

字节只计游戏侧产物。引擎封装了相机、光照、物理、角色和界面。复杂玩法还要自己写，守住庭院一例工具调用从 32 次增加到 41 次。[四组画面与数据](docs/benchmarks.md)

**同一个集市，自动合并重复绘制。** WebGPU、720p、RTX 4070 Ti，同一渲染器里开关合批与录制，三次中位数 **45 → 8.3 毫秒/帧**。放大查看[关闭时](docs/media/market-each.png)和[开启时](docs/media/market-dango.png)。Three.js 也支持实例化，团子替你处理适合合并的对象。简单场景可能启动更慢。[性能体检](性能体检.md)

## 示例

```sh
git clone https://github.com/ChangmenC/dango-engine.git
cd dango-engine
npm ci
npm run showcase
```

展示台可以用一套按键同时试玩两份实现。[看游戏动图](docs/media/hero.webp)也能先了解效果。首页的湖边小屋是画质研究，下面这些才是随源码提供的示例，点名字看关卡。

| [山谷](showcase/ours/valley) · 地形与光照 | [赛车](showcase/ours/race) · 操控与镜头 |
| :---: | :---: |
| ![山谷](docs/media/valley.jpg) | ![赛车](docs/media/race.jpg) |
| [角色](showcase/ours/figures) · 造型 | [材质棚](showcase/ours/studio) · 表面与光泽 |
| ![角色](docs/media/figures.jpg) | ![材质](docs/media/materials.jpg) |

[一路换世界](showcase/ours/journey)里，同一个角色穿过不同天气与画风。

![同一段跑动中的天气和画风变化](docs/media/journey.webp)

<details>
<summary><b>我想自己调画面，或接手已有的 Three.js 项目</b></summary>

GitHub 源码版或带 debug 的安装包运行 `dango serve scene.json --watch`，按 F2 调整，确认后保存。导出的游戏去掉调试面板。

![F2 调整效果演示](docs/media/tune.webp)

已有项目先运行 `dango guide`、`dango open index.html`，再试 `dango find "at 0.4 0.6"`。能否追到源码取决于构建和映射。先在副本上试，改后核对画面。[接手指南](THREE.md)
</details>

## 继续做游戏

| 你要做的事 | 从这里开始 |
| --- | --- |
| 快速了解场景和规则 | [一页手册](AGENTS.md) · `dango summary scene.json` · `dango how rain` |
| 拍图和复盘输入 | `dango shot scene.json preview.png "right 30"` · `dango play scene.json "right 200" --record run.json` · `dango replay run.json` |
| 扩展玩法与渲染 | [进阶](MORE.md) · `logic.js` 写规则，`view.js` 可直接用 Three.js |
| 调天空、做地形、开车 | [天气和画风](MOOD.md) · [地形](LAND.md) · [车辆](CARS.md) · [按主题查](HOW.md) |

**当前边界**　优先验证桌面浏览器。触屏模拟不能代替手机实测。联机需单独运行服务，先核对玩法需要的对象同步范围。单机 HTML 的离线验收不覆盖联机。不同客户端的 MCP 接入体验也会有差异。

## 发展路线

**我们想让 AI 接手一款正在开发的游戏，自己找到最短的失败步骤，修好后拿同一段操作证明结果。** 现在可以保存和重放指定路线。下一步要让它主动找出设计者没想到的路线。

| 顺序 | 想解决的问题 | 怎样才算做好 |
| --- | --- | --- |
| 近期 · 测试与交接 | 换个 AI 又得从头读代码，偶发卡关难复现 | 用场景摘要和少量查询接手，改变跳跃时机、拾取顺序和重开点，缩短失败录像，留下可重跑的测试 |
| 近期 · 设备与性能 | 开场很慢，第一次换材质或天气会卡 | 真机记录首次可操作时间和最慢帧。分别对照直接写、手工优化的 Three.js 和团子，公开慢下来的例子 |
| 下一步 · 美术与烘焙 | 选材质要反复试，改一盏灯要重做整场 | 同一镜头预览少量材质预设，只重烘受影响的资源。按实测决定哪些着色器需要提前编译 |
| 探索 · 场景与操作 | 搭一条街太费工，角色和镜头不好调 | 复用带碰撞和通路测试的门窗、路灯与交互件。用同一段输入比较坡道、转向、落地和镜头遮挡 |

这些是开发优先级，尚无承诺日期。欢迎带着一个能复现的问题来影响排序。

遇到卡点可以[手动提交 Issue](https://github.com/ChangmenC/dango-engine/issues/new/choose)，附上最小场景、操作和预期结果，先删掉私密信息。[贡献指南](CONTRIBUTING.md) · [版本记录](CHANGELOG.md) · [MIT 代码许可](LICENSE)

感谢 [Three.js](https://threejs.org)、[Rapier](https://rapier.rs) 和 [Playwright](https://playwright.dev)。
