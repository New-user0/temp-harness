---
kind: upgrade-guide
description: Orbit 使用新的软件包名称、独立的应用目录和新的会话存储。
---

# 设置 Orbit

[English](guide.md) | 中文

## 变更

Orbit 使用 `orbit-harness` 命令、`@orbit` 软件包作用域和 `orbit_harness` Python 模块。TypeScript 和 Python 的高级客户端均为 `Orbit`。Orbit 将数据保存在 `~/.orbit-harness`，会话文件名为 `orbit-session.v4.jsonl`。旧安装及其会话保持独立。Orbit 不预选模型，也不内置账号登录。

## 迁移

1. 保留原有数据目录。如果默认位置已被占用，请将 `ORBIT_HARNESS_HOME` 设为一个空目录。
2. 脚本使用 `orbit-harness` 命令，导入路径使用 `@orbit` 作用域，应用环境变量使用 `ORBIT_HARNESS_*` 前缀。重新安装为 Orbit 构建的插件。
3. 从已构建的仓库运行 `pnpm orbit-harness web`。打开**设置 → 模型 → 添加模型提供商**，配置提供商并选择模型。
4. 创建新会话并重启 Orbit，确认可以重新打开会话。
