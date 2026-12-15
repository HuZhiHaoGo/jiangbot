# Windows 内网版 Token 用量上报切换

桌面端不再为 SQL Server 采集或写入模型用量。会话查询、模型返回的用量、会话统计和上下文仪表继续由 Harness 提供。升级不会修改 `hbcshdb.dbo.ModelTokenUsage` 的表结构或历史记录。

## 构建与分发

`npm run package:win` 不再读取 `.build/token-usage-sql.private.cjs`。打包检查发现旧的 `resources/token-usage-sql.json` 或 `resources/write-token-usage.ps1` 时会中止，请使用干净的输出目录重新构建。旧包可能仍含共享凭据，不能与新包混合分发。

## 切换与验收

1. 使用新版本，在未安装上报插件时验证聊天、历史会话和用量展示，确认数据库没有来自本次请求的新记录。
2. 需要集中记录时，在 Windows 普通 Profile 中自行安装并启用内网版 `jiangbot-model-token-usage` 插件，重启宿主。避免同时启用其他 SQL 上报插件。安全模式不加载该插件。
3. 按工号、模型、请求类型和使用时间核对新记录。自动标题和压缩等辅助请求可能单独计入。离线补报可能延迟入库，按 `UsedAtUtc` 汇总。

插件仅能补报自己已暂存的事件。升级后到插件启用前的请求不会自动补录。
