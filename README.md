# 胖胖小游戏

三款以英短乳白「胖胖」为主角的网页小游戏，放在同一个页面里。在线版使用原生 JavaScript，直接打开就能玩。

[在线玩](https://hicojuxy.github.io/punpun-minis/)　·　[备用站](https://punpun-minis.arisenpin512.chatgpt.site/)

- **俄罗斯胖胖块**：七种长条猫。经典、四十行冲刺、慢慢堆三种玩法；换猫、预告三只、胖胖坐扁最底下两行。
- **胖胖切西瓜**：划屏切水果，别碰到胖胖。经典、一分钟抢瓜、夏日发呆；黄金西瓜和冰镇西瓜。
- **胖胖扫雷**：被窝里藏着睡觉的胖胖。小窝、客厅、整间屋子、每日一窝；每张图都能推理出来，不用猜。

三个游戏共用十二张贴纸。最高分、贴纸和没玩完的局存在浏览器里。

## 离线和手机

[打开单文件版](https://hicojuxy.github.io/punpun-minis/lite/)，也可以在合集首页点「下载离线版」，用浏览器打开保存的 HTML。图片、逻辑和音效都在文件里。不同站点各自保存分数和进度。

- 方块可以用两排触控按钮或手势操作。转屏时自动暂停。
- 切水果支持快速划过、松手补判和多指操作。
- 扫雷可长按放鱼干。大图可以缩放和拖动，拖动时不会翻格。

普通网页直接从源码运行。修改后运行 `npm install` 和 `npm run bundle` 更新 `lite/index.html`，打包工具仅在生成离线版时使用。

个人主页的 [punpunmaau.com/minis](https://punpunmaau.com/minis/) 用的就是这份 `lite/index.html`。以后只改这个仓库，再把它复制到主页仓库的 `public/minis/index.html`。

## 本地打开

```bash
python3 -m http.server 8000
```

## 测试

```bash
npm test
```

## 文件

- `js/*-core.js` 规则，不碰画面，`test/` 里测的就是它们
- `js/blocks.js` `js/slice.js` `js/mines.js` 各自的画面和操作
- `js/main.js` 换页、暂停、按钮、主循环；`js/home.js` 首页和贴纸册
- `js/art.js` 所有画出来的东西；`js/audio.js` 现场合成的音效；`js/fx.js` 碎片和浮字
