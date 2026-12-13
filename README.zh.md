# Orbit

[English](README.md) | 中文

Orbit 是基于插件的编程助手，支持浏览器、桌面和命令行。你可以在本地运行 Orbit，连接模型提供商或自托管 API。

<a id="run"></a>
<a id="run-from-source"></a>

## 运行

请使用 Node.js `^24.22.3 || >=26.13.1` 和 pnpm `11.28.5`。在允许助手访问工作区之前，请阅读[安全说明](SAFETY.zh.md)。

```sh
pnpm install
pnpm run build
pnpm orbit-harness web
```

打开 [Orbit](http://127.0.0.1:3180)，进入**设置 → 模型 → 添加模型提供商**，选择提供商或自定义 API。保存设置并选择模型后即可开始对话。详见[模型配置](docs/user/guide/providers.zh.md)。

默认端口被占用时，运行 `pnpm orbit-harness web --port 3181`。使用 `pnpm orbit-harness --help` 查看其他配置。

Office 转换需要[本地引擎](packages/document/office-kit/README.zh.md)。启动 Orbit 前，请将 `ORBIT_HARNESS_OFFICE_ENGINE` 设置为引擎的绝对目录。

## 本地数据

Orbit 将凭据、会话、设置和插件保存在 `~/.orbit-harness` 下。可用 `ORBIT_HARNESS_HOME` 指定独立目录。每个安装应使用不同的目录。不会导入旧会话。

## 开发

- [架构](docs/architecture.zh.md)
- [开发](docs/development.zh.md)
- [Python SDK](python/README.zh.md)
- [项目仓库](https://github.com/New-user0/temp-harness)
