# 团子引擎实测记录 · Dango benchmark notebook

[中文首页](../README.md) · [English](../README.en.md) · [原始数据 / Raw records](../showcase/usage.json) · [性能记录 / GPU notes](../性能体检.md)

**三种问题分开测。** 做同一款游戏用了多少 token 和时间？同一个渲染器做了几次绘制？已有项目的修改是否更快？下文是历史样本，无法据此预测任意电脑或模型的表现。

These are historical observations. Development cost, rendering cost and editing an existing project are separate experiments. Run `node docs/verify-evidence.mjs` from a checkout to recalculate development totals and compare the archived market pixels. It does not rerun an AI session or time a GPU.

## 01　制作四款游戏 · Building four games

同一 AI 按相同需求分别直接写 Three.js 和使用团子。表中箭头均从直接写指向使用团子。秒数计制作时间，字节只计游戏侧产物，排除引擎研发。合计降幅按两列总数算，四舍五入到整数。

Same agent and brief per pair. Arrows run from direct Three.js to Dango. Seconds measure development, bytes count game output only. Engine development is excluded. Percentages use column totals.

| 游戏 / Game | Tokens | 秒 / Seconds | 工具调用 / Calls | 字节 / Bytes |
| --- | ---: | ---: | ---: | ---: |
| 积木 Blocks | 79,048 → 56,215 | 287 → 102 | 12 → 10 | 22,462 → 1,952 |
| 跳台 Platform | 113,084 → 66,039 | 714 → 135 | 25 → 14 | 49,277 → 1,997 |
| 小岛 Island | 95,627 → 59,286 | 332 → 87 | 17 → 10 | 26,800 → 303 |
| 守住庭院 Arena | 164,761 → 136,390 | 1,693 → 1,051 | 32 → 41 | 84,548 → 22,329 |
| 前三款 / First three | 287,759 → 181,540 **−37%** | 1,333 → 324 **−76%** | | |
| **全部 / All four** | **452,520 → 317,930 −30%** | **3,026 → 1,375 −55%** | | |

**怎么读**　每格选用一次记录。第一轮积木与跳台的画面落后，第二轮补了素材和特效，部分美术来自直接写的跳台。第二轮跳台第一次遇到移动平台问题，花了 99,999 token、357 秒，修复后才得到表中结果。换回那次，四款合计 token 约少 22%。庭院玩法更复杂，节省约 17% token，工具调用更多。没有盲评、统计显著性或统一硬件时长保证。

**Caveats**　One retained run per cell. The engine gained art and effects between rounds, some derived from the direct platformer. In round two a moving-platform bug cost 99,999 tokens and 357 seconds before a fix and rerun. Using that run drops overall token savings to about 22%. Arena saved only 17% and took more tool calls. These are descriptive examples with no blinded visual ranking.

| 直接写 / [Direct Three.js](../showcase/bare) | [Dango](../showcase/ours) |
| :---: | :---: |
| ![Blocks direct](media/blocks-three.png) | ![Blocks Dango](media/blocks-dango.png) |
| ![Platform direct](media/platform-three.png) | ![Platform Dango](media/platform-dango.png) |
| ![Island direct](media/island-three.png) | ![Island Dango](media/island-dango.png) |
| ![Arena direct](media/arena-three.png) | ![Arena Dango](media/arena-dango.png) |

### 湖边小屋 · Lakeside cabin

| [远景 / From the lake](media/cabin-lake.png) | [近景 / From the dock](media/cabin-dock.png) |
| :---: | :---: |
| ![Cabin at sunset](media/cabin-lake.png) | ![Walking up the dock](media/cabin-dock.png) |

[同一句需求的两种实现](media/cabin-comparison.jpg)各做一次，左列直接写 Three.js，右列用团子加自定义场景。两边模型、机位与光照不同。这个案例只展示画面，不在四款游戏合计内，也不据此比较帧率或宣称节省 token。场景工程没有随包发布。

[Two takes on one brief](media/cabin-comparison.jpg), direct Three.js on the left and Dango with custom scene code on the right. Different models, lighting and camera positions make this a visual study only. It is excluded from game totals and the scene source is not distributed.

## 02　渲染 · Rendering

**集市 / Market**　同一 WebGPU 场景、相同光影，左侧关闭引擎的合批与录制，右侧开启。两侧行人均已合批。1280×720，RTX 4070 Ti，i5-12600KF。等待 60 帧，预热 40 帧，每次采样 150 帧，交替测三次取中位数。每帧绘制次数减少约 91%，整帧耗时减少约 82%。该项只有历史汇总与截图公开，仓库里的核算脚本只能复核截图差异。

Same WebGPU renderer and lighting, with batching and recording toggled together. Pedestrians were batched on both sides. After 60 initial frames and 40 warm-up frames, each run sampled 150 frames. Three alternating runs per setting, median frame time. This measures two engine settings. A simplified WebGL scene without equivalent effects or pedestrians took about 4.7 ms. Raw timing traces for the market are unavailable here.

| 关闭 / Off | 开启 / On |
| :---: | :---: |
| [![Market off](media/market-each.png)](media/market-each.png) | [![Market on](media/market-dango.png)](media/market-dango.png) |
| 4,007 draws · 45 ms | 369 draws · 8.3 ms |

按 RGB 任一通道变化计，921,600 个像素中 95 个不同，约 99.99% 相同。单对静帧不能证明运动中没有差异。95 pixels differ in at least one RGB channel in this single pair of stills. Motion was not compared.

**重复几何 / Repeated geometry**　[独立的 1080p 测试](../性能体检.md)中，5,000 个方块从每物体一个网格的 104 FPS 到团子的 264 FPS，约 **2.54 倍**。同组 500 个方块、CPU 模拟慢四倍时，137 → 124 FPS。Three.js 可手工做实例化。不要把这里的比例套到已优化的应用。

A separate uncapped 1080p test reached 104 → 264 FPS for 5,000 cubes against a mesh per cube. With 500 cubes and 4× CPU throttling it dropped from 137 to 124 FPS. Hand-optimized Three.js can batch geometry too.

## 03　修改旧项目 · Editing an existing project

五处修改，同一 AI。[原始数据的 attach 部分](../showcase/usage.json)记录，参与开发工具的样例从 272,940 降到 184,822 token，电脑负载不同，未比用时。另一样例从 242,532 token、9.6 分钟到 189,349 token、21.5 分钟，修复查源码耗时后再跑为 201,100 token、7.9 分钟。省 token 也可能更慢。

Five edits per task. One project used during tool development went from 272,940 to 184,822 tokens. On another project, 9.6 minutes became 21.5, then 7.9 after a source lookup fix. Token savings can coexist with slower work.

## 自己验证 · Try it yourself

从源码执行 `npm ci`、`npm run showcase` 比较可玩版本。重测开发效率时，记录提交、模型、需求、冷启动、缓存、重试和失败，把所有轮次一起贴出来。测渲染时另记浏览器、驱动、设备、分辨率、图形后端、预热、画质和帧耗时分布。

Use `npm ci` and `npm run showcase` for playable comparisons. For new reports include the commit, model, prompt, cache status, retries and failures. For rendering include hardware, browser, driver, resolution, backend, warm-up, quality settings and frame time distribution.
