# 代码审查意见（原文存档）

## 第 1 轮 - Codex（diff dev...9a84291）

重启审查发现一项随机源阻塞及三项建议
已只读审查 dev...HEAD，上一轮三项阻塞均已修复（结算锁与离店清盘、Copy 取值后判定并消费条件、禁止升级 Copy 面），普通拖放排序与锁定、Boss 规则及奖励未发现其他问题，43 项单测及 tsc --noEmit 通过。
阻塞｜src/game.ts:289｜同一种子掷骰后在编排阶段调用 game.addSpecialDice("double")，预期两次抽样均使用注入的随机源，实际使用 defaultRng，无法按种子复现；建议｜src/ui/resolutionRenderer.ts:16–26、src/game.ts:79–80｜首步动画时调用 game.setLevel(2) 并开始新一轮，预期旧动画停止，实际旧步骤和总分继续写入新盘，令牌仅阻止旧发奖；建议｜src/gameState.ts:231–235｜实测一级商店对有效骰子调用 buyItem 并传入面索引 0.5，预期拒绝且余额不变，实际金币从 10 降至 3 后抛 TypeError，正常界面仅传整数；建议｜tests/gameState.test.ts:89–102｜若删除重掷中的实际掷骰调用并保留扣次数，预期测试失败，实际未断言两颗选中骰子的结果，仍可通过。
待修复随机源并补充上述边界回归，浏览器交互和完整生产构建本次未验证。

## 负责人回应（第 1 轮）

1. 阻塞 `src/game.ts` addSpecialDice 使用 defaultRng：已修复。新增 `GameState.addDie`，编排阶段用注入的 rng 掷骰；`game.addSpecialDice` 改为调用它。回归测试：`addDie respects the cap and rolls with the injected rng on the board`。
2. 建议 动画期间跳关后旧动画继续写入：已修复。`ResolutionRenderer` 增加 generation 计数，`clear()` 使进行中的动画停止，`showResolution` 返回是否完成，`confirmArrangement` 在未完成时直接返回。（DOM 层，无单测；交浏览器验证。）
3. 建议 `buyItem` 非整数面索引扣钱后抛错：已修复，校验 `Number.isInteger`。测试覆盖 0.5 与越界 6，且金币不变。
4. 建议 重掷测试未断言骰子结果：已修复，测试注入固定 rng 并断言两颗选中骰子变为 6。

`npm test` 44 项通过，`npm run build` 通过。
