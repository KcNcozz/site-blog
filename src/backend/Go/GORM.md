# GORM 基础与常用操作

面向 Go、Gin、MySQL 项目的 GORM 入门与日常查询参考。

- **API 版本**：示例以 GORM 泛型 API 为主，要求 GORM v1.30.0 或以上版本。
- **示例模型**：使用博客文章 `Article` 演示模型定义与增删改查。
- **代码使用**：各代码块为独立片段，需要放入相应函数并补齐 `import`；数据操作示例假设已初始化 `db` 和 `ctx`。
- **文档来源**：各主题附有对应的 GORM 官方文档链接。

## 基础概念

### 对象与数据表的映射

ORM 的核心是“对象与关系表之间的映射”：

| Go 中的东西  | 数据库中的对应关系 |
| ------------ | ------------------ |
| 结构体类型   | 表                 |
| 结构体字段   | 列                 |
| 一个结构体值 | 一行记录           |
| 结构体切片   | 多行记录           |

例如，一个 `Article` 值表示一篇文章，一组 `[]Article` 表示多篇文章。

参考：[官方文档：模型定义](https://gorm.io/zh_CN/docs/models.html)。

### 框架与数据库的职责

GORM 与 Gin、Viper、MySQL 的职责如下：

| 工具  | 职责                                           |
| ----- | ---------------------------------------------- |
| Viper | 读取端口、数据库地址等配置                     |
| Gin   | 接收 HTTP 请求，返回 HTTP 响应                 |
| GORM  | 把 Go 中的数据库操作转换成 SQL，并处理查询结果 |
| MySQL | 实际保存数据                                   |

一次查询请求可以这样理解：

```text
浏览器请求查询文章
       ↓
Gin 接收请求
       ↓
使用 GORM 查询
       ↓
MySQL 执行 SQL，返回数据
       ↓
GORM 把结果转换成 Go 结构体
       ↓
Gin 把结构体转换成 JSON 返回
```

## API 风格

当前文档同时展示传统 API 和泛型 API。

**泛型 API 从 GORM v1.30.0 开始提供，官方建议新项目优先使用它。两套 API 都受支持。**

### 传统 API

```go
var article Article

err := db.Where("id = ?", 1).First(&article).Error
```

特点：

- 通过指针传入接收查询结果的变量。
- 执行操作后，通常通过返回结果的 `.Error` 获取错误。

### 泛型 API

```go
article, err := gorm.G[Article](db).
    Where("id = ?", 1).
    First(ctx)
```

从左到右理解：

| 部分                  | 意思                        |
| --------------------- | --------------------------- |
| `db`                  | 数据库操作入口              |
| `gorm.G[Article](db)` | 指定操作的是 `Article` 模型 |
| `Where(...)`          | 添加查询条件                |
| `First(ctx)`          | 执行查询，取一条记录        |
| `article`             | 查询得到的文章              |
| `err`                 | 查询过程中出现的错误        |

`ctx` 的类型是 `context.Context`，可以携带取消信号、超时等信息。在独立程序中可以先写：

```go
import "context"

// 放在函数内。
ctx := context.Background()
```

后续示例统一使用泛型 API。阅读传统代码时，重点留意两套 API 获取结果和错误的方式不同。

参考：[官方文档：泛型 API](https://gorm.io/zh_CN/docs/the_generics_way.html)、[官方文档：错误处理](https://gorm.io/zh_CN/docs/error_handling.html)。

## 模型定义

### 文章模型示例

以下使用文章模型作为示例：

```go
type Article struct {
    gorm.Model

    Title     string `gorm:"size:200;not null"`
    Content   string `gorm:"type:text"`
    Published bool
}
```

GORM 模型使用普通的 Go 结构体定义。

### `gorm.Model` 公共字段

`gorm.Model` 是 GORM 提供的结构体。嵌入它后，文章就包含这些常用字段：

| 字段        | 作用                   |
| ----------- | ---------------------- |
| `ID`        | 主键，用来标识一条记录 |
| `CreatedAt` | 创建时间               |
| `UpdatedAt` | 更新时间               |
| `DeletedAt` | 软删除标记             |

因此可以直接访问：

```go
article.ID
article.CreatedAt
```

GORM 会按照约定管理创建时间和更新时间。

### 表名与列名约定

```text
Article   → articles 表
Title     → title 列
CreatedAt → created_at 列
```

默认情况下，表名采用结构体名的复数形式，列名采用下划线命名形式。需要时可以自定义这些规则。

## 字段标签

### 标签语法与列映射

GORM 字段标签写在结构体字段后面，用来说明字段如何对应数据库列、使用什么类型和约束。

```go
Title string `gorm:"column:article_title;size:200;not null"`
```

可以拆开理解：

| 部分                   | 含义                           |
| ---------------------- | ------------------------------ |
| `Title`                | Go 中的字段名                  |
| `string`               | Go 中的类型                    |
| `column:article_title` | 数据库列名使用 `article_title` |
| `size:200`             | 设置列的长度                   |
| `not null`             | 数据库列不允许为 `NULL`        |

标签用反引号包裹，`gorm:"..."` 里面的多个选项通过分号 `;` 分隔。带参数的选项通常使用 `选项名:值` 的形式。

标签是可选的，不写时 GORM 会按照默认约定处理。例如，本文基础模型中的 `Article.Title` 默认对应 `title` 列；`column` 标签用于自定义列名。

参考：[官方文档：字段标签](https://gorm.io/zh_CN/docs/models.html#字段标签)。

### 常用字段标签速查

| 标签示例           | 作用                                   |
| ------------------ | -------------------------------------- |
| `primaryKey`       | 指定为主键                             |
| `autoIncrement`    | 设置自动递增                           |
| `column:user_name` | 指定数据库列名                         |
| `type:text`        | 指定数据库列类型，例如 MySQL 的 `TEXT` |
| `size:100`         | 设置列的长度                           |
| `not null`         | 不允许为 `NULL`                        |
| `default:0`        | 设置默认值                             |
| `index`            | 创建普通索引                           |
| `uniqueIndex`      | 创建唯一索引                           |
| `comment:文章标题` | 添加数据库字段注释                     |
| `autoCreateTime`   | 自动记录创建时间                       |
| `autoUpdateTime`   | 自动记录创建和更新时间                 |
| `-:all`            | 忽略该字段的读写和迁移                 |

普通索引主要用于支持查询；唯一索引还会约束值的唯一性。这些索引可以在 `AutoMigrate()` 或建表时创建。

`CreatedAt`、`UpdatedAt` 已经是 GORM 约定识别的时间字段。使用其他字段名时，可以通过 `autoCreateTime`、`autoUpdateTime` 指定自动时间管理行为。

参考：[官方文档：字段标签](https://gorm.io/zh_CN/docs/models.html#字段标签)、[官方文档：数据库索引](https://gorm.io/zh_CN/docs/indexes.html)。

### 标签配置示例

下面的独立模型集中演示常用标签：

```go
type ArticleTagExample struct {
    gorm.Model

    // 标题：长度 200，不允许为 NULL，并添加数据库注释。
    Title string `gorm:"size:200;not null;comment:文章标题"`

    // 文章标识：长度 100，不允许为 NULL，并创建唯一索引。
    Slug string `gorm:"size:100;not null;uniqueIndex"`

    // 正文：使用 MySQL 的 TEXT 类型。
    Content string `gorm:"type:text"`

    // 阅读次数：默认值为 0。
    ViewCount int `gorm:"default:0"`

    // 临时计算的展示文本：不参与数据库读写和迁移。
    Preview string `gorm:"-:all"`
}
```

`gorm.Model` 已经包含带有主键标签的 `ID`，不需要再声明同名主键字段。

### 数据库与 JSON 字段映射

同一个字段可以同时包含多种标签，不同的库负责读取各自的标签：

```go
Title string `gorm:"column:article_title;size:200" json:"title"`
```

| 名称            | 使用位置                            |
| --------------- | ----------------------------------- |
| `Title`         | Go 代码中的字段名                   |
| `article_title` | 数据库中的列名，由 `gorm` 标签指定  |
| `title`         | JSON 中的字段名，由 `json` 标签指定 |

例如，序列化为 JSON 后：

```json
{
  "title": "我的第一篇文章"
}
```

`gorm` 标签内部的多个选项用分号分隔；`gorm` 和 `json` 这两组标签之间使用空格分隔。

### 标签约束与默认值规则

**非 NULL 和空字符串不同。** `not null` 禁止的是 `NULL`，并不禁止空字符串 `""`。标题不能为空仍需要业务代码检查。

**建表相关标签需要应用到数据库。** 修改列名、长度、索引等标签后，需要通过迁移或相应 SQL 更新数据库结构，标签本身不会立即修改已有表。

**默认值会影响创建记录时的零值处理。** 对于声明了默认值的字段，使用结构体创建记录时，`0`、`false`、`""` 等零值可能被标签中的默认值替代。例如：

```go
Age int `gorm:"default:18"`
```

在常见的结构体创建操作中，如果 `Age` 是 `0`，GORM 会使用默认值 `18`。需要区分“没有提供值”和“明确保存 0”时，可以考虑使用指针等表示方式。

这与[更新中的零值处理](#更新中的零值处理)是不同的规则：`default` 主要涉及创建记录时的默认值；`Updates()` 的零值处理涉及更新行为。

**字段仍需要首字母大写。** 给小写字段添加标签，不会让它变成可导出的字段，未导出的字段不会被映射。

参考：[官方文档：默认值](https://gorm.io/zh_CN/docs/create.html#默认值)、[官方文档：模型定义](https://gorm.io/zh_CN/docs/models.html)。

## 数据库连接

### 安装依赖

在已有 `go.mod` 的模块目录中执行：

```sh
go get gorm.io/gorm
go get gorm.io/driver/mysql
```

### 驱动导入

```go
import (
    "gorm.io/driver/mysql"
    "gorm.io/gorm"
)
```

### 连接初始化

```go
dsn := "demo:demo_password@tcp(127.0.0.1:3306)/exchange_db?charset=utf8mb4&parseTime=true&loc=Local"

db, err := gorm.Open(mysql.Open(dsn), &gorm.Config{})
if err != nil {
    log.Fatal("连接数据库失败：", err)
}
```

这里使用标准库 `log` 处理启动错误，使用时需要导入 `log`。

### DSN 连接字符串

DSN 是描述数据库连接信息的字符串。上面的示例使用演示账号，实际使用时替换为自己的配置。

| 内容              | 意思                             |
| ----------------- | -------------------------------- |
| `demo`            | 用户名                           |
| `demo_password`   | 密码                             |
| `127.0.0.1:3306`  | 数据库地址和端口                 |
| `exchange_db`     | 数据库名                         |
| `charset=utf8mb4` | 连接使用的字符集                 |
| `parseTime=true`  | 支持把日期时间读取为 Go 时间类型 |
| `loc=Local`       | 驱动解析时间时使用本地时区       |

### 数据库句柄与 GORM 配置

- `db` 的类型是 `*gorm.DB`，可以理解为数据库操作入口，底层使用连接池。
- `mysql.Open(dsn)` 提供 MySQL 的驱动配置。
- `gorm.Open(...)` 根据驱动和选项初始化 GORM。
- `&gorm.Config{}` 是 GORM 自己的选项配置，和项目中读取 YAML 的 `config.Config` 是不同类型。

通常在程序启动时创建 `db`，然后供请求处理代码使用。

参考：[官方文档：连接数据库](https://gorm.io/zh_CN/docs/connecting_to_the_database.html)。

## 表结构迁移

只有结构体定义，还不代表数据库已经有对应的表。学习时可以使用：

```go
if err := db.AutoMigrate(&Article{}); err != nil {
    log.Fatal("迁移表结构失败：", err)
}
```

含义：让 GORM 根据 `Article` 模型检查并迁移表结构。

`AutoMigrate()` 可以：

- 创建缺失的表。
- 补充缺失的列、约束、外键和索引。
- 处理部分已有列定义的变更。

它不会自动删除已经不用的列。

需要区分：

| 方法            | 操作对象   |
| --------------- | ---------- |
| `AutoMigrate()` | 表结构     |
| `Create()`      | 表中的数据 |

参考：[官方文档：迁移](https://gorm.io/zh_CN/docs/migration.html)。

## 增删改查

### 创建记录

对应 SQL 中的 `INSERT` 操作。

```go
article := Article{
    Title:     "我的第一篇文章",
    Content:   "开始学习 GORM",
    Published: false,
}

err := gorm.G[Article](db).Create(ctx, &article)
if err != nil {
    log.Println("创建文章失败：", err)
    return
}

fmt.Println("新文章 ID：", article.ID)
```

使用 `fmt.Println` 时需要导入标准库 `fmt`。

#### 创建时的指针与主键回填

`&article` 表示取得这个结构体的地址。

创建成功后，GORM 可以把生成的主键等信息写回这个结构体，因此能通过 `article.ID` 获取新记录的 ID。

参考：[官方文档：创建](https://gorm.io/zh_CN/docs/create.html)。

### 查询记录

对应 SQL 中的 `SELECT` 操作。

#### 按主键查询

```go
article, err := gorm.G[Article](db).
    Where("id = ?", 1).
    First(ctx)
```

含义：查询 ID 等于 1 的文章。

`?` 是参数占位符：SQL 条件和参数值分开传入。来自用户的值应通过参数传递。

```go
Where("title = ?", userInput)
```

查询值使用占位符；表名、排序字段等 SQL 结构应由代码明确控制。

参考：[官方文档：查询参数](https://gorm.io/zh_CN/docs/security.html)。

#### 条件与列表查询

```go
articles, err := gorm.G[Article](db).
    Where("published = ?", true).
    Order("id DESC").
    Limit(10).
    Offset(0).
    Find(ctx)
```

从上到下读取：

```text
操作 Article
    ↓
只查询已发布文章
    ↓
按 ID 从大到小排序
    ↓
最多取 10 条
    ↓
跳过前 0 条
    ↓
执行查询
```

`articles` 的类型是 `[]Article`。查询后也需要处理 `err`。

#### 查询方法速查

| 方法     | 用途                   |
| -------- | ---------------------- |
| `Where`  | 筛选条件               |
| `Order`  | 排序                   |
| `Limit`  | 限制返回数量           |
| `Offset` | 跳过指定数量           |
| `First`  | 取一条，默认按主键升序 |
| `Take`   | 取一条，不指定排序     |
| `Last`   | 取一条，默认按主键降序 |
| `Find`   | 查询列表               |

#### 分页查询

```go
offset := (page - 1) * pageSize

articles, err := gorm.G[Article](db).
    Order("id DESC").
    Limit(pageSize).
    Offset(offset).
    Find(ctx)
```

使用前需要保证 `page >= 1`、`pageSize > 0`。

例如每页 10 条：

| 页码    | Offset | Limit |
| ------- | ------ | ----- |
| 第 1 页 | 0      | 10    |
| 第 2 页 | 10     | 10    |
| 第 3 页 | 20     | 10    |

参考：[官方文档：查询](https://gorm.io/zh_CN/docs/query.html)。

### 更新记录

对应 SQL 中的 `UPDATE` 操作。

#### 单字段更新

```go
err := gorm.G[Article](db).
    Where("id = ?", 1).
    Update(ctx, "title", "修改后的标题")
```

#### 多字段更新

```go
rows, err := gorm.G[Article](db).
    Where("id = ?", 1).
    Updates(ctx, Article{
        Title:   "新标题",
        Content: "新内容",
    })
```

- `rows`：操作影响的记录数。
- `err`：操作错误。

更新没有报错，也不一定表示找到了目标记录，可以结合返回的记录数判断。

#### 更新中的零值处理

使用结构体执行 `Updates()` 时，默认忽略零值字段，例如：

- `false`
- `0`
- `""`

因此，下面的代码不能直接依靠默认行为把发布状态改为 `false`：

```go
rows, err := gorm.G[Article](db).
    Where("id = ?", 1).
    Updates(ctx, Article{Published: false})
```

可以明确更新这一列：

```go
err := gorm.G[Article](db).
    Where("id = ?", 1).
    Update(ctx, "published", false)
```

也可以明确选择需要更新的字段：

```go
rows, err := gorm.G[Article](db).
    Where("id = ?", 1).
    Select("Published").
    Updates(ctx, Article{Published: false})
```

这些操作后都需要检查 `err`。

参考：[官方文档：更新](https://gorm.io/zh_CN/docs/update.html)。

### 删除记录与软删除

```go
err := gorm.G[Article](db).
    Where("id = ?", 1).
    Delete(ctx)
```

因为本文的 `Article` 模型嵌入了 `gorm.Model`，包含 `DeletedAt`，所以这里默认执行软删除：

```text
设置 deleted_at
       ↓
普通查询不再返回这条记录
       ↓
数据仍然保留在表里
```

模型没有配置软删除字段时，删除行为会不同。

更新和删除都应明确写出目标条件。GORM 默认会阻止没有条件的全局更新和删除，并返回 `ErrMissingWhereClause`。

参考：[官方文档：删除与软删除](https://gorm.io/zh_CN/docs/delete.html)。

## 错误处理

查询单篇文章时：

```go
article, err := gorm.G[Article](db).
    Where("id = ?", 1).
    First(ctx)

if errors.Is(err, gorm.ErrRecordNotFound) {
    fmt.Println("文章不存在")
    return
}

if err != nil {
    log.Println("查询失败：", err)
    return
}

fmt.Println(article.Title)
```

这里使用了标准库 `errors`，需要导入：

```go
import "errors"
```

| 情况                | 含义                           |
| ------------------- | ------------------------------ |
| `ErrRecordNotFound` | 查询执行了，但没有找到目标记录 |
| 其他错误            | 可能是连接、SQL、超时等问题    |

需要记住：

- `First`、`Take`、`Last` 查不到记录会返回 `ErrRecordNotFound`。
- 使用 `Find` 查询列表时，没有匹配记录通常是空结果，不属于这个错误。
- 创建、更新、删除等操作，也都需要检查返回的错误。

参考：[官方文档：错误处理](https://gorm.io/zh_CN/docs/error_handling.html)。

## 关联与预加载

### 关联类型

掌握单表操作后，再学习关联：

| 内容         | 解决什么问题           | 博客中的例子         |
| ------------ | ---------------------- | -------------------- |
| Belongs To   | 当前记录属于谁         | 文章属于某个作者     |
| Has One      | 一个对象拥有一个对象   | 用户拥有一份个人资料 |
| Has Many     | 一个对象拥有多个对象   | 文章拥有多条评论     |
| Many To Many | 两边都可以对应多个对象 | 文章和标签           |

例如，文章和评论是一对多关系：

```text
文章 A → 评论 1、评论 2、评论 3
文章 B → 评论 4、评论 5
```

参考：[官方文档：Has Many](https://gorm.io/zh_CN/docs/has_many.html)。

### 预加载关联数据

假设 `Article` 模型已经定义了 `Comments` 关联字段，可以写：

```go
article, err := gorm.G[Article](db).
    Preload("Comments", nil).
    Where("id = ?", 1).
    First(ctx)
```

含义：查询文章时，一并读取它的评论。

普通查询不会自动把所有关联数据都加载出来，`Preload` 通常通过额外查询加载关联数据。

参考：[官方文档：预加载](https://gorm.io/zh_CN/docs/preload.html)。

## 事务

例如，某个操作要求同时完成“创建文章”和“写入操作记录”。如果其中一步失败，需要让整个操作回滚，就可以使用事务。

下面用连续创建两篇文章演示：

```go
err := db.Transaction(func(tx *gorm.DB) error {
    first := Article{Title: "第一篇"}

    if err := gorm.G[Article](tx).Create(ctx, &first); err != nil {
        return err
    }

    second := Article{Title: "第二篇"}
    return gorm.G[Article](tx).Create(ctx, &second)
})

if err != nil {
    log.Println("事务失败：", err)
}
```

核心规则：

| 回调结果   | 行为     |
| ---------- | -------- |
| 返回 `nil` | 提交事务 |
| 返回错误   | 回滚事务 |

**事务内部使用传进来的 `tx`，让操作属于同一个事务。** 外层 `Transaction()` 返回的错误也需要处理。

参考：[官方文档：事务](https://gorm.io/zh_CN/docs/transactions.html)。

## Gin 集成与 Context

在 Gin 的处理函数中，可以这样查询：

```go
ctx := c.Request.Context()

article, err := gorm.G[Article](db).
    Where("id = ?", articleID).
    First(ctx)
```

其中：

- `c` 是 Gin 的 `*gin.Context`。
- `articleID` 是已经解析好的文章 ID。
- `c.Request.Context()` 可以把请求取消等信号传给数据库操作。
- 需要时，可以在请求 Context 的基础上设置超时。

两套 API 传递 Context 的方式：

```go
// 泛型 API。
article, err := gorm.G[Article](db).
    Where("id = ?", articleID).
    First(ctx)
```

```go
// 传统 API。
var article Article
err := db.WithContext(ctx).
    Where("id = ?", articleID).
    First(&article).Error
```

Gin 服务的启动顺序：

```text
Viper 读取配置
       ↓
GORM 连接数据库
       ↓
学习阶段准备表结构
       ↓
创建 Gin 路由，让处理函数能够使用 db
       ↓
启动 HTTP 服务
```

参考：[官方文档：Context](https://gorm.io/zh_CN/docs/context.html)。

## 学习路径与进阶主题

### 推荐学习路径

```text
理解 GORM 的职责
    ↓
连接数据库
    ↓
定义模型
    ↓
准备表结构
    ↓
增删改查
    ↓
错误处理
    ↓
关联、事务和 Context
```

### 练习清单

| 顺序 | 练习                                              |
| ---- | ------------------------------------------------- |
| 1    | 成功连接 MySQL，能说明 DSN 每部分的作用           |
| 2    | 定义 `Article`，说明结构体字段如何对应数据库列    |
| 3    | 使用 `AutoMigrate` 准备文章表                     |
| 4    | 插入文章，并读取生成的 ID                         |
| 5    | 根据 ID 查询，分别处理存在和不存在                |
| 6    | 查询文章列表，实现排序和分页                      |
| 7    | 修改标题，再把 `Published` 从 `true` 改成 `false` |
| 8    | 删除文章，观察 `DeletedAt` 和普通查询结果         |
| 9    | 给文章添加评论关联，再学习 `Preload`              |
| 10   | 使用事务，让两次写入一起提交或回滚                |

### 进阶主题

完成基础练习后，可以按实际需求继续阅读：

| 内容               | 用途                                           |
| ------------------ | ---------------------------------------------- |
| Hooks              | 在创建、更新、删除前后执行代码                 |
| Logger             | 查看执行的 SQL 等信息，帮助排查问题            |
| 原生 SQL           | 在需要时自己编写 SQL，再由 GORM 执行和接收结果 |
| 索引与约束         | 定义唯一性、外键等规则，并支持查询优化         |
| Session 与链式操作 | 理解查询状态、会话和方法链的使用方式           |
| 性能               | 根据实际问题研究批量操作、预编译等选项         |

这些内容可以在遇到具体需求时，沿着[官方文档目录](https://gorm.io/zh_CN/docs/index.html)查阅。
