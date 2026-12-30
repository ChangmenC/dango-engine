// Short answers for looks people ask about by many names, in Chinese or English: a line that works first, then where it stops.
// `dango how` puts the card above the lines of the manual. Only fields the engine has; the full lists stay in the manual, read when asked.
export const CARDS = [
  { zh: ['半透明玻璃', '透明玻璃', '雾面玻璃', '磨砂玻璃', '玻璃窗', '毛玻璃', '磨砂', '玻璃', '折射率', '折射', '通透'], en: ['frosted glass', 'frosted', 'matte glass', 'glass', 'refraction', 'refractive', 'index of refraction', 'ior'], ask: ['frosted'], uses: ['finish'], family: 'glass', text: `[glass, clear or frosted | "finish"]
A box, sphere or capsule: { "id": "pane", "box": [2, 2, 0.05], "at": [0, 1, 0], "finish": "frosted" } ("glass" is clear; "color" tints it).
A model: by object name only that object changes, by material name every part that uses it: "models": [{ "id": "house", "file": "house.glb", "finish": { "WindowLeft": "frosted" } }].
Not together with "skin" or "picture" on one thing (check: "keep one of"). A plain Three.js page: import { surface } from 'dango-engine/parts'; await surface('frosted', { renderer }) needs a WebGPURenderer.` },
  { zh: ['更好的画面效果', '更好的画面', '最好的画面', '更好看的画面', '好看的画面', '画面不够好', '画面不好看', '画面要更好', '画面要最好', '画面更好', '画面好看', '高级的画面', '画面更高级', '照片级', '电影级画质', '电影级', '次世代', '更高级', '高级感', '写实', '画面质量', '画质', '自己写画面', '自己画画面', '手写画面', '自定义画面', '3a画质', '3a级'], en: ['photorealistic', 'photoreal', 'photo realistic', 'realistic graphics', 'better graphics', 'best graphics', 'high quality graphics', 'next gen', 'nextgen', 'film quality', 'movie quality', 'aaa graphics', 'custom rendering', 'showpiece'], ask: ['showpiece'], text: `[the finest picture | dango own, view.js]
Built by hand: dango own scene.json prints one page, then the main picture is written in plain Three.js/TSL in view.js: own shapes, materials, shaders, post-processing, all that Three.js can do. The engine still does walking, collision, light, sky, test and pack. About as many tokens as Three.js alone: for the one place that must look its best.
First, for a few words each: "look": "cinema" (dango mood), "finish" for materials, "sky": "evening.hdr" (a photo of a sky lights the scene), dango bake scene.json (soft shadows and bounced light in .glb models, needs Blender).
Old GLSL: dango glsl fx.frag fx.js. An art style (ink, comic, pixel): "style". Weak machines: "look": "light".` },
  { zh: ['画面太糊', '画面很糊', '画面糊', '太糊', '糊糊的', '画面模糊', '很模糊', '模糊', '不清晰', '不够清晰', '看不清楚', '清晰度', '更清晰', '分辨率', '锯齿', '发虚'], en: ['blurry', 'blurred', 'not sharp', 'sharper', 'sharpness', 'crisper', 'fuzzy', 'resolution', 'low res', 'jaggies', 'jagged edges', 'aliasing'], ask: ['blur'], text: `[a sharper picture | what makes it soft]
Most often first: 1. The machine is slow: if frame rate stays low while the game has focus, the engine can reduce render width and height to about 40% of their initial values, until the page is opened again. dango perf scene.json --why says what costs.
2. Film effects: "blur" (background out of focus), "motion", or "look": "cinema". Without them: "look": { "blur": 0, "motion": 0 }.
3. Air: fog in "weather", "mist", or the soft evenings "dusk" and "dawn": { "look": { "sky": { "mist": 0.5, "soft": 0.3 } } }; "sunset" is the crisp one.
4. A sharp screen (200 % zoom): the picture is drawn at most 1.5 times; { "look": { "resolution": 1.33 } } draws 2 times (more work for the graphics card).
Edges are smoothed already (antialias). A "picture" on a big thing: more pixels, or "tile".` },
  { zh: ['画面太暗', '画面很暗', '画面偏暗', '画面暗', '太暗了', '太暗', '偏暗', '黑乎乎', '暗沉沉', '看不见东西', '亮一点', '亮一些', '调亮一点', '提亮', '更亮'], en: ['too dark', 'underexposed', 'brighter', 'brighten', 'not bright enough'], ask: ['exposure'], text: `[too dark | sky first, then lamps]
1. The sky sets the light: "day" and "overcast" are brightest; "night" and "dusk" are meant to be dark (dango shot prints how bright at sunset and dusk: 20-35 % is right; by day 40-55 %).
2. Dark places (inside, night): a few small warm lamps, { "id": "l", "kind": "light", "at": [0, 3, 0], "power": 1, "reach": 8 }; a lit window: "panel": [w, h].
3. All of it a little brighter: "look": { "exposure": 1.2 } (steps of 0.1); light from every side: "ambient" 1.3.
4. A black block, or a whole black picture, is a mistake, not darkness: dango shot scene.json out.png, then report it.` },
  { zh: ['画面掉帧', '掉帧', '卡顿', '很卡', '好卡', '太卡', '有点卡', '帧数低', '帧率低', '帧数', '帧率', '不流畅', '不够流畅', '性能优化', '优化性能', '性能'], en: ['frame drops', 'dropped frames', 'low fps', 'fps drops', 'stutter', 'stutters', 'stuttering', 'lag', 'lags', 'lagging', 'laggy', 'choppy', 'framerate', 'frame rate', 'performance'], ask: ['perf'], text: `[frame drops | dango perf scene.json --why]
dango perf scene.json --why measures and names what costs most, with what to do. The usual ones:
many different things: equal ones as "repeat" (drawn at once); "look": "light" (no soft contact shadows, no glow, about a third less processor time); lamps with "shadow": true, a few only; "look": "cinema" costs about 4 ms; far sight "look": { "view": 160 } (260 by default).
Weak machines save by themselves while playing (shadows or resolution). The first second loads: measure after it, and on a page alone (other windows share the graphics card).` },
  { zh: ['怎样让游戏更好看', '让游戏更好看', '游戏更好看', '游戏好看', '更好看', '好看一点', '好看一些', '美化画面', '画面美化', '美化', '提升画面', '画面提升', '氛围感', '有氛围'], en: ['look better', 'looks better', 'better looking', 'prettier', 'more beautiful', 'nicer looking', 'polish the look', 'atmosphere'], ask: ['atmosphere'], text: `[a better-looking game | dango mood, one line each]
1. Sky and hour: "sky": "sunset" (crisp, long shadows) or "dusk" (soft, lamps count); the sun low and behind what one looks at.
2. Materials instead of flat colours: "skin" on boxes (stone, wood, brick, tiles...), "finish" for shiny ones (carpaint, glass, marble...).
3. Light: a few warm lamps and lit windows in the dark parts, not one strong light.
4. Air and life: "weather" (rain wets the ground), kind "effect" (fire, mist), "look": "cinema" for film effects.
5. Models: dango bake scene.json (soft shadows and bounced light in .glb, needs Blender).
dango mood: all of it, and what the pictures people liked have in common. Further than presets: the finest-picture card (dango how 画面要更好).` },
  { zh: ['车身漆', '汽车漆', '金属漆', '车漆', '烤漆', '亮漆', '清漆'], en: ['car paint', 'carpaint', 'metallic paint', 'clear coat', 'clearcoat'], ask: ['carpaint'], uses: ['finish'], family: 'paint', text: `[car paint | "finish": "carpaint"]
A box or ball: { "id": "body", "box": [1.8, 0.6, 4], "at": [0, 0.5, 0], "finish": "carpaint", "color": "#b01020" }. A car: { "kind": "car", ..., "finish": "carpaint", "color": "#b01020" } (dango cars).
A model's body: "finish": { "Body*": "carpaint" } (* stands for the rest of a material or object name; its pictures stay).` },
  { zh: ['预计算光照', '灯光烘焙', '光照烘焙', '烘焙光照', '烘焙阴影', '阴影烘焙', '光照贴图', '静态光照', '光照图', '烘焙'], en: ['bake', 'baking', 'baked', 'lightmap', 'lightmaps', 'light map'], ask: ['bake'], text: `[baked light | dango bake]
dango bake scene.json [model id] [--size 2048] [--samples 256]: Blender works out soft shadows and bounced light of the lamps once and puts them into the "models" (.glb); free while playing.
Needs Blender (dango doctor; BLENDER_EXE). Only models, not boxes. A lamp, a model or the day that moves makes it wrong: bake again after moving them. "from" keeps the unlit file.
Copies of one model in different places get a file each. A failure, a file of someone else in the way or a scene.json changed meanwhile changes nothing.` },
  { zh: ['自定义着色器', '全屏特效', '屏幕特效', '着色器', '后处理', '滤镜', '溶解', '消融', '流动贴图', '滚动贴图', 'uv动画', '线框', '顶点色'], en: ['shader', 'shaders', 'tsl', 'glsl', 'shadertoy', 'post processing', 'postprocessing', 'dissolve', 'scrolling texture', 'uv animation', 'wireframe', 'vertex colors', 'vertex colours', 'matcap'], ask: ['glsl'], text: `[shaders, TSL | "finish", "style", view.js]
Often none is needed: "finish" is a material in one word (carpaint glass frosted gold marble lava hologram... dango how finish); "style" and "look" change the whole picture (dango mood).
The finished picture, in TSL: "view": "view.js" in scene.json and export function start({ post }) { post((c) => c.mul(1.1)); } in view.js. A GLSL fragment shader: dango glsl fx.frag fx.js translates it to TSL.
The renderer is a WebGPURenderer (WebGL2 by itself where WebGPU is missing): ShaderMaterial does not run there, a node material does (dango three).` },
  { zh: ['路面反光', '湿沥青', '湿路面', '湿地面', '湿漉漉', '水汪汪', '下过雨', '雨后', '积水', '水洼', '湿滑', '沥青', '柏油'], en: ['wet asphalt', 'wet road', 'wet ground', 'wet', 'puddle', 'puddles', 'asphalt'], ask: ['wet'], text: `[wet asphalt | "skin": "asphalt", "weather"]
A road or floor: { "id": "road", "box": [8, 0.2, 40], "at": [0, 0.1, 0], "skin": "asphalt" }, or a road along a path (dango land). Wet without rain: "weather": { "wet": 1 } (puddles that mirror); "weather": "rain" wets it too.
"wet" is for the whole level: one wet patch while the rest stays dry is not there yet (a darker "color" on that box is the nearest).` },
  { zh: ['拼花地板', '实木地板', '木地板', '木纹', '木板', '木头', '木质', '地板'], en: ['wood floor', 'wooden floor', 'parquet', 'planks', 'floorboards', 'wood'], ask: ['wood'], uses: ['skin'], text: `[wood floor | "skin": "wood"]
{ "id": "floor", "box": [10, 0.2, 10], "at": [0, -0.1, 0], "skin": "wood", "color": "#8a6a4a" }: boards with relief, "color" tints them (indoors darker, #4a3527: dango mood).
Own pictures instead: "picture": { "color": "oak.jpg", "normal": "oak_n.jpg", "tile": 2 } (not together with "skin"). A model keeps its own wood.` },
  { zh: ['凹凸贴图', '法线贴图', '法线图', '浮雕感', '法线', '凹凸'], en: ['normal map', 'normal maps', 'normalmap', 'bump map', 'bump'], ask: ['picture'], uses: ['picture'], text: `[normal maps | "picture"]
Own pictures on a thing: "picture": { "color": "w.jpg", "normal": "w_n.jpg", "rough": "w_r.jpg", "tile": 2 } (one copy every 2 m; .png .jpg .webp .avif in the game folder).
Relief without files: the skins stone, plaster, brick, roof, wood have it. A model (.glb) keeps its own normal maps. Not together with "skin" or "finish" on one thing.` },
  { zh: ['材质', '质感', '材料', '表面'], en: ['material', 'materials'], ask: ['finish'], text: `[materials | "finish", "skin", "picture"]
One of three on a thing: "finish": "gold" (24 shiny ones by a word: carpaint chrome gold glass frosted marble jade velvet lava hologram...), "skin": "wood" (surfaces with relief: stone brick tiles asphalt concrete metal...), "picture": own textures.
A model, by material or object name: "finish": { "Window*": "glass" }. A plain Three.js page: surface() from 'dango-engine/parts' needs a WebGPURenderer, not a WebGLRenderer. More: dango how frosted, dango how wood, dango mood.` },
  { zh: ['不锈钢', '拉丝金属', '金光闪闪', '银光闪闪', '金灿灿', '亮锃锃', '镀铬', '镀金', '金属感', '金属', '黄铜', '黄金', '白银', '金色', '银色', '锃亮', '钢铁', '铬', '铜', '钢', '铁'], en: ['brushed metal', 'stainless steel', 'anisotropic', 'anisotropy', 'metallic', 'metal', 'chrome', 'brushed', 'gold', 'silver', 'copper', 'brass'], ask: ['chrome'], uses: ['finish'], family: 'metal', text: `[metal | "finish": chrome, steel, gold, silver, copper]
{ "id": "rail", "box": [4, 0.1, 0.1], "at": [0, 1, 0], "finish": "steel" }: steel is brushed (fine scratches), chrome a mirror, gold, silver, copper polished; "color" tints them (brass: "gold" with "#d8b25a").
Metal mirrors what is around it: shinier with "look": { "reflect": 1 } and "mirror": [x, y, z] where the shiny things are (dango mood). A metal floor or wall with relief: "skin": "metal". Rust or patina is not a finish: a "picture" with "color", "normal", "rough".` },
  { zh: ['自发光', '霓虹灯', '发光', '灯牌', '荧光', '霓虹'], en: ['emissive', 'glowing', 'glow', 'neon', 'luminous'], ask: ['glow'], uses: ['glow'], text: `[glow | "glow", kind "neon", lights]
A thing that shines: { "id": "sign", "box": [2, 0.5, 0.1], "at": [0, 3, -4], "color": "#ff4fa3", "glow": 3 }. A sign with letters: { "id": "n", "kind": "neon", "text": "酒場", "at": [0, 3, -4], "color": "#ff4fa3" }.
Shining materials: "finish": "lava", "hologram" or "shield". Light that falls on others needs a lamp: { "id": "l", "kind": "light", "at": [0, 3, -3.5], "color": "#ff4fa3", "power": 2 }; "look": "light" turns the glow off.` },
  { zh: ['屏幕空间反射', '实时反射', '镜面反射', '反射探针', '环境探针', '立方体贴图', '倒影', '镜面', '镜子', '反射', '反光'], en: ['screen space reflections', 'screen space reflection', 'ssr', 'reflection', 'reflections', 'reflective', 'mirror', 'reflection probe', 'cubemap', 'cube map'], ask: ['reflect'], text: `[reflections | "look", "mirror", "finish"]
"look": { "reflect": 1 } (shiny floors and metal mirror the picture) and "mirror": [x, y, z], the place they are photographed from, once; set by itself when a "finish" is used. Shiny things: "finish": "chrome", "glass", "porcelain".
Water mirrors by itself. It is not ray traced while playing: one mirror place, not every angle; for a path traced picture: dango render.` },
  { zh: ['不透明度', '半透明', '透明度', '透明'], en: ['transparency', 'transparent', 'translucent', 'opacity', 'alpha'], ask: ['glass'], uses: ['finish'], family: 'glass', text: `[transparent | "finish": glass, frosted, crystal, ice, hologram]
{ "id": "pane", "box": [2, 2, 0.05], "at": [0, 1, 0], "finish": "glass" }: see-through and bending what is behind; "frosted" blurred, "crystal", "ice", "hologram" and "shield" others.
There is no opacity number for a thing yet: one of these finishes, or "hidden": true to show nothing. A model keeps the transparency of its own materials.` },
  { zh: ['纹理贴图', '图片贴图', '贴图', '纹理'], en: ['texture', 'textures', 'image texture'], ask: ['picture'], uses: ['picture'], text: `[pictures | "picture"]
A thing: "picture": "wall.jpg", or { "color": "w.jpg", "normal": "w_n.jpg", "rough": "w_r.jpg", "tile": 2 } (one copy every 2 m; without "tile" it is stretched). .png .jpg .webp .avif in the game folder.
Not together with "skin" or "finish". A model (.glb) keeps its own pictures; a poster on a wall: { "id": "p", "kind": "picture", "file": "poster.png", "at": [0, 2, -4.9], "size": 1.4 }. Video is not a picture yet.` },
  { zh: ['次表面散射', '皮肤质感', '温润', '玉质', '玉器', '透光', '玉石', '蜡', '玉'], en: ['subsurface', 'sss', 'jade', 'wax', 'skin shading'], ask: ['jade'], uses: ['finish'], family: 'jade', text: `[light seeping through | "finish": jade, skin]
{ "id": "vase", "sphere": 0.4, "at": [0, 1, 0], "finish": "jade", "color": "#9fd6b0" }: light seeps through (jade, wax, soap); "finish": "skin" gives a warm living tone.
An approximation in one word, not a measured subsurface scattering: thin parts glow a little, thick ones stay solid.` },
  { zh: ['置换贴图', '视差贴图', '位移贴图', '高度贴图', '曲面细分', '高度图'], en: ['displacement', 'parallax', 'heightmap', 'height map', 'tessellation', 'tesselation'], ask: ['picture'], uses: ['picture'], alone: true, text: `[height or displacement maps | not in the engine yet]
Not yet: a picture does not move the surface. Nearest: "picture": { "color": "w.jpg", "normal": "w_n.jpg", "tile": 2 } looks raised and stays flat; the relief skins stone, brick, wood, roof have it built in.
Real bumps: give the shape its form in Blender (dango import file.blend out.glb).` },
  { zh: ['视频贴图', '视频纹理', '视频材质', '播放视频'], en: ['video texture', 'video material', 'video on a surface'], ask: ['picture'], uses: ['picture'], alone: true, text: `[video on a surface | not in the engine yet]
Not yet: "picture" takes .png .jpg .webp .avif only. Nearest: in view.js plain Three.js, a THREE.VideoTexture on the material of model('id') (dango three).
A film of the game itself is something else: dango render scene.json film.mp4 (Blender).` },
  { zh: ['实时光线追踪', '路径追踪', '光线追踪', '光追', '实时全局光照', '全局光照', '间接光', '光照反弹'], en: ['ray tracing', 'raytracing', 'path tracing', 'global illumination', 'indirect light', 'light bounce'], ask: ['reflect'], alone: true, text: `[ray tracing | not while playing]
Not while playing. Nearest: "look": { "gi": 1, "reflect": 1 } (bounced light, shiny floors mirror the picture), soft shadows of many lamps with dango bake.
A path traced picture or film of a level: dango render scene.json shot.png (Blender).` },
  { zh: ['实时布料', '布料模拟', '旗帜飘动', '毛茸茸', '皮毛', '毛皮', '毛发', '头发', '流体', '软体', '布料'], en: ['cloth simulation', 'soft body', 'soft bodies', 'fur', 'furry', 'hair', 'fluid', 'fluids', 'cloth', 'flag waving'], ask: ['clips'], alone: true, text: `[fur, hair, fluids, cloth | not simulated while playing]
Not yet: no fur, hair strands or fluids while playing. Cloth: made in Blender and brought over moving (dango import file.blend out.glb --sim 1-120), not simulated in the page.
Soft-looking surfaces there are: { "id": "rug", "box": [2, 0.05, 3], "at": [0, 0.03, 0], "finish": "velvet" } ("silk", "leather" too).` },
  { zh: ['镜头光晕', '动态模糊', '运动模糊', '胶片颗粒', '丁达尔', '体积光', '景深', '虚化', '色差', '颗粒', '光束', '光晕'], en: ['depth of field', 'motion blur', 'chromatic aberration', 'film grain', 'lens flare', 'god rays', 'light shafts', 'bokeh'], ask: ['blur'], text: `[picture effects | "look"]
"look": "cinema" turns on a tested set; or one by one, 1 = normal: { "blur": 0.6, "focus": 8 } (depth of field), { "motion": 1 }, { "fringe": 1 } (colour fringe), { "grain": 1 }, { "flare": 1 }, { "rays": 1 } (sun beams), "warm" -1 to 1, "tone": "film" or "soft".
A light seen in the air: a spotlight with "to": [x, y, z] and "beam": 1. About 4 ms a frame together; phones turn them off by themselves; "look": "light" for weak machines.` },
  { zh: ['软阴影', '阴影', '投影', '影子', '环境光遮蔽', '接触阴影'], en: ['shadows', 'shadow', 'soft shadows', 'ambient occlusion', 'ssao', 'contact shadows'], ask: ['shadow'], text: `[shadows | lights, dango bake]
The sun throws shadows by itself. A lamp too with "shadow": true: { "id": "l", "kind": "light", "at": [0, 3, 0], "shadow": true } (a few lamps only; hundreds without it are fine).
Soft shadows of many lamps on models, free while playing: dango bake scene.json (Blender). "look": "light" drops the soft contact shadows on weak machines.` },
  { zh: ['天空盒', '全景天空', '环境贴图', '体积云', '云层', '云朵', '天空', '夜晚', '夜景', '晚上', '深夜', '阴天', '白天', '星空', '星星', '满天星'], en: ['skybox', 'sky box', 'hdri', 'hdr sky', 'panorama', 'environment map', 'volumetric clouds', 'clouds', 'sky', 'night', 'overcast', 'daytime', 'stars', 'starry sky', 'night sky'], ask: ['sky'], text: `[sky and clouds | "sky", "look", "backdrop"]
{ "sky": "sunset" } (day dawn sunset dusk overcast night city storm snow) brings its own light and clouds ("night" has stars); how many clouds: { "look": { "clouds": 0.8 } } (0 to 1).
Own sky picture: "sky": "evening.hdr" (or .exr, .jpg; 2:1, in the game folder) lights the scene and finds its own sun. One from Blender: dango render x.blend sky.hdr --sky.
Not there: volumetric clouds to fly into. Far clouds all round: "backdrop": "clouds".` },
  { zh: ['海浪', '波浪', '大海', '海洋', '海面', '湖面', '湖泊', '池塘', '水面', '河流', '小河'], en: ['ocean', 'waves', 'sea', 'lake', 'pond', 'river', 'water surface'], ask: ['water'], text: `[sea, rivers, lakes | "backdrop", kind "strip", view.js]
Sea all round: { "backdrop": "sea" } ("islands": sea with far islands); it mirrors the sky by itself. A river: { "id": "river", "kind": "strip", "path": [[0, 0, 0], [40, 0, 10]], "width": 8, "water": true } (dango land).
A still lake or pond: a plane in view.js, const m = await mirror(0.02, { size: 0.5 }); then pond.material.emissiveNode = m.rgb.mul(0.6) (dango three).
Not there: waves that throw things, splashes, swimming, things that float.` },
  { zh: ['焦散', '水底光纹', '光纹'], en: ['caustics', 'caustic'], ask: ['mirror'], alone: true, text: `[caustics | not while playing]
Not drawn while playing. Nearest, still: a light pattern on the pool floor, { "id": "floor", "box": [6, 0.1, 6], "at": [0, -1, 0], "picture": { "color": "caustics.png", "glow": 0.6 } }.
Moving: that picture scrolled in view.js (dango three). A path traced picture of the level: dango render scene.json shot.png.` },
  { zh: ['体积雾', '浓雾', '薄雾', '雾气', '雾霾', '起雾', '雾'], en: ['volumetric fog', 'fog', 'mist', 'haze', 'foggy'], ask: ['fog'], text: `[fog and mist | "weather", kind "effect"]
Fog all over: { "weather": { "fog": 0.4 } } (0 to 1; with rain { "rain": 1, "fog": 0.4 }). Low mist at one place: { "id": "m", "kind": "effect", "effect": "mist", "at": [0, 0, 0], "size": 3 }. How far one sees: "look": { "view": 260 }.
Beams in the air: "look": { "rays": 1 } (sun), a spotlight with "beam": 1, "effect": "shaft" through a window. Not there: fog each lamp lights up on its own.` },
  { zh: ['卡通渲染', '赛璐璐', '二次元', '轮廓线', '像素风', '描边发光', '选中高亮', '外发光', '描边', '卡通', '水墨', '油画', '素描', '漫画风', '黑白', '老电影', '复古', '怀旧', '老电视', '显像管', '手绘', '水彩', '梦幻', '胶片', '梦境'], en: ['cel shading', 'toon shading', 'toon', 'outline', 'outlines', 'anime', 'pixel art', 'ink', 'sketch', 'comic', 'noir', 'black and white', 'retro', 'vintage', 'crt', 'vhs', 'hand drawn', 'watercolor', 'watercolour', 'painterly', 'dreamy', 'outline glow', 'highlight'], ask: ['style'], text: `[drawing styles | "style"]
{ "style": "toon" } draws the whole picture in bands of colour with dark outlines; also ink, oil, pixel, comic, sketch, crt (old TV), film, noir (black and white), dream. Watercolour: nearest "ink" or "oil". Changing while playing: "moods" and sim.mood('ink') (dango mood).
Not there: a style or an outline for one thing only; for that, plain Three.js in view.js (dango three).` },
  { zh: ['彩虹色', '镭射', '幻彩', '珠光', '肥皂泡', '七彩', '炫彩', '泡泡', '珍珠'], en: ['iridescent', 'iridescence', 'pearlescent', 'soap bubble', 'thin film', 'holographic foil'], ask: ['finish'], uses: ['finish'], family: 'pearl', text: `[rainbow sheen | "finish": pearl, crystal]
{ "id": "orb", "sphere": 0.5, "at": [0, 1, 0], "finish": "pearl" } shimmers in rainbow colours as it turns; "crystal" is clear with rainbow edges; "hologram" glows, see-through.
A soap bubble or oil film with colours of its own: not a finish; plain Three.js (dango three).` },
  { zh: ['粗糙度', '金属度', '光滑度', '光泽度', '磨砂感', '哑光感', '哑光', '亮面', '光泽', '粗糙'], en: ['roughness', 'metalness', 'glossiness', 'glossy', 'matte', 'shininess', 'shiny'], ask: ['finish'], uses: ['finish'], text: `[how shiny | "finish", "picture"]
No numbers on a thing: take the finish closest to it, { "id": "b", "box": [1, 1, 1], "at": [0, 0.5, 0], "finish": "rubber" } (rubber, velvet: matte; plastic: half; porcelain, carpaint: glossy; steel: brushed; chrome: a mirror).
Own maps: "picture": { "color": "c.jpg", "rough": "r.jpg", "metal": "m.jpg" }. Any number: a model (.glb) keeps its own materials.` },
  { zh: ['锈迹斑斑', '生锈', '锈迹', '铁锈', '做旧', '斑驳', '风化', '污渍', '磨损', '脏'], en: ['rusty', 'rust', 'patina', 'weathered', 'worn', 'grime', 'grimy', 'dirty', 'aged'], ask: ['picture'], uses: ['picture'], text: `[rust, dirt, wear | "picture", "skin"]
Not a finish: own pictures carry it, { "id": "door", "box": [1, 2, 0.1], "at": [0, 1, 0], "picture": { "color": "rust.jpg", "normal": "rust_n.jpg", "rough": "rust_r.jpg", "tile": 1 } }.
Worn surfaces with relief by a word: "skin": "metal", "concrete", "dirt", "cobble". A model (.glb) brings its own.` },
  { zh: ['亮晶晶', '钻石', '宝石', '水晶', '晶莹', '闪亮'], en: ['diamond', 'gem', 'gems', 'gemstone', 'sparkle', 'sparkly', 'glitter'], ask: ['finish'], uses: ['finish'], family: 'crystal', text: `[gems | "finish": crystal, ice]
{ "id": "gem", "sphere": 0.3, "at": [0, 1, 0], "finish": "crystal", "color": "#9fd8ff" } (clear, bends light, rainbow edges); "ice" is softer, "glass" plain.
Glitter (many tiny points that flash): not a finish; plain Three.js (dango three).` },
  { zh: ['贴花', '弹孔', '脚印', '印记', '涂鸦', '标记'], en: ['decal', 'decals', 'bullet holes', 'bullet hole', 'footprints', 'graffiti'], ask: ['mark'], alone: true, text: `[marks on surfaces (decals) | sim.mark]
In the rules: export function tick(sim) { if (sim.tapped('action')) sim.mark('hole', sim.look(50)); } (a hole where the player looks). Marks: hole, scorch, splat, foot, crack, arrow, circle, or a picture of your own: sim.mark('logo.png', [x, y, z]) (in "assets").
Size, colour, turn, life: { size, color, turn, life }; they bend with the ground and move with the thing; the newest 400 stay (dango more).` },
  { zh: ['石头浮雕', '建筑外墙', '石墙', '砖墙', '石材', '石头', '砖块', '瓦片', '瓷砖', '水泥', '混凝土', '鹅卵石', '石板', '浮雕', '灰泥', '石膏', '抹灰', '榻榻米', '楼房', '金属板', '屋顶', '泥土', '土路', '沙地', '沙滩', '沙子', '草地', '草坪', '沥青', '柏油', '雪地', '砖'], en: ['stone wall', 'brick wall', 'bricks', 'brick', 'stone', 'cobblestone', 'cobble', 'concrete', 'plaster', 'tiles', 'roof tiles', 'relief', 'tatami', 'dirt', 'sand', 'sandy'], ask: ['skin'], uses: ['skin'], text: `[relief surfaces | "skin"]
A box: { "id": "wall", "box": [6, 3, 0.3], "at": [0, 1.5, 0], "skin": "brick" }: stone, brick, wood, plaster, roof have relief; also grass, planks, crate, cobble, concrete, metal, tiles, asphalt, dirt, sand, snow, tatami, building; "color" tints them.
Own pictures instead: "picture" (normal maps); one of "skin", "finish" and "picture" on a thing.` },
  { zh: ['粒子系统', '粒子特效', '粒子效果', '魔法特效', '火焰', '烟雾', '火花', '粒子', '蒸汽', '水汽', '传送门', '光柱'], en: ['particle system', 'particles', 'particle', 'vfx', 'sparks', 'smoke', 'flames'], ask: ['effect'], alone: true, text: `[particles and effects | kind "effect", "weather"]
By a word: { "id": "f", "kind": "effect", "effect": "fire", "at": [0, 0, 0], "size": 1 }: fire, smoke, steam, sparks, mist, portal, shaft (a sunbeam through a window). In the air all over: "weather": snow, petals, leaves, fireflies, dust, rain (dango mood).
Not there: a particle system of your own (emitters, thousands of points with their own rules); write it in plain Three.js in view.js (dango three).` },
  { zh: ['破碎效果', '可破坏', '破坏效果', '碎裂', '破碎', '粉碎', '爆破'], en: ['destructible', 'destruction', 'shatter', 'fracture', 'breakable', 'break apart'], ask: ['remove'], alone: true, text: `[breaking things | dango import --sim, rules]
Made in Blender, brought over as a film: dango import wall.blend wall.glb --sim 1-90, then { "id": "wall", "file": "wall.glb", "play": true } in "models" (it breaks the same way each time).
In the rules, pieces of your own: sim.remove('wall'), then sim.spawn({ "id": "p1", "box": [0.4, 0.4, 0.2], "at": [0, 1, 0], "mass": 1 }) for each piece. Not there: cutting a thing apart where it is hit.` },
  { zh: ['细节层次', '多级细节', '减面'], en: ['lod', 'level of detail', 'levels of detail', 'polygon count', 'decimate'], ask: ['faces'], alone: true, text: `[level of detail | not a field]
Not a field. Far things fade into the air: "look": { "view": 260 } (dango land); many copies of one thing are drawn together by themselves.
Fewer triangles for a model: dango import x.blend out.glb --faces 20000.` },
  { zh: ['反向动力学', '骨骼动画', '动作混合', '程序动画', '脚步贴地', '动画'], en: ['inverse kinematics', 'ik', 'procedural animation', 'animation blending', 'foot placement', 'animation', 'animations'], ask: ['clips'], text: `[animation | clips of models, sim.act]
A model's clips are found by name: { "id": "foe", "kind": "walker", "at": [9, 0, -4], "model": "wolf.glb" } plays Idle, Walk, Run, Jump by itself; sim.act('foe', 'Attack') plays one once; "play": true in "models" runs a scenery model's clips.
Not there: inverse kinematics (feet on steps, hands on a ledge) or blending clips by hand; for that, plain Three.js in view.js (dango three).` },
  { zh: ["大理石纹", "大理石", "汉白玉", "抛光石材"], en: ["marble"], ask: ['finish'], uses: ['finish'], family: 'marble', alone: true, text: `[marble (大理石) | "finish": "marble"]
{ "id": "marble1", "box": [1, 1, 1], "at": [0, 0.5, 0], "finish": "marble" }: polished stone with veins, a little clear coat; "color" tints it.
On a model, by object or material name: { "Floor": "marble" } in "finish" of "models". One finish per thing, not with "skin" or "picture".` },
  { zh: ["天鹅绒", "丝绒", "绒面", "绒布", "法兰绒"], en: ["velvet", "velour", "plush"], ask: ['finish'], uses: ['finish'], family: 'velvet', alone: true, text: `[velvet (天鹅绒) | "finish": "velvet"]
{ "id": "velvet1", "box": [1, 1, 1], "at": [0, 0.5, 0], "finish": "velvet" }: soft and matte, brighter at the edges; "color" tints it.
On a model, by object or material name: { "Sofa": "velvet" } in "finish" of "models". One finish per thing, not with "skin" or "picture".` },
  { zh: ["丝绸", "绸缎", "缎面", "缎子", "丝滑"], en: ["silk", "satin"], ask: ['finish'], uses: ['finish'], family: 'silk', alone: true, text: `[silk (丝绸) | "finish": "silk"]
{ "id": "silk1", "box": [1, 1, 1], "at": [0, 0.5, 0], "finish": "silk" }: smooth, a sheen that moves with the light; "color" tints it.
On a model, by object or material name: { "Curtain": "silk" } in "finish" of "models". One finish per thing, not with "skin" or "picture".` },
  { zh: ["皮沙发", "真皮", "皮革", "皮质", "皮面"], en: ["leather"], ask: ['finish'], uses: ['finish'], family: 'leather', alone: true, text: `[leather (皮革) | "finish": "leather"]
{ "id": "leather1", "box": [1, 1, 1], "at": [0, 0.5, 0], "finish": "leather" }: fine grain, a little shine; "color" tints it.
On a model, by object or material name: { "Seat": "leather" } in "finish" of "models". One finish per thing, not with "skin" or "picture".` },
  { zh: ["塑料感", "塑料", "塑胶"], en: ["plastic"], ask: ['finish'], uses: ['finish'], family: 'plastic', alone: true, text: `[plastic (塑料) | "finish": "plastic"]
{ "id": "plastic1", "box": [1, 1, 1], "at": [0, 0.5, 0], "finish": "plastic" }: half gloss under a light clear coat; "color" tints it.
On a model, by object or material name: { "Toy": "plastic" } in "finish" of "models". One finish per thing, not with "skin" or "picture".` },
  { zh: ["橡胶", "胶皮"], en: ["rubber"], ask: ['finish'], uses: ['finish'], family: 'rubber', alone: true, text: `[rubber (橡胶) | "finish": "rubber"]
{ "id": "rubber1", "box": [1, 1, 1], "at": [0, 0.5, 0], "finish": "rubber" }: matte with a soft sheen; "color" tints it.
On a model, by object or material name: { "Grip": "rubber" } in "finish" of "models". One finish per thing, not with "skin" or "picture".` },
  { zh: ["陶瓷", "瓷器", "白瓷", "釉面", "瓷"], en: ["porcelain", "ceramic", "ceramics", "glazed"], ask: ['finish'], uses: ['finish'], family: 'porcelain', alone: true, text: `[porcelain (陶瓷) | "finish": "porcelain"]
{ "id": "porcelain1", "box": [1, 1, 1], "at": [0, 0.5, 0], "finish": "porcelain" }: a glossy glaze; "color" tints it.
On a model, by object or material name: { "Vase": "porcelain" } in "finish" of "models". One finish per thing, not with "skin" or "picture".` },
  { zh: ["冰块", "冰面", "冰雕", "冰晶", "冰"], en: ["ice", "icy"], ask: ['finish'], uses: ['finish'], family: 'ice', alone: true, text: `[ice (冰) | "finish": "ice"]
{ "id": "ice1", "sphere": 1, "at": [0, 1, 0], "finish": "ice" }: clear like glass, softer, frosty; throws no shadow; "color" tints it.
On a model, by object or material name: { "Block": "ice" } in "finish" of "models". One finish per thing, not with "skin" or "picture".` },
  { zh: ["碳纤维", "碳纹", "碳素"], en: ["carbon fiber", "carbon fibre", "carbon"], ask: ['finish'], uses: ['finish'], family: 'carbon', alone: true, text: `[carbon (碳纤维) | "finish": "carbon"]
{ "id": "carbon1", "box": [1, 1, 1], "at": [0, 0.5, 0], "finish": "carbon" }: woven carbon fibre under lacquer; "color" tints it.
On a model, by object or material name: { "Hood": "carbon" } in "finish" of "models". One finish per thing, not with "skin" or "picture".` },
  { zh: ["火山熔岩", "岩浆", "熔岩"], en: ["lava", "magma", "molten rock"], ask: ['finish'], uses: ['finish'], family: 'lava', alone: true, text: `[lava (岩浆) | "finish": "lava"]
{ "id": "lava1", "box": [1, 1, 1], "at": [0, 0.5, 0], "finish": "lava" }: a dark crust with slowly moving glowing cracks; it shines by itself; "color" tints it.
On a model, by object or material name: { "Ground": "lava" } in "finish" of "models". One finish per thing, not with "skin" or "picture".` },
  { zh: ["全息投影", "全息影像", "科幻投影", "全息"], en: ["hologram", "holographic", "holo"], ask: ['finish'], uses: ['finish'], family: 'hologram', alone: true, text: `[hologram (全息) | "finish": "hologram"]
{ "id": "hologram1", "box": [1, 1, 1], "at": [0, 0.5, 0], "finish": "hologram" }: glowing see-through lines that run; throws no shadow; "color" tints it.
On a model, by object or material name: { "Screen": "hologram" } in "finish" of "models". One finish per thing, not with "skin" or "picture".` },
  { zh: ["能量护盾", "防护罩", "能量罩", "护盾", "力场"], en: ["force field", "energy shield", "forcefield", "shield"], ask: ['finish'], uses: ['finish'], family: 'shield', alone: true, text: `[shield (护盾) | "finish": "shield"]
{ "id": "shield1", "sphere": 1, "at": [0, 1, 0], "finish": "shield" }: a honeycomb force field, brighter at the rim and where something touches it; throws no shadow; "color" tints it.
On a model, by object or material name: { "Dome": "shield" } in "finish" of "models". One finish per thing, not with "skin" or "picture".` },
  { zh: ['下雨', '雨天', '暴雨', '雷雨', '雷电', '闪电', '下雪', '雪天', '雪景', '落叶', '花瓣', '樱花', '萤火虫', '沙尘', '风沙', '刮风', '大风', '天气', '灰尘', '尘土', '雨'], en: ['rain', 'rainy', 'storm', 'thunder', 'lightning', 'snow', 'snowy', 'falling leaves', 'petals', 'cherry blossoms', 'fireflies', 'dust', 'wind', 'weather'], ask: ['weather'], text: `[weather | "weather", "moods"]
{ "weather": "rain" }: rain (wets the ground: puddles that mirror), storm, snow (covers what faces up), fog, petals, leaves, fireflies, dust, lightning, wind; amounts: { "weather": { "rain": 1, "fog": 0.4 } } (dango mood).
Changing while playing: { "moods": { "storm": { "sky": "storm", "weather": "rain" } } } in scene.json and sim.mood('storm') in the rules; it blends over 1.5 s.` },
  { zh: ['暖色调', '冷色调', '色调', '饱和度', '鲜艳', '对比度', '高对比', '曝光', '亮度', '调色', '色彩', '电影感', '泛光', '辉光'], en: ['color grading', 'colour grading', 'lut', 'saturation', 'vivid', 'contrast', 'warm tone', 'cold tone', 'cool tone', 'brightness', 'exposure', 'tone mapping', 'cinematic', 'bloom'], ask: ['look'], text: `[colour of the picture | "look"]
{ "look": { "warm": 0.3, "vivid": 1.2, "contrast": 1.1, "exposure": 1, "bloom": 1 } }: warm -1 (cold) to 1 (warm), vivid 0 (grey) to 3, contrast, exposure, bloom (bright parts glow); "tone": "film" or "soft"; "look": "cinema" for a tested film look (dango mood).
No LUT files. A whole look by a word: "style" (film, noir, dream...).` },
  { zh: ['环境光遮蔽贴图', 'ao贴图', '高光贴图', '镜面贴图', '自发光贴图', '金属度贴图', '粗糙度贴图', '透明贴图', '镂空贴图', '贴图平铺', 'pbr贴图', '镂空', '平铺'], en: ['ao map', 'ambient occlusion map', 'occlusion map', 'specular map', 'emissive map', 'metalness map', 'roughness map', 'alpha map', 'cutout', 'tiling', 'pbr', 'pbr textures', 'texture maps'], ask: ['picture'], uses: ['picture'], text: `[texture maps | "picture"]
{ "id": "wall", "box": [4, 3, 0.2], "at": [0, 1.5, 0], "picture": { "color": "w.jpg", "normal": "w_n.jpg", "rough": "w_r.jpg", "metal": "w_m.jpg", "tile": 2 } }; "cutout": true makes it see-through where the picture is; "glow": 2 makes the picture shine.
Not there: AO, specular, height and separate emissive maps. A model (.glb) keeps all its own maps.` },
  { zh: ['赛博朋克', '霓虹都市', '雨夜街道', '雨夜'], en: ['cyberpunk', 'neon city', 'rainy night'], ask: ['neon'], text: `[rainy neon night | "sky", "weather", kind "neon", "look"]
{ "sky": "night", "weather": "rain" } (wet streets mirror by themselves); signs: { "id": "n", "kind": "neon", "text": "酒場", "at": [0, 3, -4], "color": "#ff4fa3" }; more mirror and glow: { "look": { "reflect": 1, "bloom": 1.5 } }.
Lamps that light the street: { "id": "l", "kind": "light", "at": [0, 3, 0], "color": "#ffd9a0", "power": 2 }.` },
];
const HAN = /\p{Script=Han}/u, terms = CARDS.flatMap((c) => [...c.zh.map((t) => [t, c, true]), ...c.en.map((t) => [t, c, false])]).sort((a, b) => b[0].length - a[0].length);
/** Two looks asked for together that one thing cannot have: said first, with the way round it. Only what check says too. */
export function clash(cards) {
  const u = new Set(cards.flatMap((c) => c.uses ?? [])), one = ['finish', 'skin', 'picture'].filter((k) => u.has(k));
  if (one.length > 1) return `(on one thing only one of "skin", "finish" and "picture" (check says so); on different things each works: the other on a thin box just in front of it, or a model (.glb) with its own materials)`;
  const kinds = [...new Set(cards.map((c) => c.family).filter(Boolean))]; if (kinds.length > 1) return `(one "finish" per thing: ${kinds.map((k) => `"${k}"`).join(' and ')} go on different things, a box each, one just inside or over the other, or on the parts of one model: "finish": { ${kinds.slice(0, 2).map((k, i) => `"Part${i + 1}": "${k}"`).join(', ')} })`;
  if (cards.some((c) => c.ask[0] === 'shadow') && cards.some((c) => ['glass', 'crystal', 'ice', 'hologram', 'shield'].includes(c.family))) return '(together: a thing with a see-through finish (glass, frosted, crystal, ice) or a shining one (hologram, shield) throws no shadow while playing)';
  if (u.has('glow') && (u.has('finish') || u.has('picture'))) return `(together on one thing: "glow" does not light a "finish" or a "picture". A finish that shines: "lava", "hologram", "shield"; light through frosted glass: a glowing thing just behind it; a picture that shines: "picture": { "color": "a.png", "glow": 2 })`;
  return null;
}
/** What is left of a question once the names the cards matched are taken out: the other half of it, for the manual. */
export function leftover(asked, cards) {
  let left = ` ${asked.toLowerCase()} `; for (const [t, c, zh] of terms) if (cards.includes(c)) left = zh ? left.split(t).join(' ') : left.replace(new RegExp(`(^|[^\\p{L}\\p{N}])${t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?=$|[^\\p{L}\\p{N}])`, 'gu'), ' '); return left.trim();
}
/** The cards a question is about, the best first (the longest name it matched), at most three. */
export function cardsFor(asked) {
  const text = asked.toLowerCase(), words = text.split(/[^\p{L}\p{N}]+/u).filter(Boolean), out = []; let left = text;
  for (const [t, c, zh] of terms) { const hit = zh ? left.includes(t) : t.split(' ').every((w) => words.includes(w)) && !HAN.test(t); if (!hit) continue; if (zh) left = left.split(t).join(' '); if (!out.includes(c)) out.push(c); if (out.length === 3) break; }
  return out;
}
