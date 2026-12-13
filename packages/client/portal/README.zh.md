---
description: "用于已登录用户的 React 路由，显示 Orbit 会话、流式回答和来源。"
kind: "package-reference"
---

# @orbit/client-portal

[English](README.md) | 中文

## 概述

`OrbitPortal` 在宿主 React 应用中显示已登录用户的会话。此私有包导出 TypeScript 源码和独立的 `style.css` 样式表。宿主负责提供 React、登录功能、可信 WebSocket 地址和路由高度。

## 连接

`endpoint` 接受安全的 WebSocket 绝对地址或本地开发地址。首帧携带 `accessToken`。令牌或地址变化时，组件会清除此前的连接、会话内容和草稿。清空令牌后会显示未登录提示。重新连接时会重新加载会话列表，不会重发待处理的问题。

## 会话

路由显示会话列表，加载历史记录，每次处理一个回答。流式回答期间会显示进度和部分回答。来源包含标题、出处和可选的更新时间。只有不含凭据的 HTTPS 绝对链接可以点击。可选的 `locale` 用于选择英文或中文。`labels` 可以覆盖 `OrbitPortalMessages` 中的各项文案。
