# Desktop News

一个基于 Electron + React + Vite + TypeScript 的桌面新闻客户端。

## 功能特性

- 桌面端新闻阅读体验
- 多频道内容聚合（NBA、足球、羽毛球等）
- 基于 Electron 构建，支持 Windows 平台
- 快速渲染的 React 界面

## 技术栈

| 类别 | 技术 |
| --- | --- |
| 桌面框架 | Electron 33 |
| UI 框架 | React 18 |
| 构建工具 | Vite 6 |
| 语言 | TypeScript |
| 打包 | electron-builder |
| 测试 | Vitest |

## 快速开始

```bash
# 安装依赖
npm install

# 开发模式（热更新 + Electron）
npm run dev

# 类型检查
npm run typecheck

# 运行测试
npm test

# 构建
npm run build

# 打包 Windows 版本
npm run dist:win
```

## 项目结构

```
desktopNews/
├── src/
│   ├── main/        # Electron 主进程
│   ├── preload/     # 预加载脚本
│   ├── renderer/    # React 渲染进程
│   └── shared/      # 共享模块
├── assets/          # 静态资源
├── build/           # 构建配置（图标等）
├── docs/            # 项目文档
└── scripts/         # 构建辅助脚本
```

## 文档

- [需求规格说明书](docs/需求规格说明书.md)
- [软件设计说明书](docs/软件设计说明书.md)
- [软件操作说明书](docs/软件操作说明书.md)
- [软件版本说明书](docs/软件版本说明书.md)
- [排故记录](docs/排故记录.md)

## License

Private project. All rights reserved.
