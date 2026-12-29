# @vadu/swarm-reveal

在浏览器里按区块绘制真实 DOM。无运行时依赖，导入时不读取页面。适合产品首页、作品集和文档介绍页。需要支持 CSS mask、IntersectionObserver 和 ES2022 的现代浏览器。

## 使用本地包

在 Vadu 的 `website/` 目录执行 `bun install --frozen-lockfile`，随后在 `packages/swarm-reveal/` 执行 `bun pm pack --destination /tmp`。在目标项目运行 `bun add /tmp/vadu-swarm-reveal-0.1.0.tgz`。没有打包器时，直接将包内 `dist/index.js` 和 `src/style.css` 放到同一静态目录，使用 `<link rel="stylesheet">` 和 `<script type="module">` 加载。

```html
<main id="product">
  <section data-section data-intro>
    <h1 data-scale="0.7">从这里开始</h1>
    <p>打开页面，光标开始绘制。</p>
  </section>
  <section data-section>
    <hr />
    <article data-frame><h2>第一张卡片</h2></article>
    <article data-frame data-delay="350"><h2>第二张卡片</h2></article>
  </section>
</main>
```

```js
import { createSwarmReveal } from '@vadu/swarm-reveal';
import '@vadu/swarm-reveal/style.css';

const swarm = createSwarmReveal(document.querySelector('#product'), {
  cursors: 5,
  speed: 1.15,
  names: ['Ari', 'Lee', 'Noa', 'Sam', 'Jo'],
});
```

在内容挂载后调用。React 可以在 `useLayoutEffect` 中创建实例并 `return swarm.destroy`。同一根节点再次初始化会销毁前一个实例。`swarm.finish(section)` 立即显示指定区块，省略参数时显示所有区块。`swarm.destroy()` 同时移除监听器和观察器。销毁后可以重新初始化。

## 标记与配置

| 选项                           | 行为                                                                                                                                         |
| ------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------- |
| `sections`                     | 默认匹配根下的 `[data-section]`，找不到时把根当作单个区块。建议使用互不嵌套的块级容器。                                                      |
| `playedSections`               | 可选的 `Set<string>`。区块开始播放时写入唯一的 `data-section` 值，重新挂载时传入同一个集合即可跳过已播放区块。                               |
| `intro`                        | 默认 `[data-intro]`，无匹配时自动播放首段。其余区块在进入视口时各播放一次。首屏内的区块随首段一起播放，无需滚动。                            |
| `targets`                      | CSS 选择器，默认匹配 `[data-frame]`、`[data-type]`、标题、段落、列表项、summary、hr、图片、视频、按钮和链接。`data-rv-skip` 排除节点及后代。 |
| `cursors` / `names` / `colors` | 每区块默认 5 支光标，上限 24。名称和 CSS 颜色按数组顺序分配，颜色循环使用。                                                                  |
| `speed`                        | 正数，默认 1。2 表示两倍速度。                                                                                                               |
| `scrollRoot` / `rootMargin`    | 自定义滚动容器和 IntersectionObserver 边距。默认跟随浏览器视口。                                                                             |
| `allowTouch`                   | 默认关闭触屏、粗指针、无悬停设备上的动画。设为 true 仍尊重减少动态效果偏好。                                                                 |

`data-type` 支持 `text`、`box`、`media`、`line`。`data-frame` 等同于 `box`。用 `hr` 或独立线条节点标记分隔线。`data-delay` 是相对于本段开场的最早启动时间，单位为毫秒。`data-scale` 为文本输入阶段的起始缩放比例，范围为 0 到 1 之间，建议用在块级标题上。

原节点在绘制期间保留布局和事件。点击或聚焦直接完成当前区块，调整浏览器窗口会完成正在播放的区块。区块开始时测量一次，图片建议预留宽高。动态替换整段内容后可重新挂载。暂不追踪布局持续变化、跨行内联链接的独立排版、竖排文字或复杂变换。普通 HTML 建议提前加载样式并尽早初始化，延迟加载脚本可能先显示正文。

## 来源与许可

本包按仓库 MIT 许可证发布。交互参考 [Winc](https://winc.si/zh-cn/) 和 [Dhvanil Patel 的 swarm-cursors](https://github.com/DhvanilPatel/swarm-cursors)，后者 README 提及 Joel Califa 的 Swarm 并说明尚未提供复用许可。本包独立实现 DOM 遮罩、调度和光标图形，未包含上述项目的脚本或素材。

## 开场与绘制动作

传入 `orbit: { logo: './logo.png', duration: 1420 }` 启用全屏 Logo 环绕开场。默认关闭。可通过 `--rv-backdrop` 设置开场背景色。首次滚动、按下指针或聚焦可跳过开场。触屏和减少动态效果设置同样适用。

`data-type="border"` 会沿目标外接矩形描边。相同区块内给多个 `data-frame` 添加相同的 `data-repeat="cards"`，后续选框会从第一张卡片的位置拖出，可配合 `data-delay` 错开。短文本逐字测量，超过 140 个 UTF-16 代码单元的段落使用逐行遮罩以控制测量开销。
