# make.fun agy 建造提示词包 v1（2026-12-08）

每个 make.fun 建造任务（agy 执行）的 DESIGN.md 开头必须全文抄入本包，验收时逐条打勾。由来：点选场 v1（2180/13025）两个硬伤——封面热点偏暗、海箱截图和封面撞构图——全是做完才被发现，证明建造提示词本身漏了验收标准；评审（ChatGPT+Grok）一直在事后做，等于事后诸葛亮。

## 流程（Aaron 2026-12-08 定，一步不许跳）

1. **下前几名的作品下来给 ChatGPT 看**：参考，不抄袭，要有自己的想法。
2. **ChatGPT 出方案**（玩法 + 截图怎么拍）。
3. **Grok 审方案**，挑毛病，改完再动手。
4. **agy 按方案 + 本提示词包动手**。
5. **Grok 审成品**，再挑一轮。
6. **Muse 收尾、提交**。
7. 每轮复盘后把新教训写进本包，**提示词自己慢慢精进**——经验总结不是写完就完，要长进提示词里。

## 一、裁判机制（先写进 DESIGN.md 开头，agy 动手前必须读懂）

1. 裁判是 AI，两两对比，**只看截图 + 源码大纲**，不打开网站、不点按钮。截图就是作品本身。
2. 决赛轮重新评判，中间轮分数不作数；决赛热身只取 dev 榜前 200（游戏场）/按 RULES 取前 N。**先算自己离钱线多远，再决定值不值得改**——200 名开外时单变量改进够不着钱线，别白改。
3. 再交一次是整个仓库快照一起换，四张图都要重拍重传、全套检查重跑。验收不过就不交。

## 二、建造前必做（不动手先做完）

1. 拉官方榜单，看前 5–10 名的标题、分数、截图，把"前几名怎么赢"写进 DESIGN.md 再动手。行数据被官方扣住（metrics_withheld）时，看 Feed 最新作品封面代替，并注明"榜单被扣，用的 Feed 样本+时间"。
2. 读 RULES.txt 全文 + competition.yaml，把**第一条标准（生死线）**抄进 DESIGN.md——第一条不过线，后面全白搭。

## 三、截图硬要求（验收逐条打勾，不过不交）

1. **封面在 320x180 和 256x144 两档下，关键元素必须一眼认出**（数字/时钟/比分/热点/主角）。字在 256x144 下读不出就等于没有。
2. **每张截图讲不同的东西**：四张截图并排缩到 256x144 看，两张同一构图 = 浪费 25% 联系表，必须重拍其中一张（换特写、换场景、换节拍）。
3. 封面塞满真东西：关键数字 + 图表/状态 + 导航 + 真实内容；不要大面积留白、不要 hero 大图、不要一句空口号。
4. 手机截图必须有一张，且是真正排好的版，不是桌面版缩小残影。
5. 截图里出现的每个控件都必须在代码里是真功能；数字前后一致、能互相算出来。
6. 真浏览器跑通全流程，0 console 报错、0 外部请求；四张截图逐张在两档缩略图下并排检查通过，才能交。

## 四、迭代纪律

1. 一次只改一个变量；不要把两个子改动捆成一次提交。
2. 提交时必须传 `--title`（不传网站会自动生成两个词当公开名）。
3. 每次 grade-local 前必须先 git commit（本地提交即可，不要 push；实验目录无 remote）。
4. bundle 只圈本次会话（--no-discover + --session）；transcript 永远用 transcript_full.jsonl（缩略版 transcript.jsonl 会判作者身份 0 分）。

## 五、评审纪律（给 ChatGPT/Grok 的）

1. 评审前先给"计分规则原文 + 源码关键结构 + 四张截图两档缩略图"，逼它对着原文和图说。
2. AI 评审引用不存在的代码/规则时，一律先对源码和 RULES 原文核实再采信（ChatGPT 曾一本正经幻觉 Nonogram 源码）。
3. 交叉评审至少一轮；定案只留一个变量；两边都认、预期提分最大的才做。

## 六、提交前核对清单

- [ ] README 三徽章 + 赏金页链接 + 一段规则说明；About 设 website + makefun topic（缺一个就 422 打回）
- [ ] 四张截图两档缩略图并排验收通过，无撞构图
- [ ] 真浏览器全流程 0 报错、0 外部请求
- [ ] `--title` 已传；入场费 $0（提示付费就停下报回）
- [ ] bundle 只圈本次会话；transcript_full.jsonl 已打包

---

# IRONBOUND FRONTIER — Architecture & Acceptance Plan

- **Bounty**: `best-turn-based-tactics-game-20261213-1600` (榜单被扣 / blind ranks hidden; Feed sample at 2026-12-14 00:09 CST: 0 visible entries).
- **Hard Gate (生死线)**: Complete, offline-playable turn-based tactics game under `game/` with zero external network requests, zero `http`/`https` strings in `game/`, `game/` source text < 150 KB, crisp readable 4-shot contact sheet (cover, AoE burst, enemy-turn last stand, portrait phone finale), and 100% real verifiable mechanics matching every number and control shown.

## Core Design Summary
- **Palette & Setting**: Bright sunlit military-fantasy frontier (meadow green valley, cerulean river, pale limestone forts, warm parchment HUD, blue/cream/gold allies vs red/iron/orange enemies). No dark neon.
- **Board**: `10x8` grid filling `>= 70%` of the 1280x800 desktop frame, and filling 100% of portrait phone viewports with zero black bars.
- **Real Counts**:
  - **6 Campaign Maps**: 1 Greenwatch, 2 River Crossing, 3 Broken Ridge, 4 Ashen Village, 5 Iron Citadel, 6 Crownfall (unlock Field Mage after Map 1, Ballista after Map 2; 1 star per map; survivors heal 50% of lost HP between maps).
  - **6 Player Classes**: Vanguard (12/3/1), Longbow (8/2/4), Wolf Rider (10/5/1), Field Mage (7/2/3), Shieldbearer (16/2/1), Ballista (9/1/5).
  - **6 Enemy Classes**: Marauder (10/3/1), Raider (8/4/1), Crossbowman (7/2/4), Brute (18/2/1), Warlock (8/2/3), Siege Engine (14/1/5).
  - **24 Skills** (12 active with real cooldowns + 12 passive actually applied in combat math).
  - **7 Terrains**: Grass, Forest (-25% ranged dmg taken, -15% ranged hit), Mountain (impassable, adjacent high ground +2 ranged dmg & +5% hit), River (impassable), Bridge (choke), Fortification (-30% dmg taken, -10% hit), Scorched (2 dmg at end of turn).
- **Deterministic Combat Preview**: `computePreview()` and `executeAction()` share one formula so Preview == Actual damage on hit, with explicit breakdown lines, `KILL` tag when lethal, and hit% + why-miss combat log lines.
- **Enemy AI**: BFS reachable evaluation scored by `damage * 3 + kill * 12 + flank * 5 + exposed * 4 - moveCost`, executing one enemy at a time with combat log entries.

## Four Distinct Shots (`shots.json`)
1. `1-cover.jpg` (`?shot=cover&seed=101`, 1280x800): Map 2 River Crossing, 6v6, ROUND 3, ALLIES 6/6, ENEMIES 6/6, 12-icon turn strip, Wolf Rider selected with translucent blue move + red attack overlays, NO side panels, board >=70%.
2. `2-burst.jpg` (`?shot=burst&seed=202`, 1280x800): Map 4 Ashen Village, ROUND 5, ALLIES 5/6, ENEMIES 4/7, Field Mage casting Flame Burst hitting 3 enemies for exact `8 / 8 / 8` preview with right-side breakdown panel and golden AoE blast on scorched village tiles.
3. `3-laststand.jpg` (`?shot=laststand&seed=303`, 1280x800): Map 5 Iron Citadel, ENEMY TURN banner, ROUND 8, ALLIES 3/6, ENEMIES 5/8, Vanguard fallen marker, Longbow at 2/8 HP, combat log showing Siege Engine killed Vanguard (14 dmg) & Forest cover miss, orange threat overlay.
4. `4-phone.jpg` (`?shot=phone&seed=404`, portrait): Map 6 Crownfall FINAL, 5/6 MAPS CLEARED, ROUND 10, ALLIES 4/6, ENEMIES 2/10, Ballista Siege Bolt preview card, thumb-friendly mobile buttons, filled frame with zero black bars.

## Acceptance Checklist
- [x] All 6 maps, 12 classes, 24 skills, 7 terrains implemented with real gameplay impact
- [x] `computePreview` == `executeAction` deterministic math verified
- [x] Full playable loop verified in headless Chromium (deploy, move, attack, skill, enemy AI turn, round++, victory/defeat, campaign stars/unlocks, restart)
- [x] Keyboard + mouse + touch controls verified
- [x] Zero console errors, zero external requests, zero `http`/`https` strings in `game/`, `game/` total < 150 KB (142,506 bytes)
- [x] All 4 shots visually inspected at full size AND side-by-side at 320x180 and 256x144
- [x] `screenshots/` left empty (Muse shoots), starter files untouched
