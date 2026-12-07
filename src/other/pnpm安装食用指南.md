# pnpm

## 第一步：安装 pnpm

在 PowerShell 中运行以下命令，用 npm 全局安装 pnpm：

```powershell
npm install -g pnpm
```

安装成功后，验证版本号：

```powershell
pnpm --version
```

你应该能看到类似 `9.x.x` 的版本号。

## 第二步：配置 pnpm 的全局目录

为了让 pnpm 安装的全局命令可以和 npm 原来的全局目录（`D:\NodeJS\nodejs-v24.12.0\node_global`）共用，我们需要设置 pnpm 的全局 bin 目录为同一个文件夹（这样你现有的 PATH 配置就能直接找到新命令）。

同时，为了避免 pnpm 和 npm 的依赖存储混乱，建议单独设置一个 `global-dir`（存放包源码的硬链接目录）。

在 PowerShell 中执行：

```powershell
# 设置 pnpm 可执行文件的输出目录（与 npm 全局目录一致）
pnpm config set global-bin-dir "D:\NodeJS\nodejs-v24.12.0\node_global"

# 设置 pnpm 全局依赖的存储位置（建议独立目录，方便管理）
pnpm config set global-dir "D:\NodeJS\pnpm-store"
```

> 你也可以不设置 global-dir，pnpm 会使用默认值，但为了统一与清理方便，建议设置。

---

## 第三步：检查配置是否生效

运行：

```powershell
pnpm config get global-bin-dir
pnpm config get global-dir
```

应该输出你刚刚设置的两个路径。

## 第四步：重新安装你需要的全局工具

根据你之前的需求，先安装常用的两个（`@openai/codex` 和 `opencode-ai`），顺便也装回 `@musistudio/claude-code-router`（如果你还需要的话）：

```powershell
# 一次性安装三个（如果不需要，可自行删除某个）
pnpm add -g @openai/codex opencode-ai @musistudio/claude-code-router
```

如果你只要 `codex` 和 `opencode-ai`：

```powershell
pnpm add -g @openai/codex opencode-ai
```

## 第五步：验证安装

运行：

```powershell
pnpm list -g
```

应该可以看到你安装的包。

然后测试命令是否可用：

```powershell
codex --version
opencode --version
```

如果提示“不是内部或外部命令”，请检查 `D:\NodeJS\nodejs-v24.12.0\node_global` 是否在系统 PATH 中——既然之前 npm 全局包能运行，说明该路径已经在 PATH 里，所以通常不会有问题。

## 第六步：后续管理

以后你所有全局工具都用 pnpm 管理，例如：

```powershell
# 安装新工具
pnpm add -g 工具名

# 卸载工具
pnpm remove -g 工具名

# 升级工具
pnpm update -g 工具名
```

## 额外提醒

如果你以后想彻底卸载 pnpm，可以使用：

```powershell
pnpm --version
```
