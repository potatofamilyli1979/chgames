棋牌大厅 · 首页（网页）
======================
这是“游戏大厅 → 选择游戏”的网页入口，纯静态 HTML/CSS，不需要构建或后端。

文件：
- index.html          生产首页（样式全部内联，无 JavaScript）
- assets/bg.webp      2560×1440 夜景背景（由设计稿 bg.png 导出）
- assets/doudizhu.webp / mahjong.webp / xiangqi.webp  1024×1024 卡片插画
- assets/weiqi.webp                                  1024×1024 围棋卡片插画（已开放）
- assets/wuziqi.webp                                 1024×1024 五子棋卡片插画（已开放）
- assets/dafuweng.webp                               1024×1024 大富翁插画（已开放）
- assets/favicon.svg  圆章“棋”图标
- bg.png、img_*.png   原始设计稿位图，在当前工作区保留作源文件；生产首页不引用（未纳入生产构建）

交互：
- 「斗地主」是链接，指向同级目录 doudizhu/（部署时为 /doudizhu/）。
- 「中国象棋」是链接，指向同级目录 xiangqi/（部署时为 /xiangqi/）。
- 「麻将」是链接，指向同级目录 mahjong/（部署时为 /mahjong/），文案为「国标麻将 · 八番起和 截和制」。
- 「大富翁」是链接，指向同级目录 dafuweng/（部署时为 /dafuweng/），文案为「中华名城 · 置业经营 富甲天下」。
- 「围棋」是链接，指向同级目录 weiqi/（部署时为 /weiqi/），文案为「黑白对弈 · 纵横十九道 落子无悔」，按钮「开始游戏」。
- 「五子棋」是链接，指向同级目录 wuziqi/（部署时为 /wuziqi/），文案为「五子连珠 · 轻松开局 妙手连珠」，按钮「开始游戏」。
- 顶部头像/金币/设置和底部任务/活动/排行榜/商城均为占位；底部首页当前高亮。
- 没有 JavaScript。

响应式：
- 桌面（>768px）：竖卡按三列排布（当前六张卡为两行），底部五项导航。
- 平板/小桌面（769–1100px 且高度>560px）：保持三列，卡片等比缩小，避免换行。
- 手机竖屏（≤768px）：卡片改为左图右文纵向排列，底部导航吸底并显示首页/任务/活动三项。
- 手机横屏（orientation: landscape，且视口高度≤560px、宽度≤1000px）：三列两行横卡（左图右文），六张卡全部可见；导航改为普通页脚并显示五项；高度≤360px 时隐藏卡片说明文字。
- 使用 safe-area inset、100dvh 和 viewport-fit=cover 适配刘海屏/底部安全区。

本地预览（需要和斗地主、象棋、麻将、大富翁、围棋、五子棋六个子目录一起放在服务器根目录）：
  cd /var/www/chgames    # 或任意临时目录
  python3 -m http.server 8000
然后打开 http://localhost:8000/；斗地主入口为 http://localhost:8000/doudizhu/，象棋入口为 http://localhost:8000/xiangqi/，麻将入口为 http://localhost:8000/mahjong/，大富翁入口为 http://localhost:8000/dafuweng/，围棋入口为 http://localhost:8000/weiqi/，五子棋入口为 http://localhost:8000/wuziqi/。

斗地主、象棋、麻将、大富翁、围棋、五子棋的网页构建与整体部署说明见 ../doudizhu/README.md、../xiangqi/README.md、../mahjong/README.md、../dafuweng/README.md、../weiqi/README.md、../wuziqi/README.md 和 ../README.md。
