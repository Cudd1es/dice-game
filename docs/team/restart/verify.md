# 项目重启验收报告

- 日期：2026-12-22
- 验收人：agy（QA）
- 分支：`Cudd1es/restart-qa`（基于 `Cudd1es/restart-dice-game-project`，提交 `9a84291`）
- 对应方案：`docs/superpowers/plans/2026-12-22-restart.md`
- 验收环境：Node `v26.14.0`、npm `11.21.3`、Vite `5.4.21`（`http://localhost:5173/`，端口启动前确认空闲）、Orca 内置浏览器
- 总体结论：**通过（阻塞 0 项，建议 2 项）**

## 验收标准逐条结果

| 编号 | 验收项 | 结果 | 关键证据 |
|---|---|---|---|
| 1 | 仓库卫生、`AGENTS.md`、无新增依赖 | 通过 | `git ls-files \| grep -E '(^\|/)(node_modules/\|\.DS_Store$)'` 输出为空；`AGENTS.md` 存在；`git diff fd35487 -- package.json` 仅新增 `scripts.test`，无新增依赖 |
| 2 | `npm ci`、`npm run build`、`npm test` | 通过 | `npm ci` 退出码 0；`npm run build`（`tsc && vite build`）退出码 0，产物 `dist/index.html` 无旧 `/src/style.css` 链接；`npm test` 43/43 通过，退出码 0 |
| 3 | 单元测试覆盖面核查 | 通过 | 核对 `tests/dice.test.ts`、`tests/gameState.test.ts`、`tests/resolver.test.ts`、`tests/shop.test.ts`，覆盖方案列出的全部项目 |
| 4 | 浏览器端到端验证与历史 UX 阻塞项复查 | 通过 | 全部场景（初始态、掷骰/多选重掷/次数递减、编排/拖拽排序/结算锁、商店/Face Upgrade/上限/Sold Out/刷新、Continue 清盘、Boss 双规则与横幅、失败与重开）均实测通过 |
| 5 | 控制台错误、页面异常与 404 检查 | 通过 | 全流程 `console.error = 0`、`pageerror = 0`（含 `unhandledrejection`）、16 个网络请求全部 `200`，无 404 |

## 详细证据

### 标准 1：仓库卫生与依赖

- 执行 `git ls-files | grep -E '(^|/)(node_modules/|\.DS_Store$)'`：返回空。
- `AGENTS.md` 存在于仓库根目录（2013 字节）。
- `git diff fd35487 -- package.json`：仅在 `scripts` 中增加 `"test": "node --test tests/*.test.ts"`，`devDependencies` 仍仅含 `typescript` 与 `vite`，无新增依赖。

### 标准 2：安装、构建与单测

- `npm ci`：退出码 0（`added 12 packages in 599ms`）。
- `npm run build`：退出码 0，`tsc` 零报错，Vite 构建产出 `dist/index.html`、`dist/assets/index-COvtJ1Pp.css`、`dist/assets/index-Dk6FRsD_.js`；检查 `dist/index.html` 仅引用构建后的 `/assets/index-*.css` 与 `/assets/index-*.js`，不再包含会在生产环境 404 的 `/src/style.css`。
- `npm test`：退出码 0，43 项测试全部通过（`pass 43, fail 0`，耗时 132.56ms）。

### 标准 3：单测覆盖核查

逐项核对 4 个测试文件，全部覆盖：

- 每种 modifier：`AddModifier`、`MultiplyModifier`、`NextAddModifier`、`GlobalMultiplyModifier`、`StackAddModifier`、`IfEvenNextMultiply`、`IfHighNextAdd`、`IfMaxNextMultiply` 及面级 modifier（`tests/resolver.test.ts`）。
- 每种特殊骰子：`even`、`extreme`、`quad`、`lucky7`、`risky`、`chain`、`double`、`copy` 的面值、名称/类型与特效（`tests/dice.test.ts`、`tests/resolver.test.ts`）。
- 结算链与设计示例：`[Next+2][All x2][6]` 结算结果为 `[1, 3, 12]`，多条件一次性消费（`tests/resolver.test.ts`）。
- 条件 + Copy：Copy Die 结算时按本次复制值判定条件，不读旧值（`tests/resolver.test.ts`）。
- IfMax 判定：覆盖标准 6、Quad 4、升级面至 7 后（6 不再触发、7 触发）及 Copy Die 永不触发（`tests/resolver.test.ts`）。
- 购买校验与骰子上限：缺金币、无目标、无效 ID 均拒绝且不扣款；骰子满 6 颗拒绝购买；Face Upgrade 需指定面且拒绝 Copy Die（`tests/gameState.test.ts`）。
- 重掷规则与奖励：仅托盘未编排且非 Copy Die 可选，空选/重复/超次拒绝；通关按剩余重掷每次 +1 金（`tests/gameState.test.ts`）。
- 目标曲线：普通关 `[8, 10, 13, 15, 20, 23]`，第 5/10 关 Boss 目标 `ceil(普通目标 × 1.25)`（第 5 关 23）（`tests/gameState.test.ts`）。
- Boss 双规则（含并列）：`no-reroll` 初始重掷为 0；`max-zero` 并列最高全归 0、跳过 Copy Die、保留归零骰自身 modifier 且 Copy 复制其最终值、Boss 通关奖励 +5 金（`tests/gameState.test.ts`、`tests/resolver.test.ts`）。
- 固定种子商店与刷新价：同种子生成一致、2 个升级 + 至多 1 颗特殊骰、1 级价格落入约定区间、随关卡递增、刷新价 `3, 5, 8, 12, 17, 22`（`tests/shop.test.ts`）。

### 标准 4：浏览器端到端与历史 UX 阻塞项验证

启动前检查 `lsof -i :5173` 确认端口空闲，启动 `npx vite --port 5173 --strictPort`，使用 Orca 内置浏览器开启 `capture start` 后重载并逐项实测（验收结束后已关闭页面并停止 Vite 进程）：

1. **初始态与 rolling 期 `addSpecialDice`**：
   - 页面显示 `Level: 1`、`Gold: 10`、`Target: 8`、`Rerolls: 2`、`Score: 0`；`#boss-banner` 隐藏；`Roll Dice` 可点击，`Reroll Selected (2)` 与 `Confirm Arrangement` 禁用；`#dice-tray` 与 `#arrangement-zone` 计算样式 `flex-wrap: wrap`。
   - `game.getState()` 返回 3 颗标准骰子（`standard-1..3`，`name: "d6"`，`value: null`）。
   - 在 `rolling` 阶段执行 `game.addSpecialDice('copy')`，骰子数变为 4，托盘渲染骰子数保持 `0`（不提前渲染未掷骰子）。
2. **掷骰 → 多选重掷 → 次数递减**：
   - `game.setSeed(42)` 后点击 `Roll Dice`，进入 `arranging` 阶段，托盘渲染 `[4, 3, 6, ?]`，Copy Die 显示 `?` 与类型标签 `Copy`。
   - 单击 Copy Die 无法选中（`selected: false`，重掷按钮保持禁用）。
   - 单击第 1、2 颗骰子实现多选（再单击可取消选中），点击 `Reroll Selected (2)` 后，第 1、2 颗重掷为 `5, 2`，未选中的第 3 颗保持 `6`；`rerollsLeft` 递减为 `1`，按钮更新为 `Reroll Selected (1)` 且清空选中并禁用。
   - 再次重掷 1 颗后 `rerollsLeft` 归 `0`，按钮禁用且无法再选中托盘骰子。
3. **编排、drop-right 指示线与结算锁（历史阻塞项）**：
   - `game.setDiceValues([4, 5, 6])`，双击托盘骰子移入编排区，单击编排区骰子退回托盘，全部编排后 `Confirm Arrangement` 启用。
   - 在编排区将第 1 颗拖至第 3 颗右半区：`dragover` 时目标元素添加 `.drop-right`，`getComputedStyle(el, '::after')` 为 `content: ""`、`right: -10px`、`width: 4px`、`backgroundColor: rgb(74, 222, 128)`；`drop` 后顺序从 `["standard-1","standard-2","standard-3","copy-4"]` 变为 `["standard-2","standard-3","standard-1","copy-4"]`。
   - 点击 `Confirm Arrangement` 后立即进入 `resolving` 阶段：`#dice-tray` 与 `#arrangement-zone` 加上 `.locked`，所有骰子 `draggable === false`，`Confirm Arrangement` 与 `Roll Dice` 禁用；动画期间尝试点击编排区骰子，已编排数仍为 4、金币未提前变动，无法撤回或重复确认。
   - 结算结束展示 `Total Score: 19` 与奖励明细 `Cleared! 19 / 8. Gold +12 (base 10, overscore 2)`（金币 `10 -> 22`，关卡推进至 2），1.2 秒后自动弹出商店。
4. **商店购买、Face Upgrade（取消与拒绝 Copy）、骰子名称/面值、上限与刷新（历史阻塞项）**：
   - `game.addGold(200)`、`game.openShopWith(['add', 'faceUpgrade', 'quad', 'chain'])`。
   - 侧边栏显示真实骰子名称与面值（`#1 d6: 1 2 3 4 5 6`、`#4 Copy Die: copies previous die` 等，无 id 解析退回 `d6` 的问题）；其余特殊骰子通过 `openShopWith`/`addSpecialDice` 亦确认名称正确（`Even Die`、`Extreme Die`、`Lucky 7 Die`、`Risky Die`、`Double Roll Die`、`Quad Die`、`Chain Die`）。
   - `Face Upgrade` 目标下拉框仅含 `#1 d6`、`#2 d6`、`#3 d6`，已排除 `#4 Copy Die`（`add` 下拉框包含全部 4 颗）。
   - 点击 `Face Upgrade` 的 Buy 打开 6 面选择弹窗后点击 `Cancel`，返回商店、金币仍为 `222`、商品仍保留 4 件；再次购买并选择第 6 面，金币变为 `214`，侧边栏 `#1 d6` 面值更新为 `1 2 3 4 5 7`，提示 `Bought Face Upgrade +1`。
   - 为 `add` 切换目标至 `#2 d6` 时侧边栏 `#2` 高亮，购买后 `#2` 显示 `+2`；买完 `Quad Die` 与 `Chain Die`（达 6/6 上限）后商店显示 `Sold out`。
   - 在 6/6 状态下 `openShopWith(['even'])`，购买按钮显示 `Dice limit reached` 且禁用。
   - 连续点击刷新，价格依次显示 `Refresh (3g)` → `Refresh (5g)` → `Refresh (8g)` → `Refresh (12g)` → `Refresh (17g)`。
5. **Continue 后盘面清空（历史阻塞项）**：
   - 点击 `Continue` 后：`#shop-overlay` 隐藏，`phase` 为 `rolling`，`#dice-tray` 0 颗骰子，`#arrangement-zone` 0 颗骰子，`#resolution-display` 清空且移除 `.active`，`#score-display` 重置为 `Score: 0`，`Roll Dice` 可用、`Confirm Arrangement` 禁用。
6. **Boss 关双规则与横幅**：
   - `game.setLevel(5, 'no-reroll')`：`#boss-banner` 常驻显示 `Boss level! Target 23 (x1.25). Rule: No rerolls this level`，`Target: 23`，`Rerolls: 0`；掷骰后点击托盘骰子不可选中，`Reroll Selected (0)` 禁用，横幅保持显示。
   - `game.setLevel(5, 'max-zero')`：`#boss-banner` 显示 `Boss level! Target 23 (x1.25). Rule: Your highest rolled die (all tied) scores from 0`；掷骰后设 `[5, 5, 1, 1, 4, 1]` 并编排为 `[#1 d6(5), #2 d6(5,+2), #4 Copy, #3 d6(1), #5 Quad(4), #6 Chain(1)]` 结算：
     - `#1 d6: 5` → `Boss: highest roll scores 0: 5 -> 0` → `= 0`
     - `#2 d6: 5` → `Boss: highest roll scores 0: 5 -> 0`、`Die Mod: +2: 0 -> 2` → `= 2`
     - `#3 Copy Die: 2` → `= 2`（复制前一颗最终值）
     - `#4 d6: 1` → `= 1`；`#5 Quad Die: 4` → `= 4`；`#6 Chain Die: 1` → `= 1`
     - 总分 `10`，显示 `Failed: 10 / 23`。
7. **失败与重开**：
   - 失败后弹出 `#game-over-overlay`，展示 `Game Over`、`Reached Level 5`、`Score 10 / Target 23`、`Boss rule: Your highest rolled die (all tied) scores from 0` 与 `Try Again` 按钮。
   - 点击 `Try Again` 后遮罩与 Boss 横幅隐藏，重置为 `Level: 1`、`Gold: 10`、`Target: 8`、`Rerolls: 2`、`Score: 0`，3 颗新标准骰，托盘、编排区、结算区均清空，`Roll Dice` 恢复可用。

### 标准 5：控制台与网络检查

- 浏览器控制台（`orca console`）：仅含 Vite 连接调试日志、`Game initialized. Debug helpers: ...`（无 emoji）和 `Seed set to 42`；`console.error = 0`、`console.warn = 0`。
- 页面异常监听（`error` / `unhandledrejection`）：`pageErrors = []`（`pageerror = 0`）。
- 网络抓包（`orca network`）：全部 16 条请求状态码均为 `200`，无 404 或失败请求。

## 发现的问题

无阻塞问题。以下 2 条非阻塞建议供后续小修参考：

1. **建议** — `src/ui/diceRenderer.ts:132`
   - **如何触发**：在托盘中悬停于 Copy Die，或在重掷次数归 0（含 `no-reroll` Boss 关）时悬停于托盘任意骰子。
   - **预期与实际**：预期提示仅包含当前可执行的操作（`Double-click or drag: place.`）；实际仍显示 `Click: select for reroll. Double-click or drag: place.`，与不可重掷状态略有出入（实际点击不会选中，逻辑正确）。
2. **建议** — `src/game.ts:183-188`
   - **如何触发**：在进入商店后再触发 Game Over 并点击 `Try Again`，随后在控制台调用 `game.getState().shopItems`。
   - **预期与实际**：预期重开后 `shopItems` 为空数组 `[]`；实际保留上一局的 `shopItems` 列表直到下一次打开商店才被覆盖（不影响界面与游戏逻辑，仅影响调试状态查看）。

## 负责人回应

1. 建议 tooltip 在不可重掷时仍提示可选中：已修复，`diceRenderer` 按 `canSelectForReroll` 生成提示。
2. 建议 重开后 `getState().shopItems` 残留：已修复，`hideOverlays()` 清空商店商品。
3. 说明：本报告验证的是 9a84291。之后的 1e1f49d 按 Copilot 模拟结果把 Boss 目标倍率从 1.25 改为 1.0（第 5 关目标 23 -> 18，横幅不再显示 "x1.25"），这部分浏览器未重新验证，单测已覆盖。

## 第 2 轮复查（db19027）

- 日期：2026-12-22
- 复查人：agy（QA）
- 复查提交：`db19027`（`git reset --hard Cudd1es/restart-dice-game-project`）
- 复查环境：Node `v26.14.0`、Vite `5.4.21`（`http://localhost:5173/`，启动前确认端口空闲，复查后已停止）；第 1–2 项在 Orca 内置浏览器与 Headless Chrome（CDP）均验证通过；因当前工作树非前台显示页导致 Orca WebView 暂停 `requestAnimationFrame`，第 3–5 项（含完整动画与网络/日志监听）在 Headless Chrome（`--headless=new`，`rAF` 正常触发）完成端到端验证。
- 命令检查：`npm ci`（0）、`npm run build`（0，产物 `dist/assets/index-CaFRhqhz.js`）、`npm test`（44/44 通过，退出码 0）。
- 总体结论：**1–4 项通过；第 5 项不通过（仅 `/favicon.ico` 404，属非阻塞建议，阻塞 0 项）**

| 编号 | 复查项 | 结果 | 关键证据 |
|---|---|---|---|
| 1 | Boss 目标等于普通目标且横幅移除 `x1.25` | 通过 | `setLevel(5,'no-reroll')` / `setLevel(5,'max-zero')` 均显示 `Target: 18`，横幅分别为 `Boss level! Target 18. Rule: No rerolls this level` 与 `Boss level! Target 18. Rule: Your highest rolled die (all tied) scores from 0`；`setLevel(10,'no-reroll')` / `setLevel(10,'max-zero')` 均显示 `Target: 30`，均无 `x1.25` |
| 2 | 托盘骰子悬停提示（`title`） | 通过 | 第 1 关 `rerollsLeft = 2` 时标准骰 `title` 末行为 `Click: select for reroll. Double-click or drag: place.`、Copy Die 为 `Double-click or drag: place.`；用完 2 次重掷后及 `setLevel(5,'no-reroll')`（`rerollsLeft = 0`）下，标准骰与 Copy Die 末行均为 `Double-click or drag: place.` |
| 3 | Game Over → Try Again 后 `shopItems` 为 `[]` | 通过 | `openShopWith(['add','multiply'])` → 点 `Continue`（`shopItems` 长度 2）→ 掷 `[1,1,1]` 结算触发 `gameover`（`shopItems` 仍为 2）→ 点 `Try Again` 后 `game.getState().shopItems` 为 `[]`，且 `level = 1, gold = 10, phase = 'rolling'` |
| 4 | 结算动画中途 `setLevel(2)` 取消旧动画 | 通过 | 第 1 关（`gold = 10`）掷 `[6,6,6]` 确认后 450ms（`midSteps = 1, midTotal = 0, phase = 'resolving'`）调用 `setLevel(2)`：立即清空 `#resolution-display` 并切至 `level = 2, phase = 'rolling'`；等待 4000ms（超过剩余动画与商店延迟）后 `#resolution-display` 仍为空、无旧步骤/总分、商店未弹出、`gold` 仍为 `10`；随后在第 2 关掷 `[4,5,6]` 正常完成 3 步结算（`Total Score: 15`，`Cleared! 15 / 10. Gold +13 (base 10, overscore 1, unused rerolls 2)`，`gold = 23`，`level = 3`，进入商店） |
| 5 | `console.error = 0`、`pageerror = 0`、无 404 | 不通过（建议） | 全程 JS `console.error = 0`、`pageerror = 0`、全部 15 个应用资源（HTML/TS/CSS）返回 `200`；但 Chrome 自动请求 `GET http://localhost:5173/favicon.ico` 返回 `404`，并产生 1 条浏览器网络错误日志（`Failed to load resource: the server responded with a status of 404 (Not Found)`） |

### 第 2 轮发现的问题

1. **建议** — `index.html:1-8`
   - **如何触发**：在 Chrome 中打开 `http://localhost:5173/`（或构建后预览页面）。
   - **预期与实际**：预期页面无任何 404 请求与网络错误日志；实际 `index.html` 未声明 `<link rel="icon">` 且仓库无 `public/favicon.ico`，Chrome 自动请求 `/favicon.ico` 收到 `404` 并在 DevTools 记一条网络错误（加 `<link rel="icon" href="data:,">` 即可消除）。

### 负责人回应（第 2 轮）

- 建议 `/favicon.ico` 404：已修复，`index.html` 加入空的内联 icon（`<link rel="icon" href="data:,">`），浏览器不再请求 `/favicon.ico`。此改动未经浏览器复验。
