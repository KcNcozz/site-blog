# Go 项目学习笔记

按项目的实际代码整理可复用模式、容易混淆的概念和后续练习。详细原理与速查并存，先通过导航找到当前要复习的主题。

### 1. 各层如何配合

```text
main：控制整个程序的生命周期
    ↓
config：加载配置 → 初始化 MySQL → 迁移 User/ExchangeRate/Article → 初始化 Redis
    ↓
global：保存共享数据库句柄与 Redis 客户端，供其他包使用
    ↓
router：创建 Gin 引擎，注册 CORS、路由组、认证中间件和 Controller
    ↓
http.Server：监听端口，把收到的请求交给 Gin
```

一次受保护请求的业务流程：

```text
客户端发请求
    ↓
CORS 中间件：处理浏览器的跨域规则和预检
    ↓
认证中间件：读取 Authorization → 验证 JWT → ctx.Set 保存用户名
    ↓
Controller：读取路径参数或绑定 JSON → 校验输入 → 处理业务
    ↓
GORM 访问 MySQL，或 Redis 读写缓存/计数
    ↓
ctx.JSON：返回 HTTP 状态码和 JSON 响应
```

登录、注册和当前公开的汇率列表不经过上述 JWT 校验。预检由 CORS 中间件提前响应，不等于业务接口已经认证成功。

### 2. 各类数据和各自的保存位置

| 数据             | 当前保存位置                     | 需要记住的边界                                            |
| ---------------- | -------------------------------- | --------------------------------------------------------- |
| 用户、文章、汇率 | MySQL                            | GORM 是访问入口，真正保存记录和执行唯一约束的是数据库     |
| 文章列表缓存     | Redis 的 `articles` 键           | 内容来自 MySQL，可以删除后重新查询建立                    |
| 点赞计数         | Redis 的 `article:<id>:likes` 键 | 当前由 INCR 维护，没有自动同步到 MySQL 的 `Article.Likes` |
| 当前请求的用户名 | `ctx.Set("username", username)`  | 请求内传递身份，不是跨请求的登录存储                      |
| 登录令牌         | 签发后返回给客户端               | 后续请求由客户端携带，CORS 不会自动添加 JWT               |

项目虽然起初以 `exchangeapp` 为模块名，现在仍可以在同一模块中组织用户、文章、点赞和汇率功能。模块名不要求跟每一种业务功能同名。

下面的代码块有两种：带 `package` 和 `import` 的独立示例，以及需要放入对应函数、补齐依赖和变量的片段。不要把不同章节的所有代码块直接合并到一个文件。

## 常用命令

```sh
# 仅在一个新项目的模块根目录初始化一次；已有 go.mod 时不重复执行。
go mod init exchangeapp

# 添加依赖，也可指定与项目一致的版本。
go get github.com/gin-gonic/gin@v1.12.0

# 根据源码整理依赖记录。
go mod tidy

# 编译当前模块的所有包，不运行 main。
go build ./...

# 从项目根目录运行入口程序。
go run .
```

创建 config、models 等普通包时，新增目录和 Go 文件即可，不需要再次执行 go mod init。
go get 的 -u 选项会尝试升级依赖，日常运行已有项目不需要先升级所有库。
当前项目在启动时初始化数据库、执行 AutoMigrate 并连接 Redis，所以编译成功和完整运行成功是不同的验证。

## go mod

`go mod init exchangeapp` 这是声明一个**模块**, `package main`是表示一个包. 模块是管理这些包和第三方依赖的范围; 包是组织代码的单位.

- **什么时候分包**：当代码职责不同，例如配置、模型、路由、控制器、通用工具，就放进不同包；当前项目属于这种情况。
- **什么时候分模块**：当某部分需要独立版本、独立发布或作为依赖提供给其他项目时，再考虑单独的 go.mod。一个项目中有多个包，不表示每个包都要一个模块。
- **模块名为什么有 app**：exchangeapp 是选择的模块路径，app 没有特殊语法含义；导入本地包时使用模块路径作为前缀。

参考：[Go 模块与依赖管理](https://go.dev/doc/modules/managing-dependencies)。

## Go 基础、Gin 与数据库业务：项目复用速查

本节依据 2026-10-20 的当前源码整理；代码块是独立学习片段，需要补齐对应 import。
已有 Viper、JWT 章节保留详细原理；
当前 `go.mod`：模块 `exchangeapp`，Go 指令 `1.27.2`，Gin `v1.12.0`，Viper `v1.21.0`。
数据库相关：GORM `v1.31.2`、MySQL 驱动 `v1.6.0`；密码哈希使用 `golang.org/x/crypto v0.56.0`。
JWT 为 `github.com/golang-jwt/jwt/v5 v5.3.1`，Redis 使用旧版 `github.com/go-redis/redis v6.15.9+incompatible`。
这些是项目当前声明的版本，示例应结合本项目版本看，不能直接套其他主版本的方法签名。

### 1. 模块、包、目录与启动顺序

`go mod init exchangeapp` 创建模块；`exchangeapp` 是自己取的模块路径，后缀 `app` 没有特殊语法意义。
`module exchangeapp` 决定本地包的导入前缀，例如 `exchangeapp/config`、`exchangeapp/models`。
`package main` 配合 `func main()` 构成可执行程序入口；文件不必叫 `main.go`。
其他目录按职责分包，同一目录的普通 Go 文件使用相同包名，跨文件可以直接调用同包函数。

| 目录/文件                | 当前职责                                             |
| ------------------------ | ---------------------------------------------------- |
| `main.go`                | 初始化资源、启动 HTTP 服务器、等待退出信号、优雅关闭 |
| `config/`                | 读取配置、初始化 MySQL 和 Redis、迁移表              |
| `global/`                | 保存共享的数据库句柄和 Redis 客户端                  |
| `models/`                | 定义 `User`、`ExchangeRate`、`Article` 三种数据模型  |
| `router/`                | 注册 CORS、路由组、认证中间件和处理函数              |
| `controllers/`           | 绑定输入、处理业务、读写数据库/缓存、发送响应        |
| `middlewares/`、`utils/` | 请求认证；密码哈希与 JWT 工具                        |

当前启动链：`main → InitConfig → 读取配置 → initDB → initRedis → SetupRouter → ListenAndServe`。
`initDB` 先创建数据库入口、配置连接池、迁移三张表，再赋给 `global.Db`。
`SetupRouter` 创建路由表，此时不会执行注册、登录等请求处理函数；请求到达后才执行对应函数。
`InitConfig`、`initDB` 是普通函数，当前靠显式调用运行；只有特殊签名 `func init()` 才参与 Go 自动初始化。
`global.Db` 在函数外声明，所以是包级变量；首字母大写才允许其他包通过 `global.Db` 访问。
`global` 只是包名，不是 Go 关键字；共享的是数据库操作入口及底层连接池，不是全程序只有一条连接。

### 2. 类型、变量、指针与结构体标签

```go
type User struct { Username string } // 定义类型，不是创建用户
var user User                       // 创建变量，Username 初始为空字符串
p := &user                          // & 取地址，p 的类型是 *User
user2 := User{Username: "alice"}    // 创建并初始化另一个值
```

类型位置的 `*User` 表示指针类型；表达式中的 `*p` 表示取出指针指向的值，`&user` 表示取得地址。
`ctx.ShouldBindJSON(&user)` 需要修改变量，`Create(..., &user)` 可以在插入后回填主键等字段，因此传指针。
`var db *gorm.DB` 的零值为 `nil`，声明本身不会连接数据库，必须先初始化才能使用。
`Config`、`Article`、`User` 是类型；`AppConfig`、`article`、`user` 是保存具体值的变量。

下面是放在结构体内部的字段声明片段：

```go
FromCurrency string `json:"fromCurrency" binding:"required" gorm:"column:from_currency"`
```

`json` 控制 JSON 名字，`binding` 由 Gin 的绑定校验使用，`gorm` 控制数据库映射；三者职责独立。
`binding:"required"` 不等于数据库 `NOT NULL`，也不自动表达业务规则，例如汇率必须大于零。
数值字段的 `required` 会把零值视为缺少；要允许零并区分“没传”，可以另用指针字段设计输入类型。
`json:"fromCurrency"` 拼写必须与客户端约定一致；Go 字段名、JSON 名和数据库列名不必相同。
`gorm.Model` 内嵌公共字段 `ID`、`CreatedAt`、`UpdatedAt`、`DeletedAt`；其中 `DeletedAt` 支持 GORM 软删除。

### 3. `:=`、错误与作用域

```go
db, err := gorm.Open(dialector, &gorm.Config{})
if err != nil { return } // 成功后才能继续使用 db
sqlDB, err := db.DB() // 同一作用域：sqlDB 是新变量，已有 err 被重新赋值
if err != nil { return }
```

`:=` 用于函数内部的短变量声明；同一作用域至少有一个新的非空白变量时，可同时复用已有变量。
全是已有变量时写 `=`；在内层代码块使用 `:=` 可能创建同名新变量，遮蔽外层变量。

```go
if err := ctx.ShouldBindJSON(&input); err != nil {
    ctx.JSON(http.StatusBadRequest, gin.H{"error": "请求格式错误"})
    return
}
```

这里 `err` 只在这个 `if` 及其分支内可用，后面另一个 `if err := ...` 不会与它冲突。
处理顺序固定为“执行 → 检查错误 → 成功后使用结果”，尤其不能先用查询结果再检查查询错误。
`ctx.JSON` 只是写响应，不会结束当前 Go 函数；失败分支通常要立即 `return`，避免继续写库或重复响应。
`log.Fatal/Fatalln` 打印后调用 `os.Exit(1)`，结束整个进程，并跳过 `defer`；不能当作请求级错误响应。

### 4. Handler 函数值、调用与中间件

```go
auth.POST("/register", controllers.Register)
api.Use(middlewares.AuthMiddleware())
```

`controllers.Register` 不带括号，是把函数值交给 Gin；Gin 在请求匹配后传入 `*gin.Context` 调用它。
`Register(ctx)` 则是立即调用函数，执行后的返回值不能代替这里要求的 Handler。
`AuthMiddleware()` 需要括号，因为它是工厂函数：现在调用，得到一个 `gin.HandlerFunc`，再交给 `Use`。
`gin.HandlerFunc` 本质是具名函数类型 `func(*gin.Context)`；匿名函数和普通函数都能符合这个形状。
注册顺序有意义：当前 `/api/getRates` 在 `api.Use(AuthMiddleware())` 之前注册，因此是公开路由。
登录和注册位于独立的 `/api/auth` 组；后注册的汇率新增、文章、点赞接口位于认证后的 `/api` 组。

```go
ctx.Set("username", username) // 中间件在当前请求里保存认证后的用户名
value, exists := ctx.Get("username")
name, ok := value.(string)    // 取出的类型是 any，使用前再确认具体类型
if !exists || !ok { /* 按业务返回错误，并 return */ }
_ = name
```

`Set/Get` 保存的是当前请求的 Gin 数据，不是数据库持久化，也不会自动跨请求共享。
当前认证中间件已经 `Set("username", username)`，但现有 Controller 尚未读取它，也未关联文章作者。
`ctx.Abort()` 停止后续处理链，仍需 `return` 结束当前函数；`ctx.Next()` 执行后续处理函数后返回。

### 5. `gin.Context` 与 `Request.Context()`

`ctx *gin.Context` 包含参数、请求、响应、Gin 的键值和中间件状态，用于处理 HTTP 业务。
`ctx.Request.Context()` 返回标准库 `context.Context`，用于传递请求取消、截止时间和上下文值。
GORM 泛型终结操作要求显式传入标准 context，当前项目统一传 `ctx.Request.Context()`。
Gin v1.12.0 的 `*gin.Context` 也实现了标准 context 接口，直接传它不是必然编译失败。
但本项目没有启用默认关闭的 `ContextWithFallback`，直接传 Gin ctx 不会转发请求的取消与截止时间。
因此明确取 `Request.Context()` 更稳妥；`ctx.Set` 保存的值也不会自动出现在 `Request.Context().Value` 中。

```go
// 传统 API：通过 WithContext 把请求上下文放进会话
err := global.Db.WithContext(ctx.Request.Context()).Create(&user).Error
// 泛型 API：执行时显式传入 context，直接返回 error
err = gorm.G[models.User](global.Db).Create(ctx.Request.Context(), &user)
```

传统 API 不写 `WithContext` 仍能执行，但当前初始化的默认上下文是 `context.Background()`，不会自动继承 HTTP 请求。
传 context 不会自动产生超时；如果请求本身没有截止时间，需要按需求另用 `context.WithTimeout` 创建。

### 6. GORM 泛型：当前项目最常用的模式

`gorm.G[models.User](global.Db)` 中 `[models.User]` 指定模型类型，`(global.Db)` 传入底层数据库句柄。
泛型存在于 API 的类型参数中；`models.User` 仍是普通结构体，`global.Db` 仍是 `*gorm.DB`。
`any` 本身不等于泛型；`gin.H` 和 `jwt.MapClaims` 是映射类型，并不是泛型语法。

| GORM v1.31.2 泛型方法   | 返回值                          | 当前应记住的区别                                       |
| ----------------------- | ------------------------------- | ------------------------------------------------------ |
| `Create(ctx, &user)`    | `error`                         | 不接 `.Error`，使用指针可回填字段                      |
| `Where(...).First(ctx)` | `(User, error)`                 | 直接返回单个模型，不必先声明接收变量                   |
| `Find(ctx)`             | `([]User, error)`               | 返回切片；没记录通常是空列表，不是 `ErrRecordNotFound` |
| `Update/Updates/Delete` | `(rowsAffected int, err error)` | 当前业务还未实现这些操作，签名仅供后续速查             |

```go
user, err := gorm.G[models.User](global.Db).
    Where("username = ?", input.Username).
    First(ctx.Request.Context())
if err != nil {
    // 先分类处理未找到、数据库故障等；当前分支结束后 return
    return
}
// 此后才使用 user.Password 做密码校验
```

`?` 配合参数传值，不要用字符串拼接用户输入；泛型不验证 SQL 字符串和列名是否正确。
`Create` 的泛型输入与 `First/Find` 的输出有明确模型类型，SQL、连接和数据库约束错误仍在运行时出现。
`First` 没记录会返回 `gorm.ErrRecordNotFound`；列表 `Find` 应把零条记录视为正常成功。

```go
if errors.Is(err, gorm.ErrRecordNotFound) { /* 业务上可能返回 404 */ }
if errors.Is(err, gorm.ErrDuplicatedKey) { /* 用户名重复时可返回 409 */ }
```

当前 MySQL 初始化启用了 `TranslateError: true`，注册逻辑已用 `errors.Is` 判断重复键。
判断错误类型用 `errors.Is`，不要依靠错误文案包含某个单词；登录的无效凭据与数据库内部错误要分别考虑。

### 7. 连接池与迁移继续使用现有基础接口

```go
sqlDB, err := db.DB() // 获取底层 *sql.DB，再配置最大空闲/打开连接数等
if err != nil { return }
err = db.AutoMigrate(&models.User{}, &models.ExchangeRate{}, &models.Article{})
```

当前三张表已集中在启动阶段迁移，Controller 中不再执行 `AutoMigrate`。
`AutoMigrate` 接收多个模型；负责创建/调整表结构，不负责插入用户、文章、汇率等业务数据。
`gorm.Open`、`db.DB()`、连接池设置、`AutoMigrate` 在当前官方版本没有对应泛型替代，直接使用即可。
自己可以写带类型参数的迁移包装，但底层仍是 `AutoMigrate`，不会增加编译期表结构验证。
不要把“使用泛型 CRUD”理解为要把每一个 GORM 调用都改成 `gorm.G[...]`。

### 8. 注册、登录与 bcrypt：业务链复盘

当前注册：绑定用户 → bcrypt 哈希密码 → 生成 JWT → 泛型 `Create` 插入用户 → 成功后返回 token。
注册的哈希失败、JWT 失败、插入失败现在都有 `return`；重复用户名返回 409，其他写库错误返回 500。
JWT 虽在插库前生成，但只有插入成功后才返回；不要把“已生成变量”误解为“已经发送给客户端”。
当前登录：绑定必填输入 → 按用户名 `First` 查询 → 检验密码 → 检查查询错误 → 生成 JWT → 返回 token。
上面是源码当前顺序；可复用模式应调整为“查询 → 检查查询错误 → 校验密码 → 签发”，见后面的现状反馈。

```go
hash, err := bcrypt.GenerateFromPassword([]byte(password), 12)
if err != nil { return }
err = bcrypt.CompareHashAndPassword(hash, []byte(password))
if err != nil { /* 密码不匹配或哈希格式无效；不能发 token */ }
```

bcrypt 是单向密码哈希，不是可解密的密码加密；登录不需要也不能从哈希恢复明文。
当前使用的 cost 为 12，表示计算成本，不是密码长度。GenerateFromPassword 不接受超过 72 字节的密码；字节数不等于字符数，输入过长宜作为客户端输入问题处理。
同一密码多次哈希通常不同，因为包含随机盐；不能重新哈希后用字符串相等来验证。
当前 `utils.HashPassword` 返回 `(string, error)`；`utils.CheckPassword` 把校验结果包装为 `bool`。
bcrypt 哈希用于存储密码，JWT 签名用于校验 token 是否被篡改，两者不是同一种操作。
不要把数据库 `User` 原样作为公开响应；目前认证接口只返回 token，后续用户信息接口应选择公开字段。
下一步可练习独立输入结构体：给注册的 username/password 加 `binding:"required"`，再手动验证坏 JSON 和缺字段。

参考：[GORM 泛型 API](https://gorm.io/docs/the_generics_way.html)、[GORM 错误处理](https://gorm.io/docs/error_handling.html)、[bcrypt 文档](https://pkg.go.dev/golang.org/x/crypto/bcrypt#GenerateFromPassword)。

## viper

以下完整示例用于讲解 Viper 映射过程。当前源码的 Database 已使用 Dsn、MaxIdleConns、MaxOpenConns，而示例中的 Host、User、Name 等是拆分配置的教学写法；接入时要以实际 Config 结构体为准。当前 InitConfig 读取配置后还会初始化数据库和 Redis。示例中的端口字符串 3000 用于展示读取值，真正作为 HTTP 监听地址时需要写成 :3000 或进行相应拼接。

### 1. Viper 是什么

Viper 是 Go 的第三方配置管理库，可以读取 YAML、JSON、TOML 等格式的配置，也支持默认值、环境变量等配置来源。

在当前项目中，它负责：

1. 找到 YAML 配置文件。
2. 读取并解析配置。
3. 把配置值填入 Go 结构体，供程序使用。

例如，应用端口、数据库地址放在配置文件中，业务代码通过结构体读取这些值。

### 2. 安装和导入

在已有 `go.mod` 的模块目录中安装：

```sh
go get github.com/spf13/viper
```

也可以指定版本，当前项目使用的是：

```sh
go get github.com/spf13/viper@v1.21.0
```

代码中导入：

```go
import "github.com/spf13/viper"
```

安装依赖会更新模块的依赖记录，不需要再执行 `go mod init`。

### 3. 当前项目用到的核心 API

| API                         | 作用                       |
| --------------------------- | -------------------------- |
| `SetConfigName("config")`   | 设置文件名主体，不带扩展名 |
| `SetConfigType("yaml")`     | 指定配置格式               |
| `AddConfigPath("./config")` | 添加配置文件搜索目录       |
| `ReadInConfig()`            | 查找、读取并解析配置文件   |
| `Unmarshal(目标指针)`       | 把配置填入结构体           |

需要区分两个步骤：

```text
ReadInConfig()
配置文件 → Viper 内部的配置数据

Unmarshal()
Viper 内部的配置数据 → 自己定义的 Go 结构体
```

`ReadInConfig()` 成功后，不会自动给自己的 `AppConfig` 赋值，还需要调用 `Unmarshal()`。

对于带有 `.yaml` 扩展名的文件，Viper 可以根据扩展名识别格式；当前代码显式调用 `SetConfigType("yaml")` 来说明格式。

### 4. 完整使用示例

下面沿用当前项目的模块名 `exchangeapp`。

#### 4.1 准备配置文件

在项目根目录的 `config` 目录中放置 `config.yaml`：

```yaml
app:
  name: ExchangeApp
  port: "3000"

database:
  host: localhost
  port: "3306"
  user: demo_user
  password: example_password
  name: exchange_db
```

这里的 `app` 和 `database` 是配置分组，缩进表示层级。

例如：

- `app.name` 表示应用名称。
- `app.port` 表示应用端口。
- `database.name` 表示数据库名。

本例将端口写成字符串，以对应下面结构体中的 `string` 类型。

#### 4.2 在 config 包中读取配置

```go
package config

import (
    "log"

    "github.com/spf13/viper"
)

// Config 定义配置在 Go 中的结构。
// App 和 Database 分别对应 YAML 中的两个分组。
type Config struct {
    App struct {
        Name string
        Port string
    }

    Database struct {
        Host     string
        Port     string
        User     string
        Password string
        Name     string
    }
}

// AppConfig 保存配置结构体的地址。
// 初始值是 nil，需要先初始化才能访问其字段。
var AppConfig *Config

// InitConfig 读取配置，需要由 main 主动调用。
func InitConfig() {
    // 设置文件名、格式和搜索目录。
    viper.SetConfigName("config")
    viper.SetConfigType("yaml")
    viper.AddConfigPath("./config")

    // 第一步：读取配置到 Viper 内部。
    if err := viper.ReadInConfig(); err != nil {
        log.Fatalf("读取配置文件失败：%v", err)
    }

    // 创建结构体，准备接收配置值。
    AppConfig = &Config{}

    // 第二步：把配置填入结构体。
    if err := viper.Unmarshal(AppConfig); err != nil {
        log.Fatalf("解析配置到结构体失败：%v", err)
    }
}
```

其中：

- `Config` 是自己定义的类型。
- `AppConfig` 是自己定义的变量。
- `InitConfig` 是自己定义的函数。
- 这些名字都可以调整，并非 Viper 规定必须使用的名字。
- `log.Fatalf()` 会打印错误并退出整个程序。

#### 4.3 在 main 包中使用

```go
package main

import (
    "fmt"

    "exchangeapp/config"
)

func main() {
    // 必须先读取配置。
    config.InitConfig()

    // 再访问读取到的值。
    fmt.Println(config.AppConfig.App.Name)
    fmt.Println(config.AppConfig.App.Port)
    fmt.Println(config.AppConfig.Database.Name)
}
```

从项目根目录运行：

```sh
go run .
```

示例输出：

```text
ExchangeApp
3000
exchange_db
```

### 5. 为什么要传指针

当前写法：

```go
var AppConfig *Config
AppConfig = &Config{}
```

可以拆开理解：

| 写法        | 含义                           |
| ----------- | ------------------------------ |
| `Config`    | 结构体类型                     |
| `Config{}`  | 创建一个结构体，各字段先取零值 |
| `*Config`   | 指向 Config 的指针类型         |
| `&Config{}` | 创建结构体，并取得它的地址     |

因此：

```go
var AppConfig *Config // 声明指针变量，初始值为 nil
AppConfig = &Config{} // 创建结构体，把地址保存进去
```

调用：

```go
viper.Unmarshal(AppConfig)
```

Viper 得到结构体的地址，就能把配置写入它指向的结构体。

也可以让变量直接保存结构体，在调用时取地址：

```go
var cfg Config

if err := viper.Unmarshal(&cfg); err != nil {
    log.Fatalf("解析配置失败：%v", err)
}
```

两种方式都可以，关键是传给 `Unmarshal()` 的目标必须是可用的、非 nil 的指针。

### 6. YAML 和结构体字段如何对应

当前示例中：

```yaml
app:
  name: ExchangeApp
```

对应：

```go
type Config struct {
    App struct {
        Name string
    }
}
```

读取后通过：

```go
AppConfig.App.Name
```

访问。

默认匹配时不区分大小写，所以 YAML 的 `app`、`name` 可以匹配 Go 的 `App`、`Name`。

但是，**Go 结构体字段必须导出，也就是首字母大写**：

```go
Name string // 可以被 Viper 填入
name string // 未导出，会被解码器跳过
```

如果配置键和字段名差异较大，可以通过 `mapstructure` 标签指定对应关系：

```yaml
app_name: ExchangeApp
```

```go
type ExampleConfig struct {
    AppName string `mapstructure:"app_name"`
}
```

Viper 默认使用 `mapstructure` 标签进行映射。

### 7. 其他常用操作

#### 7.1 直接读取单个值

执行 `ReadInConfig()` 后，也可以直接从 Viper 读取：

```go
name := viper.GetString("app.name")
port := viper.GetInt("app.port")
host := viper.GetString("database.host")
```

这里的点号表示配置层级。

两种读取方式：

- `GetString()`、`GetInt()`：按配置键逐个读取。
- `Unmarshal()`：集中填入结构体，再通过字段访问。

当前项目使用第二种方式。

#### 7.2 设置默认值

可以在读取配置前设置：

```go
viper.SetDefault("app.port", "3000")
```

当这个配置键没有被其他配置来源设置时，使用默认值。

注意：默认值不会消除文件读取错误。配置文件不存在时，`ReadInConfig()` 仍然会返回错误，需要由代码决定如何处理。

### 8. 容易踩的坑

#### 8.1 相对路径取决于运行目录

```go
viper.AddConfigPath("./config")
```

这里的 `./config` 相对于程序运行时的工作目录。

因此，按照当前项目的布局，应从项目根目录启动程序。它不会自动以 Go 源文件所在目录为起点查找配置。

#### 8.2 初始化前不能访问 nil 指针的字段

```go
var AppConfig *Config
```

刚声明时，`AppConfig` 是 nil。

当前项目需要先成功调用 `InitConfig()`，再访问：

```go
config.AppConfig.App.Port
```

#### 8.3 读取成功不代表所有配置都有效

配置文件能够读取、结构体能够填充，不代表业务要求已经满足。

例如，缺少应用名称时，`Unmarshal()` 不一定报错，新建结构体中的对应字段可能仍然是空字符串。

必填项和取值范围需要另外检查。

#### 8.4 类型转换是 Viper 提供的能力

当前版本的 Viper 可以把 YAML 中的数字端口转换成结构体中的字符串：

```yaml
port: 3000
```

```go
Port string
```

但这不代表 Go 本身允许把整数直接赋值给字符串变量。实际定义配置时，尽量让配置值和字段类型保持一致。

#### 8.5 修改配置后，当前代码需要重启

当前代码只在启动时读取一次配置。

修改 YAML 文件后，需要重新启动程序才能读到新值。

Viper 提供 `WatchConfig()` 监听文件变化；即使启用了监听，已经填好的 `AppConfig` 结构体也需要重新执行 `Unmarshal()` 才能更新。

## JWT

### 1. JWT 在当前项目中的作用

登录成功后，服务端生成 JWT，将用户名和过期时间等信息放入其中，并使用密钥签名。客户端访问需要登录的接口时，把 JWT 放到请求头中：

```http
Authorization: Bearer eyJhbGciOiJIUzI1NiJ9...
```

其中 `Bearer ` 是请求头中的认证方案前缀，后面才是 JWT 字符串。

当前项目的 `GenerateJWT` 使用 `HS256`，写入了两个字段：

| 字段       | 含义                       |
| ---------- | -------------------------- |
| `username` | 当前用户的用户名           |
| `exp`      | 过期时间，使用 Unix 时间戳 |

`ParseJWT` 负责验证 JWT，并取出用户名。**HS256 使用同一把密钥签名和验签，生成端与验证端必须使用相同的密钥。**

JWT 的载荷可以被读取，签名用于检查内容是否被篡改、签名是否与密钥匹配，不会加密载荷，因此不要在里面保存密码等敏感数据。

### 2. 可以复用的固定流程

**处理输入 → 验证 JWT → 读取业务字段 → 返回结果。**

```text
从 Authorization 请求头取得字符串
    ↓
检查是否为空，去掉可能存在的 "Bearer " 前缀
    ↓
调用 jwt.Parse
    ├─ 限定允许的签名算法，例如 HS256
    ├─ 通过回调函数提供验签密钥
    └─ 由库验证签名、过期时间等
    ↓
检查 err，失败就立即返回
    ↓
取得 token.Claims，读取 username 等业务字段
    ↓
检查字段是否存在、类型和值是否符合要求
    ↓
成功返回 username, nil
```

### 3. 关键语法怎么理解

#### 3.1 去掉前缀

当前代码的写法：

```go
if len(tokenString) > 7 && tokenString[:7] == "Bearer " {
	tokenString = tokenString[7:]
}
```

- `"Bearer "` 包括最后的空格，共 7 个字节。
- `tokenString[:7]`：取得前 7 个字节。
- `tokenString[7:]`：取得去掉前 7 个字节之后的内容。
- `&&` 从左往右判断，左边不成立就不会执行右边，因此先检查长度可以避免切片越界。

也可以使用标准库：

```go
tokenString = strings.TrimPrefix(tokenString, "Bearer ")
```

存在指定前缀时移除前缀；不存在时保留原字符串。这个写法允许函数接收带前缀的字符串或原始 JWT。

#### 3.2 jwt.Parse 的回调函数

```go
func(t *jwt.Token) (any, error) {
	return secret, nil
}
```

这是交给 JWT 库调用的匿名函数。库解析出 token 后，会调用它取得验签密钥；此时还没有完成验签。

- `t`：库解析出的 token，可以从中取得签名算法等信息。
- `any`：与 `interface{}` 等价，允许返回不同算法所需的密钥类型；HS256 需要 `[]byte`。
- `return secret, nil`：从回调函数返回密钥及错误状态，JWT 库随后使用密钥验签。

**回调函数返回的是密钥，外层 `ParseJWT` 返回的才是用户名。验签也不是解密。**

#### 3.3 类型断言与 ok

```go
claims, ok := token.Claims.(jwt.MapClaims)
```

尝试把 `token.Claims` 当作 `jwt.MapClaims` 使用。`ok` 是布尔值，表示实际类型是否匹配；使用这种带 `ok` 的写法，类型不匹配时不会因为断言失败而 panic。

`jwt.MapClaims` 可以理解为按字符串字段名保存 JWT 数据的 map：

```go
username, ok := claims["username"].(string)
```

这句先读取 `username` 字段，再检查它是不是字符串。字段不存在或值不是字符串，`ok` 都会是 `false`。空字符串仍然属于字符串，因此还需要按业务要求检查 `username == ""`。

当前代码里的算法检查也是类型断言：

```go
if _, ok := t.Method.(*jwt.SigningMethodHMAC); !ok {
	return nil, errors.New("签名算法不符合要求")
}
```

`_` 表示忽略断言得到的值，只使用 `ok` 判断是否匹配。这个检查接受 HMAC 家族，包括 HS256、HS384、HS512；如果项目只使用 HS256，可以用 `jwt.WithValidMethods` 精确限制。

### 4. 可复用的解析函数示例

下面的模板将 `secret` 作为 `[]byte` 参数传入，并限定 HS256、要求存在过期时间。接入项目时，需要同步调整调用处，让生成端和验证端使用同一份密钥配置。

```go
package utils

import (
	"errors"
	"strings"

	"github.com/golang-jwt/jwt/v5"
)

func ParseJWT(tokenString string, secret []byte) (string, error) {
	// 1. 处理输入：允许传入原始 JWT，或者带 "Bearer " 前缀的字符串。
	tokenString = strings.TrimPrefix(tokenString, "Bearer ")
	if tokenString == "" {
		return "", errors.New("缺少 JWT")
	}

	// HS256 的密钥应至少为 32 字节，并由安全随机源生成。
	// 长度检查只能检查长度，不能保证密钥的随机性。
	if len(secret) < 32 {
		return "", errors.New("JWT 密钥至少需要 32 字节")
	}

	// 2. 限定算法，提供密钥，由 JWT 库完成验证。
	token, err := jwt.Parse(
		tokenString,
		func(t *jwt.Token) (any, error) {
			return secret, nil
		},
		jwt.WithValidMethods([]string{"HS256"}),
		jwt.WithExpirationRequired(),
	)
	if err != nil {
		return "", err
	}

	// 3. 取得通过验证的声明数据。
	claims, ok := token.Claims.(jwt.MapClaims)
	if !ok || !token.Valid {
		return "", errors.New("无效的 JWT")
	}

	// 4. 读取并检查业务字段。
	username, ok := claims["username"].(string)
	if !ok || username == "" {
		return "", errors.New("JWT 缺少有效的用户名")
	}

	// 5. 成功返回用户名。
	return username, nil
}
```

HS256 的密钥应从受控配置或环境变量读取，避免把真实密钥写入代码和笔记。密钥至少 32 字节只是基本要求，容易猜到的字符串即使足够长也不合适。

### 5. 容易混淆的地方

- **解析出内容不代表验证成功。** 业务代码应该先检查 `jwt.Parse` 返回的错误，再使用声明数据。
- **默认检查已有的 `exp`，但默认不强制存在 `exp`。** `jwt.WithExpirationRequired()` 使缺少 `exp` 也成为验证错误。
- **标准字段由库按配置验证，业务字段由自己检查。** 库不会自动要求 `username` 存在且非空。
- **失败应返回明确的错误。** 如果前面已经排除了 `err != nil`，兜底时再写 `return "", err` 就相当于 `return "", nil`，不能表达失败。
- **`token.Valid` 不等于用户拥有所有权限。** 验证 JWT 之后，还需要根据接口要求判断角色、资源归属等权限。
- **认证中间件拒绝请求时，要中止后续处理。** 使用 `ctx.AbortWithStatusJSON(...)` 后，再通过 `return` 结束当前函数；单独 `ctx.JSON(...)` 不会阻止后续处理函数执行。

以后换成读取 `user_id` 等业务字段时，可以保留整体流程，调整字段的生成、读取、类型检查和返回类型。

### 6. 官方资料

- [golang-jwt：解析与验证、算法限制选项](https://golang-jwt.github.io/jwt/usage/parse/)
- [jwt/v5：WithExpirationRequired](https://pkg.go.dev/github.com/golang-jwt/jwt/v5#WithExpirationRequired)
- [RFC 7518：HMAC 签名算法与密钥长度要求](https://www.rfc-editor.org/rfc/rfc7518.html#section-3.2)

## Redis：文章缓存与点赞计数复盘

### 1. 先分清 Redis 在这个项目里的两个用途

| 用途         | 数据从哪里来      | Redis 存什么           | 删除后的影响                           |
| ------------ | ----------------- | ---------------------- | -------------------------------------- |
| 文章列表缓存 | MySQL 查询结果    | 文章列表的 JSON 字符串 | 下次查询可以从 MySQL 重建              |
| 文章点赞计数 | 点赞接口的 `INCR` | 某篇文章的数字         | 当前没有数据库回写，不能自动恢复原计数 |

所以，项目中的 Redis 数据并不全是“数据库数据的缓存”。当前点赞计数直接由 Redis 维护，与 `Article.Likes` 字段没有自动同步。

### 2. 当前客户端版本与初始化

项目使用 `github.com/go-redis/redis v6.15.9+incompatible`，客户端类型为 `*redis.Client`。

```text
main → config.InitConfig → initRedis
                         ↓
                  NewClient 创建客户端
                         ↓
                  Ping 检查是否连接成功
                         ↓
                  global.RedidDB = RedisClient
```

`NewClient` 创建可复用的客户端，`Ping` 执行实际命令检查连接；初始化成功后，Controller 通过包级变量访问它。`RedidDB` 是当前项目变量名，拼写本身不影响功能。

```go
// 当前 v6 写法：不在每次命令的第一个参数传 ctx。
value, err := global.RedidDB.Get(key).Result()
err = global.RedidDB.Set(key, value, 10*time.Minute).Err()
```

网上新版 v9 示例经常写 `Get(ctx, key)`，不要把不同主版本的函数签名直接混用。可对照 [go-redis v6 源码与示例](https://github.com/redis/go-redis/tree/v6.15.9)。

### 3. key 是查找名称，value 是保存内容

```text
key = "articles"
value = [{"ID":1,"Title":"第一篇文章"}, ...]

key = "article:1:likes"
value = "12"
```

`cacheKey` 保存键名，`cachedData` 保存读到的数据。这两个字符串用途不同，写缓存应当继续使用键名：

```go
cachedData, err := global.RedidDB.Get(cacheKey).Result()
// 正确：把 JSON 数据存入同一个 articles 键。
err = global.RedidDB.Set(cacheKey, articleJSON, 10*time.Minute).Err()
```

`article:1:likes` 中的冒号只是人为约定的分隔符，方便表达“文章 → ID → 点赞数”，不是创建目录，也不是 Redis 强制要求的格式。

### 4. 先掌握这五个命令

| 命令 | 当前 v6 调用示例                        | 含义                                        |
| ---- | --------------------------------------- | ------------------------------------------- |
| GET  | `Get(key).Result()`                     | 读取字符串值和错误                          |
| SET  | `Set(key, value, 10*time.Minute).Err()` | 写入值，设置本次写入后的有效期              |
| DEL  | `Del(key).Err()`                        | 删除指定键                                  |
| INCR | `Incr(key).Result()`                    | 整数加一，返回增加后的值和错误              |
| TTL  | `TTL(key).Result()`                     | 查询剩余有效期，返回 `time.Duration` 和错误 |

当前文章列表设置 10 分钟有效期，普通 `GET` 不会自动续期。键到期后读取不到，应用再查数据库重建。Redis 命令行 `TTL` 的特殊值 `-1` 表示没有过期时间，`-2` 表示键不存在；Go 客户端返回类型与命令行展示不同，查看时注意单位。

### 5. `.Result()`、`.Err()` 和 Go 的 if 语法

```go
// 需要结果及错误，例如读取缓存、取得新点赞数。
cachedData, err := global.RedidDB.Get(cacheKey).Result()
likes, err := global.RedidDB.Incr(likeKey).Result()

// 只关心是否成功，例如写缓存、删缓存。
err := global.RedidDB.Del(cacheKey).Err()
```

命令方法返回命令结果对象，`.Result()` 读取“值和错误”，`.Err()` 只读取“错误”。`.Err()` 并不是让 Redis 再执行一次命令。

```go
if err := global.RedidDB.Del(cacheKey).Err(); err != nil {
    // 先执行删除并获得 err，再判断 err 是否非 nil。
    // err 的作用域是这一整个 if 语句。
}
```

`ctx.JSON` 负责写 HTTP 响应，`return` 才负责结束当前函数。错误响应后通常立即 `return`，避免又执行后面的成功响应。

### 6. 缓存不存在和 Redis 故障是两回事

```go
cachedData, err := global.RedidDB.Get(cacheKey).Result()
if err == redis.Nil {
    // 键不存在：首次请求、过期或主动删除后的正常情况。
} else if err != nil {
    // 读取失败：例如连接失败，不能当作普通命中处理。
} else {
    // 缓存命中：cachedData 就是保存的字符串。
}
```

缓存未命中不是文章不存在。即使缓存没有数据，MySQL 中仍可能有很多文章。`DEL` 删除一个本来就不存在的键也不算错误，只是删除数量为 0。

### 7. 为什么要 Marshal 和 Unmarshal

```go
articleJSON, err := json.Marshal(articles)
// []models.Article → JSON 字节切片 []byte，可交给 Set 保存。

var articles []models.Article
err = json.Unmarshal([]byte(cachedData), &articles)
// JSON 字节切片 → Go 文章切片；& 让解码器把值写入变量。
```

Redis 并不认识项目的 Go 结构体类型。这里使用 JSON 作为保存格式，读出来后再恢复为 Go 类型。

`json.Marshal` 为 Redis 准备数据，`ctx.JSON` 为 HTTP 客户端准备响应，两者面向不同地方。把 JSON 字符串直接传给 `ctx.JSON` 可能得到带转义符的 JSON 字符串，而不是预期的数组。

### 8. 文章列表的旁路缓存流程

本节说明已写好的 `GetArticles` 控制器。复盘时，文章列表路由尚未正确绑定到它；需要先修正文末列出的路由问题，才能通过文章列表 URL 使用这段缓存逻辑。

```text
请求文章列表 → GET articles
                 ├─ 命中 → JSON 解码 → 返回文章列表
                 ├─ 不存在 → 查 MySQL → JSON 编码 → SET 10 分钟 → 返回文章列表
                 └─ Redis 故障 → 按当前实现返回 500
```

缓存命中与未命中最后都必须响应客户端。写入缓存不等于已经给客户端返回数据。

下面的复用示例沿用当前策略：数据库、JSON 或 Redis 操作失败时返回 500。假设文件已经导入项目所需的 Gin、GORM、Redis、JSON、HTTP 和 time 包。

```go
func GetArticles(ctx *gin.Context) {
    const key = "articles"
    cachedData, err := global.RedidDB.Get(key).Result()
    if err == nil {
        var articles []models.Article
        if err := json.Unmarshal([]byte(cachedData), &articles); err != nil {
            ctx.JSON(http.StatusInternalServerError, gin.H{"error": "缓存格式错误"})
            return
        }
        ctx.JSON(http.StatusOK, articles)
        return
    }
    if err != redis.Nil {
        ctx.JSON(http.StatusInternalServerError, gin.H{"error": "读取缓存失败"})
        return
    }

    articles, err := gorm.G[models.Article](global.Db).Find(ctx.Request.Context())
    if err != nil {
        ctx.JSON(http.StatusInternalServerError, gin.H{"error": "查询文章失败"})
        return
    }
    articleJSON, err := json.Marshal(articles)
    if err != nil {
        ctx.JSON(http.StatusInternalServerError, gin.H{"error": "编码文章失败"})
        return
    }
    if err := global.RedidDB.Set(key, articleJSON, 10*time.Minute).Err(); err != nil {
        ctx.JSON(http.StatusInternalServerError, gin.H{"error": "写入缓存失败"})
        return
    }
    ctx.JSON(http.StatusOK, articles)
}
```

这是整理后的等价示例，原文件当前使用 `if / else if / else` 分支，两种结构都可以。

### 9. 创建文章成功后为什么删缓存

```text
数据库创建文章成功 → DEL articles → 返回 201
下一次列表请求 → 缓存不存在 → 查到包含新文章的列表 → 重建缓存
```

```go
// 放在数据库创建成功之后；删除的是列表缓存，不是数据库文章。
if err := global.RedidDB.Del(cacheKey).Err(); err != nil {
    ctx.JSON(http.StatusInternalServerError, gin.H{"error": "清理缓存失败"})
    return
}
ctx.JSON(http.StatusCreated, article)
```

当前代码已实现这一步，也已在错误分支添加 `return`。先删缓存再更新数据库可能让并发读请求立即缓存旧数据，所以这里采用先写数据库、再使缓存失效的基础顺序。

但是，数据库创建成功后即使 `DEL` 失败，文章也已经保存。返回 500 不会自动回滚 MySQL，客户端重试可能重复创建。这是当前实现需要继续设计的失败处理，不代表两次操作具有事务保证。

### 10. 点赞：理解 INCR 与当前数据类型

```go
likeKey := "article:" + articleId + ":likes"
newLikes, err := global.RedidDB.Incr(likeKey).Result()
```

`INCR` 是单条原子自增命令：多个请求同时点赞，也不会像应用层“先 GET、加一、再 SET”那样相互覆盖。键不存在时从 0 开始加，第一次得到 1；键内不是有效整数时会报错。[Redis INCR 文档](https://redis.io/docs/latest/commands/incr/)

当前 `LikeArticle` 用 `.Err()` 忽略新增后的计数，只返回成功提示。若需要把新计数返回客户端，就使用 `.Result()`。

当前 `GetArticleLikes` 用 `Get(...).Result()`，所以 `likes` 是字符串，JSON 结果会像 `{"likes":"12"}`。想统一成 JSON 数字，需要再做数字转换或使用相应的数字读取方法并处理错误。

当前文件还有一处实际待修正的变量混淆：缓存不存在时写的是 `likeKey = "0"`。这里应该设置返回值 `likes = "0"`，否则没有点赞的文章会返回空字符串，而不是字符串 `"0"`。

这个点赞实现目前是“每次请求计数加一”，没有验证文章是否存在，也没有实现同一用户只能点赞一次、取消点赞或数据库同步。`INCR` 的原子性不等于业务上的去重。

### 11. 已实现与后续进阶分开记

目前已实现：Redis 初始化与 Ping、文章列表三种读取分支、JSON 编解码、10 分钟 TTL、创建成功删缓存、缓存命中与未命中都响应、错误后结束函数、Redis 点赞自增。

以下是后续可以学习的方向，并未在当前代码中实现：

- **故障降级**：Redis 读失败或缓存格式错误时改查数据库；写缓存失败时记录错误并返回已经查到的数据。需要先明确哪些 Redis 数据能从数据库重建，点赞计数不能直接照搬这种处理。
- **失效失败处理**：数据库写成功、删缓存失败时安排重试，并明确接口成功与失败的语义。
- **并发边界**：查库与回填之间可能发生写入，即使先更新数据库再删缓存，也不能保证绝对实时一致；多个请求同时未命中也可能重复查库。
- **分页与权限**：后续加分页、筛选或按用户查询时，把影响结果的条件纳入键名，例如 `articles:page:1:size:20`；不同用户的数据不能共用一个无区分的列表键。
- **点赞数据可靠性**：当前没有设置点赞键的 TTL，也没有数据库回写。是否需要持久化、如何恢复以及如何防止重复点赞，需要单独设计。

### 12. 下次写缓存时可以直接检查的顺序

1. 先确定数据库与 Redis 各自保存什么，哪些数据可以重建。
2. 设计稳定的键名，区分 key 和 value。
3. 读缓存时区分命中、不存在、操作失败。
4. 未命中后查询数据库，把结果编码、缓存，再返回客户端。
5. 命中后解码，也要返回客户端；每条错误路径都检查是否需要 `return`。
6. 写数据库成功后使相关缓存失效，并考虑删除失败时如何处理。
7. 最后检查空列表、首次请求、第二次命中、新建后的刷新和 Redis 异常这几种场景。

命令含义可以查阅 [Redis DEL 文档](https://redis.io/docs/latest/commands/del/)、[Redis GET 文档](https://redis.io/docs/latest/commands/get/)、[Redis SET 文档](https://redis.io/docs/latest/commands/set/)、[Redis TTL 文档](https://redis.io/docs/latest/commands/ttl/)。

## CORS：让浏览器允许前端跨域访问后端

### 1. 为什么前后端分离时会遇到跨域

浏览器用“协议 + 主机 + 端口”判断两个地址是否同源。

```text
前端：http://localhost:5173
后端：http://localhost:3000
```

这两个地址端口不同，属于不同的源；`localhost` 和 `127.0.0.1` 也是不同主机。
CORS 通过后端返回的响应头，告诉浏览器哪些跨域请求可以由前端 JavaScript 读取响应。
CORS 不负责判断用户是否登录；登录由 JWT 认证中间件处理，权限还需业务判断。
Postman、curl 等客户端不执行浏览器的同源限制，所以接口在这些工具中成功，不代表浏览器跨域请求一定成功。

### 2. 当前项目的 CORS 配置

`router.SetupRouter` 在注册业务路由前，先注册 CORS 中间件：

```go
r.Use(cors.New(cors.Config{
    AllowOrigins:     []string{"http://localhost:5173"},
    AllowMethods:     []string{"GET", "POST", "OPTIONS"},
    AllowHeaders:     []string{"Origin", "Content-Type", "Authorization"},
    ExposeHeaders:    []string{"Content-Length"},
    AllowCredentials: true,
    MaxAge:           12 * time.Hour,
}))
```

这里有三层：`cors.Config{}` 创建配置值，`cors.New` 生成中间件，`r.Use` 注册中间件。

| 配置项             | 作用                                 | 当前项目中的含义                                      |
| ------------------ | ------------------------------------ | ----------------------------------------------------- |
| `AllowOrigins`     | 允许的前端来源                       | 允许 `http://localhost:5173`；不填写后端接口路径      |
| `AllowMethods`     | 声明允许的跨域请求方法               | 允许 GET、POST、OPTIONS；实际接口仍需注册路由         |
| `AllowHeaders`     | 允许浏览器在跨域请求中发送的请求头   | JSON 用 Content-Type，JWT 用 Authorization            |
| `ExposeHeaders`    | 额外允许前端 JavaScript 读取的响应头 | Content-Length 本来就是默认可读响应头，此处通常可省略 |
| `AllowCredentials` | 声明支持携带 Cookie 等凭据的跨域请求 | 当前是 true，是否发送 Cookie 还取决于前端设置         |
| `MaxAge`           | 浏览器缓存预检许可结果的时间         | 当前设置 12 小时，浏览器可能另有时长上限              |

请求头是前端发给后端的信息；响应头是后端返回给前端的信息，不能把 `AllowHeaders` 和 `ExposeHeaders` 混用。
`Origin` 通常由浏览器自动添加，不需要前端手动设置，也通常不必特意列入 `AllowHeaders`。

### 3. 预检 OPTIONS 是什么

带 `Authorization` 请求头、使用 `Content-Type: application/json` 等跨域请求，通常需要浏览器先发预检。

```text
浏览器发送 OPTIONS：可以向这个地址发 POST，并携带这些请求头吗？
    ↓
CORS 中间件响应允许的来源、方法和请求头
    ↓
浏览器检查通过，再发送实际的 GET / POST 等业务请求
    ↓
后端执行 JWT 中间件和 Controller
```

CORS 中间件会处理符合来源规则的预检，请将它注册在 JWT 中间件之前。
否则认证中间件可能把没有 JWT 的预检提前拒绝，实际业务请求也就无法发出。
`MaxAge` 缓存的是预检许可结果，不是 Redis 里的文章数据，也不是 JWT 的有效期。
预检通过不会自动创建接口，更不会跳过实际业务请求的认证。

### 4. JWT 请求头和 Cookie 凭据的区别

前端手动设置 `Authorization: Bearer ...` 时，关键是把 `Authorization` 列入 `AllowHeaders`。
不能因为使用了 JWT，就认为 `AllowCredentials` 必须为 true。
如果需要跨域发送 Cookie，后端需要相应的凭据许可，前端也需要例如 `credentials: "include"` 的设置；Cookie 自身规则同样会影响发送。
`AllowCredentials: true` 不会替前端自动添加 Cookie 或 JWT。

### 5. 当前注释掉的 AllowOriginFunc

```go
// AllowOriginFunc: func(origin string) bool {
//     return origin == "https://github.com"
// },
```

这是将匿名函数作为“动态判断来源”的回调配置给中间件。
`origin` 来自请求的 Origin 头；返回 true 代表认可该来源，false 代表不认可。
上面函数目前被注释，所以不会运行，也不会额外放行 GitHub。

项目安装的 `gin-contrib/cors v1.7.9` 会先检查 `AllowOrigins` 等规则，未命中再执行 `AllowOriginFunc`。
因此，列表已放行的来源不会被这个回调返回 false 撤销；两者同时配置不是“必须同时满足”。
只有几个固定前端地址时，使用来源列表更直观；规则确实需要动态判断时，再考虑回调。

参考：[CORS 配置字段](https://github.com/gin-contrib/cors#configuration-reference)、[v1.7.9 来源校验实现](https://github.com/gin-contrib/cors/blob/v1.7.9/config.go)、[MDN CORS](https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/CORS)。

## main：启动服务、并发运行与优雅关闭

### 1. 项目启动顺序

```text
main 开始
    ↓
config.InitConfig：读取配置，初始化 MySQL 和 Redis
    ↓
router.SetupRouter：创建 Gin 引擎，注册中间件和路由
    ↓
读取监听地址，为空时使用 :8080
    ↓
创建 http.Server，交给新的 goroutine 启动监听
    ↓
main 注册并等待退出信号
```

`SetupRouter` 只是准备路由规则，`http.Server{}` 只是创建服务器对象；真正启动监听的是 `ListenAndServe()`。
地址 `":3000"` 中冒号不能省略，它表示监听本机可用网络接口的 3000 端口。

### 2. http.Server 和 Gin 各负责什么

```go
srv := &http.Server{
    Addr:    port,
    Handler: r,
}
```

`srv` 的类型是 `*http.Server`；保留它，后面就可以调用 `srv.Shutdown(ctx)` 控制关闭。
`r` 是 `*gin.Engine`，实现了标准库 `http.Handler` 接口，所以可以赋给 `Handler`。
HTTP 服务器负责网络监听、连接和请求接收；Gin 负责执行中间件、匹配路由、调用 Controller。

### 3. 为什么使用 go func() { ... }()

```go
go func() {
    if err := srv.ListenAndServe(); err != nil && err != http.ErrServerClosed {
        log.Fatalln(err)
    }
}()
```

`func() { ... }` 定义匿名函数，末尾 `()` 调用它，前面的 `go` 让调用在新 goroutine 中并发运行。
goroutine 是 Go 的并发执行单元，不等于每个都独占一个操作系统线程，也不保证两个任务同时占用两个 CPU。
`ListenAndServe` 在服务运行期间会持续阻塞；把它放进新 goroutine，main 才能继续注册和等待退出信号。
main 不会自动等待所有 goroutine：main 一旦返回，整个 Go 程序就结束。
标准 HTTP 服务器还会管理用于处理连接等工作的 goroutine，不需要手写“每来一个请求就启动 main”。

`http.ErrServerClosed` 是正常关闭时的返回值，所以需要排除；端口占用等启动错误仍然要处理。
这里若遇到真正的监听错误，`log.Fatalln` 会结束整个进程，并非只结束服务 goroutine。

### 4. 通道、信号与阻塞等待

```go
quit := make(chan os.Signal, 1)
signal.Notify(quit, os.Interrupt)
<-quit
```

`chan os.Signal` 表示可以传递操作系统信号的通道，`make` 创建它。
容量 `1` 表示可以暂存一个待接收的信号，不是只允许程序收到一次信号。
信号包投递通知时不会一直阻塞等待接收者，有缓冲可容纳尚未被 main 接收的通知；它也不保证无遗漏保存所有信号。
`os.Interrupt` 在当前环境对应 SIGINT，终端按 Ctrl+C 通常产生这个信号。
`signal.Notify` 注册后，将此信号转交给通道处理，取代它默认立即结束进程的行为。
`<-quit` 从通道接收一个值；这里不需要信号的具体值，所以没有赋给变量。

没有信号时，只有执行这行的 main goroutine 在等待；HTTP 服务和请求处理仍然正常运行。
收到信号后，接收操作完成，main 继续执行后面的关闭代码。
当前只注册 SIGINT，没有注册 SIGTERM；进程管理器或容器发送 SIGTERM 时，不会进入这段优雅关闭流程。
需要处理 SIGTERM 时，可以导入 `syscall`，再注册 `signal.Notify(quit, os.Interrupt, syscall.SIGTERM)`。

### 5. 超时上下文和 Shutdown

```go
log.Println("Shutdown Server.....")
ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
defer cancel()
if err := srv.Shutdown(ctx); err != nil {
    log.Fatalln("Server Showdown:", err)
}
log.Println("Server Exiting...")
```

这里的 `ctx` 是标准库 `context.Context`，不是 Gin 的 `*gin.Context`。
`context.Background()` 提供独立的根上下文；关闭服务器不应依赖某一个 HTTP 请求是否已经取消。
`WithTimeout` 创建带截止时间的子上下文，并返回用于释放资源的 `cancel` 函数。
5 秒从创建这个子上下文的时刻开始计算，不是从程序启动或收到 Ctrl+C 的时刻开始计算。
`defer cancel()` 表示 main 正常返回时调用 cancel，提前关闭完成时也能释放计时器等资源。

`Shutdown` 的顺序是：关闭监听器，关闭空闲连接，再等待活动请求所在连接变为空闲并关闭。
它会停止接受新连接，给已在处理的请求完成工作的机会；没有活动请求时通常很快返回，不会固定睡满 5 秒。
它不会主动关闭或等待 WebSocket 这类被劫持的连接，这类连接需要另外管理。

### 6. 关闭时两个 goroutine 的时间顺序

```text
main：收到信号 → 创建超时 ctx → 调用 Shutdown → 等待活动请求 → 打印退出提示 → 返回
                                      ↓
服务 goroutine：ListenAndServe 返回 ErrServerClosed → 正常结束该 goroutine
```

关闭监听器后，`ListenAndServe` 就可能先返回；这不代表所有请求已经完成。
main 仍在等待 `Shutdown` 返回，因此不会因为服务 goroutine 结束就提前退出程序。
关闭成功后，main 打印完成日志、执行 `defer cancel()`，随后进程结束。

如果超时，`Shutdown` 返回通常为 `context.DeadlineExceeded` 的错误；它本身不会强行关闭剩余活动连接。
但当前错误分支调用 `log.Fatalln`，会立即 `os.Exit(1)`，整个进程和未完成请求随之终止，defer 不会执行。
正常关闭前、关闭完成后的日志当前都使用 `log.Println`，不会提前终止关闭流程。
记住：`Println` 是打印；`Fatal/Fatalln` 是打印后以错误码 1 退出，不能用来表达普通进度。

### 7. 当前关闭流程的边界

`srv.Shutdown` 管理 HTTP 服务，不会替程序关闭 MySQL、Redis 客户端，也不会自动等待所有自定义后台任务。
当前 main 尚未单独安排这些资源的关闭；若以后增加后台工作，需要同时设计它们的停止和等待流程。
当前也没有在第一次信号后恢复 SIGINT 的默认行为，所以不能假定再次 Ctrl+C 会自动强制退出。

参考：[Server.Shutdown](https://pkg.go.dev/net/http#Server.Shutdown)、[os/signal](https://pkg.go.dev/os/signal)、[context.WithTimeout](https://pkg.go.dev/context#WithTimeout)、[log.Fatal](https://pkg.go.dev/log#Fatal)。

## 我容易混淆的知识点与复习方法

这些知识点来自本次项目中实际反复提问的地方，复习时重点说清“谁调用谁、数据从哪里到哪里、出错后程序往哪里走”。

| 容易混淆的地方      | 应该记住的区别                                                                        | 可以自己做的小练习                                        |
| ------------------- | ------------------------------------------------------------------------------------- | --------------------------------------------------------- |
| 模块与包            | 一个模块管理依赖和版本，多个包按职责组织代码                                          | 解释为什么 config 目录不执行 go mod init                  |
| 全局与指针          | 包级声明决定变量作用域，首字母大写决定能否导出，指针不是“全局开关”                    | 用非指针包级变量验证仍可跨文件使用                        |
| 类型与变量          | `type User struct{...}` 定义类型，`var user User` 创建变量                            | 看下面的匿名结构体例子，判断变量何时创建                  |
| `*` 与 `&`          | `*User` 是指针类型，`&user` 取地址，`*p` 取指向的值                                   | 解释为什么 JSON 绑定和 GORM Create 传指针                 |
| `:=` 与 `=`         | 同一作用域短声明至少有一个新变量；已有变量重新赋值用 `=`                              | 解释 `articles, err := ...` 为什么可以省略前面的 var      |
| if 判断字符串       | Go 和 Java 要求布尔条件；JavaScript 可作真值转换                                      | 把“没有 token”写成 Go 的 `token == ""`                    |
| JSON 绑定方向       | 请求 JSON → Go 变量；返回响应时方向相反                                               | 把 JSON 键改成 user_name，观察标签应如何同步              |
| 函数值与函数调用    | `controllers.Login` 是交给框架稍后调用，`AuthMiddleware()` 是现在调用工厂取得 Handler | 在纸上标出注册路由与处理请求各发生在哪个时间              |
| 回调与返回值        | JWT 回调返回密钥，CORS 回调返回是否认可来源，调用时机由库决定                         | 分别说明两个匿名函数由谁调用、返回给谁                    |
| 两种 Context        | Gin ctx 处理 HTTP 业务，Request.Context 传取消和截止时间                              | 解释为什么 ctx.Set 的值不会自动进入 Request.Context.Value |
| 返回错误与写响应    | error 是函数返回值，ctx.JSON 写响应，return 结束函数                                  | 检查一个错误分支后是否还会执行成功响应                    |
| 缓存的 key 与 value | key 是查找名称，value 是文章 JSON 或计数字符串                                        | 用 articles 和 cachedData 解释之前写错缓存键的原因        |
| JSON 的三种调用     | ShouldBindJSON 读请求，Marshal/Unmarshal 做数据转换，ctx.JSON 写响应                  | 画出缓存命中、未命中各自的数据转换方向                    |
| 并发与等待          | go 启动并发执行，通道接收只等待当前 goroutine，main 返回会结束整个进程                | 分别去掉 go 或等待信号步骤，推演服务生命周期              |

匿名结构体变量不是“只有类型，没有实例”：

```go
var input struct {
    Username string `json:"username"`
    Password string `json:"password"`
}
// 声明已经创建了 input 变量，两个字段的初始值都是空字符串。
```

HTTP 响应也可以按下面的映射复习：

| 情况                    | 常用状态码 | 说明                                                     |
| ----------------------- | ---------- | -------------------------------------------------------- |
| 查询成功                | 200        | 返回单个对象或数组                                       |
| 创建成功                | 201        | 例如文章、汇率创建成功；当前注册接口仍返回 200           |
| JSON 格式或输入校验失败 | 400        | 需要客户端调整请求                                       |
| 未登录或令牌无效        | 401        | 认证失败                                                 |
| 已认证但不允许访问      | 403        | 权限问题，不能只凭 JWT 有效就放行所有操作                |
| 详情不存在              | 404        | 常见于 First 查找单条记录；Find 空列表通常返回 200 和 [] |
| 用户名唯一约束冲突      | 409        | 已有同名用户                                             |
| 数据库等内部操作失败    | 500        | 客户端返回简洁提示，详细原因放服务端日志                 |

直接 `ctx.JSON(200, articles)` 返回数组；使用 `gin.H{"data": articles}` 则在数组外包一层对象。两种都是 JSON，选择一种稳定的接口约定即可。结构体没有 json 标签时，响应键通常沿用导出的 Go 字段名，不会自动变成所有项目都通用的 snake_case。

## 本次复盘时仍需核对的实现

以下是阅读当前源码得到的学习记录，不表示已经替你修改业务代码；以后修复后可以更新这一节。

| 位置                                      | 复盘时看到的情况                                                     | 应学习和核对的点                                                                                    |
| ----------------------------------------- | -------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| `router/router.go`                        | GET `/api/articles` 绑定的是 `GetArticleLikes`                       | 若目标是文章列表，应绑定已有 `GetArticles`。缓存函数写好后，还要确认请求能真正进入它                |
| `controllers/like_controller.go`          | 未命中时给 `likeKey` 赋值 `"0"`                                      | 应核对为给返回变量 `likes` 赋值；否则当前没有点赞的响应值仍是空字符串                               |
| `controllers/auth_controller.go`          | Login 先比较密码，再检查查询 err                                     | 查询 → 处理错误 → 使用结果。账号不存在与真正的数据库故障需要正确区分                                |
| `controllers/auth_controller.go`          | 注册直接绑定 User，尚无独立必填输入；登录绑定失败会打印整个输入      | 使用输入结构体约束接收字段，校验必填项；日志避免记录密码                                            |
| `utils/utils.go`                          | 密钥直接写在工具函数中，解析只限制整个 HMAC 家族                     | 统一读取密钥配置；参考 JWT 模板精确限制 HS256、要求 exp，并检查业务字段非空。模板与当前函数签名不同 |
| `controllers/exchange_rate_controller.go` | 列表 Find 的错误处理中包含 ErrRecordNotFound                         | Find 没有结果是正常空列表；不要把详情 First 的不存在逻辑机械套用到列表                              |
| `controllers/article_controller.go`       | 已实现创建后 DEL 缓存，但删除失败会在文章已保存后返回 500            | Redis 与 MySQL 没有自动的跨系统事务，接口重试和缓存失效失败需要设计                                 |
| 文章列表缓存与点赞                        | Redis 故障当前返回 500；点赞计数未回写 MySQL、未限制重复点赞         | 缓存故障降级与计数可靠性分别处理，不能认为所有 Redis 数据都能随便删掉重建                           |
| 认证中间件与文章                          | 只保存已认证的 username，尚未建立文章作者关联                        | 认证和资源权限是不同步骤；后续按用户查询时，SQL 和缓存键都需要考虑用户范围                          |
| `main.go`                                 | 已正确用 Println 打印正常关闭提示，只注册 SIGINT，超时分支仍用 Fatal | 按部署需要学习 SIGTERM、资源关闭顺序及后台任务等待；Fatal 会跳过 defer                              |

这里的复盘是静态阅读，不替代真实接口验证。尤其要分别验证“函数写对”和“路由接对”，两者都满足才能得到预期行为。

## 下次做类似项目时的复用顺序

1. **先搭骨架**：一个 go.mod，按 config、models、controllers、router 等职责分包；新增包不重新初始化模块。
2. **先把启动链接通**：配置读取成功后初始化 MySQL/Redis；在局部句柄上完成连接池和迁移，再发布共享入口。
3. **先写最小接口**：定义请求输入 → ShouldBindJSON → 校验 → 业务操作 → 分类处理错误 → 返回响应；错误后检查 return。
4. **实现身份链**：注册哈希保存密码；登录先检查查询错误、再比较密码；客户端携带 JWT，认证中间件验签后把身份传给 Controller。
5. **再加缓存**：先明确源数据、key、value、TTL、命中/未命中/故障、写后失效；不要把缓存实现直接等同于数据已经可靠持久化。
6. **接浏览器**：核对实际前端 Origin、JSON 和 Authorization 请求头、预检与认证顺序；不要只用非浏览器工具验证 CORS。
7. **补生命周期**：HTTP 服务并发启动，main 等信号，Shutdown 等已有请求，并在请求完成后安排其他资源的关闭。
8. **最后核对接线**：逐条确认 URL、HTTP 方法、中间件、Controller、数据库与缓存键的对应关系。
