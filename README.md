<p align="center"><img src="docs/media/hero.webp" width="100%" alt="团子引擎做出来的几个场景"></p>

<h1 align="center">🍡 团子引擎 dango-engine</h1>

<p align="center"><b>给 AI 用的网页 3D 游戏引擎。</b><br>你说想做什么，AI 用它来做：更省 token，更快，画面不打折。</p>

<p align="center">
<a href="LICENSE"><img alt="MIT" src="https://img.shields.io/badge/license-MIT-ef7f98"></a>
<img alt="Node" src="https://img.shields.io/badge/node-%E2%89%A5%2022.15-93b858">
<img alt="Three.js" src="https://img.shields.io/badge/three.js-r188%20WebGPU-1c1328">
<img alt="Rapier" src="https://img.shields.io/badge/physics-Rapier-c99554">
</p>

<p align="center"><a href="#上手">上手</a>　·　<a href="#例子">例子</a>　·　<a href="#数据">数据</a>　·　<a href="#能做什么">能做什么</a>　·　<a href="#常见问题">常见问题</a>　·　<a href="README.en.md">English</a></p>

---

AI 直接写 Three.js，大半的 token 花在重复的事情上：搭渲染器、调灯光、写物理和镜头，再一遍遍截图找问题。团子引擎把这些都做好了，AI 只写这个游戏特有的部分。

它有两种用法：

- **做新游戏**：关卡写在一个 `scene.json` 里，最后打包成一个网页文件，双击就能玩，手机也行。
- **改旧项目**：任何 Three.js 项目都能接手。点一下画面里的东西，AI 就知道它在哪个文件的哪一行；改完自动对比前后画面，看有没有碰坏别的。

## 哪里是专门为 AI 做的

AI 写网页 3D 有三个难处：看不见画面，一句话改动要翻很多代码，而且每次都从零搭一遍。这个引擎就是照着这三点设计的：

| AI 的难处 | 直接写 Three.js | 用团子 |
|---|---|---|
| 看不见画面 | 反复截图，每张图都花 token | 游戏过程、画面亮度、前后差别都用文字告诉它 |
| 找不到该改哪 | 整份代码翻一遍 | 点一下画面，直接给出文件和行号，能当场改值写回源码 |
| 不知道哪里错了 | 黑屏，自己猜 | 每条报错都写明怎么改，比如 `Did you mean "gold"?` |
| 总在重写同样的东西 | 灯光、物理、镜头、材质每次重来 | 一个词就有，说明书按需翻，不占平时的 token |
| 复查不可靠 | 每次运行结果都不一样 | 同样的操作永远得到同样的结果 |

## 数据

同一个 AI，同一份需求，一边直接写 Three.js，一边用团子引擎。每个格子是一次完整制作的结果，AI 每次发挥会有波动，请看趋势。

| 游戏 | token，直接写 | token，用团子 | 少 | 时间，直接写 | 时间，用团子 | 少 |
|---|---|---|---|---|---|---|
| 撞积木 | 79,048 | **56,215** | 29% | 4.8 分钟 | **1.7 分钟** | 64% |
| Blender 小岛 | 95,627 | **59,286** | 38% | 5.5 分钟 | **1.4 分钟** | 74% |
| 跳台 | 113,084 | **66,039** | 42% | 11.9 分钟 | **2.3 分钟** | 81% |
| 守住庭院（第一人称，两关，会绕路的敌人） | 164,761 | **136,390** | 17% | 28.2 分钟 | **17.5 分钟** | 38% |
| **合计** | **452,520** | **317,930** | **30%** | **50.4 分钟** | **22.9 分钟** | **55%** |

AI 要写的代码少 85%。最复杂的“守住庭院”省得最少，因为它的一半工作是设计关卡和角色，这部分谁都省不掉。

<details>
<summary>这些数字是怎么来的，哪里要打折扣</summary>

- 直接写 Three.js 的一边，每个游戏做了一次。用团子的一边做过不止一轮：第一轮更省，但画面输了，所以给引擎补了美术素材再重做，表里是重做后的。
- 跳台重做时先撞上引擎的一个 bug，用了 99,999 token；修好后再做一次，才是表里的 66,039。按撞上 bug 的那次算，合计少 22%。
- 守住庭院的第一轮用了 131,709 token，画面不如左边，所以没有采用。拍这张对比图之前，引擎的草地、天空和光照又改进过，关卡文件没有动。
- token 是整个制作过程的总用量，包括 AI 读说明书和看截图。引擎本身的开发成本不在里面。

</details>

两边画面水平接近。下面是“守住庭院”，左边直接写，右边用团子；论小细节，左边略多一些：

![同一个需求，两边做出来的样子](docs/media/arena.jpg)

改现成的项目，同样 5 处修改：

| 项目 | 什么都不装 | threejs-devtools-mcp | 团子引擎 |
|---|---|---|---|
| 夜晚便利店 | 272,940 token | 233,561 | **184,822（少 32%）** |
| FF14 风格对战页 | 242,532 token | 223,978 | **189,349 和 201,100，跑了两次（少 17% 到 22%）** |

也有不占便宜的地方：

- 运行起来比手写的 Three.js 重，每帧最多多花一倍时间（1.8 到 4.3 毫秒，对 1.2 到 2.1 毫秒），因为物理、接触阴影、光晕和天空默认都开着。在 RTX 4070 Ti 上，1080p 都超过 120 帧。模拟处理器慢 4 倍的电脑，跳台约 57 帧（手写 85），守住庭院 39 到 61 帧（手写 128）；跟不上时引擎会自动减负。还没在真的低配电脑和手机上测过。
- 小场景加载要多等 0.4 到 0.9 秒，用来把特效提前准备好，换玩的时候不卡。完整数字见[性能体检](性能体检.md)。
- 只做一个很小的东西，直接写 Three.js 也够用。项目越复杂、改得越多，用它越划算。

## 上手

需要 Node.js 22.15 以上。

```bash
npm install -g github:ChangmenC/dango-engine
npx playwright-core install chromium     # AI 看画面用的浏览器，只装一次
```

在你的项目文件夹里运行一次：

```bash
dango install
```

Claude Code、Codex、Cursor、Gemini 都会知道怎么用它。然后直接说你想做什么，比如：

> 用 dango 做一个雨夜街道的跳台小游戏，收集 5 个金币，到终点赢。

## 例子

### 做一个新游戏

这就是一个完整的关卡，天空、海、云、光影、物理、角色、镜头、计分和重来都不用写：

```json
{ "name": "Demo", "sky": "sunset", "weather": "petals", "player": { "at": [-3, 0.1, 0] },
  "things": [
    { "id": "start", "box": [12, 1, 7], "at": [0, -0.5, 0], "skin": "grass" },
    { "id": "ferry", "box": [3.4, 0.4, 3.4], "at": [8, -0.2, 0], "move": { "to": [4, 0, 0], "seconds": 5 } },
    { "id": "mid", "box": [14, 1, 7], "at": [21, -0.5, 0], "skin": "grass" },
    { "id": "coin", "kind": "coin", "at": [0, 1, 0], "repeat": { "count": [3, 1, 1], "step": [1.4, 0, 0] } },
    { "id": "end", "kind": "goal", "at": [26, 1, 0] } ] }
```

AI 用文字试玩和检查，大多数时候不需要截图：

```bash
dango check scene.json                                  # 找错，并说明怎么改
dango play  scene.json "right 60; right+jump 20"        # 不开浏览器跑一遍，打印发生了什么
dango shot  scene.json out.png "right 60 | wait 30"     # 需要看时，几个瞬间拼成一张图
dango pack  scene.json game.html                        # 打包成一个文件
```

### 加敌人和自己捏的角色

角色用零件描述，走、跑、跳、出招、倒下的动作都是现成的，也会自己绕开墙：

```json
"figures": { "ronin": { "legs": "#1d1b22", "hair": "none", "stance": "ready", "parts": [
  { "on": "head",  "cone": [0.34, 0.2], "at": [0, 1.8, 0], "color": "#b08d52" },
  { "on": "handR", "box": [0.02, 0.05, 1], "at": [-0.25, 0.8, 0.5], "metal": true } ] } },
"things": [ { "id": "foe", "kind": "walker", "figure": "ronin", "at": [9, 0, -4], "color": "#7a2f2a" } ]
```

![用零件捏出来的角色](docs/media/figures.jpg)

规则写在 `logic.js` 里，这样一句就能让他追着玩家走：

```js
export function start(sim) { sim.walk('foe', 'player', { stop: 1.4 }); }
```

### 接手一个现成的 Three.js 项目

```bash
dango open index.html             # 打开它，代码一行都不用改
dango find "at 0.4 0.6"           # 画面这个位置是什么？-> body，carMat.js 第 64 行，以及它的参数
dango set 134 material.roughness 0.6 --save    # 改一个值，直接写回源码
dango diff before                 # 和改之前比，指出哪里变了
```

## 能做什么

| | |
|---|---|
| **画面** | 9 种天空、会动的云和雾气、柔和阴影、光晕、倒影；石板、砖、木、瓦、金属等 20 种表面 |
| **材质** | 24 种，写一个词就行：车漆、玻璃、黄金、大理石、丝绸、皮革、熔岩、能量护盾等；也能贴自己的图 |
| **光影** | 聚光灯和光柱、发光面板、屏幕反射、光线反弹、景深、运动模糊；`"look": "cinema"` 一次全开；可以用自己的 HDR 天空 |
| **Blender** | 实时做不好的交给它算一次：柔和光影烘焙、节点材质转贴图、布料和倒塌转动画、减面、渲染封面和视频 |
| **天气** | 雨、雪、雾、花瓣、落叶、萤火虫、闪电；下雨会打湿地面，屋檐能挡雨 |
| **画风** | 一个词切换：卡通、水墨、油画、像素、漫画、素描、老电视、胶片、黑白、梦境 |
| **当场变换** | 游戏不停：`sim.mood("rain")` 换天色、天气、画风，`sim.paint("car", "#c4122f")` 换颜色和材质 |
| **物理** | Rapier；推箱子、移动平台、弹簧、机关。同样的操作永远得到同样的结果，方便 AI 复查 |
| **人物** | 寻路、跟随、血条、对话气泡、击退；自己捏的角色或带动画的 .glb |
| **视角** | 跟随、可旋转、第一人称（手里可以拿东西）；手机触屏按钮自动出现 |
| **声音** | 内置音效，也能放自己的音乐 |
| **模型** | .blend、FBX、OBJ、STL、PLY、USD 一条命令转进来，碰撞自动生成 |
| **调试** | `dango perf --why` 告诉你每样效果花多少时间；开发时按 F2 可以点东西、拖滑块 |
| **AI 接口** | 命令行、MCP、Claude Code 技能，说明书按需翻，不占平时的 token |

![一个词一种材质](docs/media/materials.jpg)

![一个词换一种画风](docs/media/styles.jpg)

同一次奔跑，天色、天气和画风一路换，没有剪辑（代码在 `showcase/ours/journey`）：

![一路换世界](docs/media/journey.webp)

它也能做更复杂的东西。下面这段是用它做的十二人小战场，占点、技能、队友都在里面（演示画面，代码不在仓库里）：

![十二人小战场](docs/media/frontier.webp)

## 看演示

```bash
git clone https://github.com/ChangmenC/dango-engine && cd dango-engine && npm install
npm run showcase
```

网页里可以玩到两边做的同一个游戏，用一套按键同时控制，自己比。

## 常见问题

**要会写代码吗？** 不用。你说需求，AI 写。想自己调也行：开发时按 F2，点画面里的东西，拖滑块。打包出来的正式版里没有这套界面。

**Three.js 升级了怎么办？** 引擎没有改 Three.js 的源码，只是用它。升级后运行 `npm test`，有问题会直接指出来。

**杀毒软件报警？** 它会在后台打开一个没有窗口的浏览器来看画面，有的杀毒软件会误报，放行即可。

**手机上能玩吗？** 打包好的文件带触屏按钮，会按手机性能自动降低清晰度。目前只在模拟的手机屏幕上测过。

## 许可

代码是 [MIT](LICENSE)，随便用。底层用了 [Three.js](https://threejs.org)（MIT）、[Rapier](https://rapier.rs)（Apache-2.0）、[Playwright](https://playwright.dev)（Apache-2.0）。
