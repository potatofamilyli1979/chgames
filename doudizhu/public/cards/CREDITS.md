# 牌面素材来源

扑克牌正面（52 张 + 大小王）来自 AustinGabriel 的公开领域 / CC0 项目：

- 项目：https://github.com/AustinGabriel/Public-Domain-and-CC0-Playing-Cards
- 许可：CC0 1.0 Universal（见本目录 `LICENSE.txt`）

该项目以 CC0 发布，可用于商业和非商业用途，不要求署名。原始 SVG 文件按本项目的“花色-点数”命名规则重命名，图案本身未修改，仍保留在本目录中。

为了避免浏览器首次加载 54 张大体积 SVG 造成牌面空白，运行时额外提供了由这些 SVG 导出的 320×448 WebP 文件（质量 82）。WebP 文件只改变分辨率和编码格式，牌面图案本身没有改动；牌面放大显示时使用这些 WebP 文件。

牌背、头像、界面、BGM 和音效仍由本项目自行制作。


## 手机大角标牌面

`public/cards/mobile/` 是从上述原始 SVG 派生的手机专用牌面（54 张 320×448 WebP）：中心点数/人物图案缩放到 75%，左上和右下角标放大到 190%，用于手机竖屏重叠手牌和横屏布局。原始 SVG 未修改；生成脚本为 `scripts/generate-mobile-card-faces.py`。
