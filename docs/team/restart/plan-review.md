# 方案评审意见（原文存档）

## Codex（reviewer）

重启方案审查完成，先修结算与购买
已只读核对方案、设计和源码，建议保留 A→B→C，D 单独验收或先只做逆序，A 覆盖 DoubleRoll 两次抽样、商店和调试 ID 并保留类型前缀（src/ui/shopRenderer.ts:126），B 抽出无 DOM 的购买和单次结算逻辑，设计示例用 GlobalMultiplyModifier(2) 才能让第三颗 6 得 12，普通 MultiplyModifier 只翻自身；Node 26 原生测试可行，无需 Vitest，现有 ESM、bundler、noEmit 和 allowImportingTsExtensions 兼容，传递导入补 .ts，src/game.ts:7 的 ShopItem 须标 type（内存模拟补后缀后实测加载失败），显式运行 node --test tests/*.test.ts，tsc 仅检查 src，Docker Node 18 只构建，测试环境另注明 26。阻塞① src/game.ts:56–94,191–195 与 src/gameState.ts:41–73 结算动画中撤回再放回可重新确认，离店也能沿用旧编排跳过掷骰，应仅 arranging 且全员合法时一次结算，实际可重复发奖推进关卡，须锁阶段并清旧盘；② src/modifiers.ts:107–111,134–138,159–164 与 src/resolver.ts:27–32 对 Copy 提前读旧值，实测偶数条件的 4 后接 Copy 连算应均 12 实得 8、12，src/ui/diceRenderer.ts:123 也显示旧值，应延迟判定并一次消费全部条件；③ src/game.ts:136–149 与 src/dice.ts:62–70 允许给 Copy 升级占位面，扣款移货却永不影响得分，应排除该目标；建议① src/modifiers.ts:155–163 按草案 Quad 的 4 和升级后的 7 应触发但仅 6 触发，当前文案明确写 6，属规则变更，需定义 Copy 无自然最大面；② src/game.ts:160–172 空或失效 ID 应拒绝却扣款移货，src/ui/shopRenderer.ts:74–75 默认首骰，正常界面并非未选；③ src/gameState.ts:41–45 新掷后应清分却仍显示上关分，src/game.ts:167–168 连买可无限加骰，与设计上限不符，需定上限或修订设计，src/shop.ts:123–129 同毫秒同类生成会重 ID 但正常操作未复现，未发现独立定价错误。剩余建议为 C 区分现有单击编排和重掷多选，保持顺序、拒绝空选重复及 Copy 单选、仅胜利一次兑现余次，D 在入关时固定规则并在 advanceLevel 前按本关发奖，逆序用副本统一 Next、Stack、Copy 与动画顺序，最高无效须明确并列、传导与 Copy 依赖以免循环，先模拟经济与通关率（第 5 关目标 30 高于初始上限 18，第 6 关回落至 23 违背逐关递增），构建、完整测试和浏览器未验证。

## Copilot（玩法评审）

阶段 C/D 玩法与数值评审完成
总体结论：关卡目标曲线 8+3×(level-1) 对三级标准骰子的期望值不公平，基础三颗 1-6 骰子的期望和为 10.5，但该曲线会在每关增加 3 分、远快于一次商店购买和一个普通 reroll（标准骰子低于等于 3 时重掷一次的期望提升约 1.1 点），我建议改为更平缓的 8、10、13、16、18、21、23、26、28、31 或统一公式 8+ceil(2.5×(level-1))，并把 Boss 每 5 关目标固定设为普通目标的 1.25 倍、向上取整，而不是 1.5 倍。阶段 C 中，保留每关 2 次费用为更强策略回合，但将一次操作定义为可同时重掷选中的任意多个骰子，若实现为逐颗消耗则改为 3 次；结算前不可改变已用次数，未使用次数仍按每次 1 金奖励，并建议通关基础奖励从 8 提高到 10、超额奖励改为 floor((score-target)/4)，商店刷新起步价 3/再起步 5/8/12，基础商品保持约 5-10、连锁商品 9-14、x2 14-16、全局倍率 18-22、特殊骰子 14-20，避免低级道具便宜到所有购买都增益模糊；Boss 通关仍额外 +5 金并可叠加常规奖励。阶段 D 中，最高点数无效应统一零分而且平局全部最高骰子失效，并让它们保留向下游传导的 modifier 或明确说明；无重掷适合保留但对应 1.25 倍目标，逆序结算不应叠加额外伤害，建议只在其余两条可用时随机选取或单独降低目标倍率至 1.15，Boss 公告需说明实际目标、规则和计分口径；我最适合后续独立实现阶段 C 的 GameState 重掷与确定性测试子任务（同时可协助阶段 D 的纯逻辑 Boss 规则和数值常量），本轮未修改或删除任何文件。

## agy（QA）

（全文见 Orca task_e62a1c99a28d 的 worker_done 报告；以下为负责人整理的要点，未删减结论。）

- 验收标准缺口：标准 1 漏检 `.DS_Store`、`AGENTS.md`、无新增依赖；标准 2 需先锁定规则口径（设计示例的 x2 是哪种 modifier、条件 modifier 遇 Copy、IfMax 对非 6 面骰和 Copy 的判定、未选目标禁止购买、重掷边界、Boss 取整/并列/传导/Copy 依赖）；标准 3 依赖随机，需要确定性调试钩子；标准 4 应明确为 console.error=0、pageerror=0、无 404。
- 建议调试钩子：`setSeed`、`setLevel(level, bossRule?)`、`setDiceValues`、`openShop(items?)`、补全 `addSpecialDice`、`getState()`。
- 阻塞 UX 问题：(1) 结算动画期间可撤回再确认，重复发奖跳关；(2) `closeShop` 不清空上一关盘面和分数；(3) 单击编排与“多选重掷”语义冲突；(4) `.die.drop-right::after` 缺失导致插入线错位；(5) `getDieName` 解析 id 前缀，改 id 后全部显示 d6，应在 Die 上存 kind/name；(6) Copy Die 可被 Face Upgrade、主界面无法分辨特殊骰子、侧边栏不显示面值。
- 建议：通关奖励明细与 Boss 横幅常驻；mod-badge 遮挡与容器缺 flex-wrap；文案硬编码（IfMax 的 6、Face Upgrade 的 +1、index.html 的 Target 10、main.ts 的 emoji）；Game Over 显示目标与 Boss 规则、商店 Sold Out、重渲染丢失目标选择；结算步骤展示 Boss 效果、rolling 阶段 addSpecialDice 不应渲染未掷骰子。
