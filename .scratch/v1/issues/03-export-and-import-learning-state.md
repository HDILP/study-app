# 03: 导出与导入学习状态

**What to build:** 学习者能把当前的学习状态导出成一个文件，拷到另一台设备上导入，接着复习，两边内容一致。

**Blocked by:** 01 项目骨架与逐篇推进

**Status:** done（已实现并合入 `v1`，分支 `ticket/03-state-export-import`）

- [x] 导出的文件包含全部复习记录和内容包版本信息
- [x] 在另一台设备上导入后，学习状态与导出时一致，队列相同
- [x] 导出文件的格式定义随仓库公开，作为第三方客户端的接入接口

## Comments

- 2026-12-20：已实现（ticket/03-state-export-import 合并提交 `c181b47`，后续 `09c54fc`、`86c2bec`）：导出文件含全部复习记录与内容包 id/version，另一设备导入后状态与队列一致，格式定义随仓库公开于 `docs/formats/learning-state.md`。
