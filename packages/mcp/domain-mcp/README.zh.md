---
description: "通过获准的 HTTPS MCP 工具执行只读领域搜索。"
kind: "package-reference"
---

# @orbit/domain-mcp

[English](README.md) | 中文

## 概述

每个插件实例在单个已认证用户专属的工作进程中向 `@orbit/domain-orchestrator` 注册一个来源。默认不连接任何来源。连接器不会直接向智能体提供 MCP 工具或指令。

## 访问控制

`source` 选择编排器中的领域。`endpoint` 是不带凭据、查询参数或片段的固定 HTTPS 地址。连接器禁止重定向。`tool` 指定一个已审核的搜索工具。服务器必须将该工具标记为只读且不能声明破坏性行为。服务账号只能读取所有获准用户都有权访问的数据。仅凭服务器标注无法强制执行权限控制。

`tokenEnv` 和 `allowedUsersEnv` 分别指定保存持有者令牌和逗号分隔的小写 SHA-256 工作进程标识列表的环境变量。`userKeyEnv` 默认为 `ORBIT_ENTERPRISE_USER_KEY`，指定保存可信工作进程身份的环境变量。每次搜索都会检查当前标识是否在允许列表内，并拒绝子智能体。凭据或策略缺失或格式错误时拒绝访问。

## 证据

该工具接收 `query` 和 `limit`，并返回 `structuredContent.items`。每条记录包含标题、稳定的 HTTPS 地址、摘录，以及可选的带时区偏移量的 ISO 时间戳 `updatedAt`。结果不合法或数量超过限制时，整个搜索失败。`maxResponseBytes` 默认将每个解码后的响应限制为 1 MiB。取消操作或卸载插件会中断正在进行的读取。
