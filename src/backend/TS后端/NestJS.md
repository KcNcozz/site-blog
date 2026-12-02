# NestJS 基础与实践

NestJS 是基于 Node.js 的服务端框架。本文按项目创建、模块组织、请求处理、常见功能和工程工具的顺序整理，适合作为入门学习与开发查阅笔记。

示例以 HTTP 应用和默认 Express adapter 为主；Session、Multer 上传、Express 静态资源等配置依赖具体 adapter。代码块按文件名分别展示，多个 `main.ts` / `app.module.ts` 示例只展示对应功能，整合进同一项目时应合并配置。

学习顺序：先掌握 Module、Controller、Provider 和 DTO，再理解 Pipe、Guard、Interceptor、Filter 在请求链路中的分工，最后补充 Session、文件处理、Swagger、SWC 和数据库接入。

## 项目创建与常用工具

### 安装与启动

```sh
npm install -g @nestjs/cli
nest new project-name --package-manager pnpm
cd project-name
pnpm run start:dev
```

- `nest new` 可以简写为 `nest n`。
- `nest new project-name --skip-git`（`-g`）：跳过初始化 Git 仓库。
- `nest new project-name --skip-install`（`-s`）：跳过安装依赖。
- `nest start`：启动项目；`nest start --watch`：监听代码变化。
- `nest --help`：查看命令帮助。

### 生成业务骨架

```sh
nest g module users
nest g controller users --no-spec
nest g service users
nest g resource users
```

`resource` 会交互式生成 Module、Controller、Service、DTO 等资源骨架。已经使用资源生成器时，不必再次生成同名组件；`--no-spec` 用于省略当前生成命令对应的测试文件。

### 接口调试：Bruno

Bruno 是 HTTP 接口调试工具，可用于发送请求、设置请求头和请求体，并验证 API 返回结果。

### 生成依赖关系图：Madge

Madge 分析源码的 import 依赖；生成图片还需要 Graphviz。它展示的是文件依赖关系，不等同于完整的 Nest 模块或运行时依赖注入关系。

```sh
pnpm add -D madge
pnpm exec madge --ts-config tsconfig.json --extensions ts --image architecture.png ./src/main.ts
```

在 macOS 上可以通过 `brew install graphviz` 安装 Graphviz。参考 [Madge 官方说明](https://github.com/pahen/madge)。

## 模块、Provider 与依赖注入

### IoC、DI 与 AOP

- **IoC（Inversion of Control，控制反转）**：把对象创建、依赖管理和生命周期管理交给框架容器。
- **DI（Dependency Injection，依赖注入）**：容器把所需依赖提供给调用方，常见方式是构造函数注入。
- **AOP（面向切面编程）**：把日志、权限、响应转换等通用逻辑从业务逻辑中抽离出来。Nest 的 Guard、Interceptor、Pipe 和 Filter 分别提供不同的扩展点。

`@Injectable()` 提供让类参与依赖注入所需的元数据；Provider 仍需注册进模块，依赖才能被容器解析。

### Service：承载业务逻辑

Controller 负责接收请求和返回结果，Service 负责业务逻辑。通过构造函数使用容器管理的 Service，避免在 Controller 中自行 `new UsersService()`。

```ts
// users.service.ts
import { Injectable } from "@nestjs/common";

@Injectable()
export class UsersService {
  findAll() {
    return [{ id: 1, name: "Alex" }];
  }
}
```

```ts
// users.controller.ts
import { Controller, Get } from "@nestjs/common";
import { UsersService } from "./users.service";

@Controller("users")
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Get()
  findAll() {
    return this.usersService.findAll();
  }
}
```

### Provider 的注册方式

- 类 Provider：通常用 `@Injectable()` 声明，并按类 token 注入
- Value Provider：`{ provide: TOKEN, useValue: value }`
- Factory Provider：`{ provide: TOKEN, useFactory, inject }`
- Alias Provider：`{ provide: ALIAS, useExisting: ExistingProvider }`

Provider 必须注册在模块的 `providers` 中；要让其他模块使用，还需从当前模块 `exports` 导出，并在消费模块中导入该模块。

### Module：划分业务边界

1. 共享模块

```ts
import { Module } from "@nestjs/common";
import { UsersController } from "./users.controller";
import { UsersService } from "./users.service";

@Module({
  controllers: [UsersController],
  providers: [UsersService],
  exports: [UsersService], // 添加导出
})
export class UsersModule {}
```

2. 全局模块：在模块类上使用 `@Global()`，并仍需在根模块中至少导入一次。全局模块会降低依赖关系的显式性，不应为了省略 imports 而滥用。
3. 动态模块：通过静态 `register()` / `registerAsync()` 等方法返回 `DynamicModule`，按调用方配置 providers、imports 和 exports。

## RESTful 接口与版本控制

### 版本控制

开启版本控制:

```ts
// main.ts
import { NestFactory } from "@nestjs/core";
import { AppModule } from "./app.module";
import { VersioningType } from "@nestjs/common";

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  app.enableVersioning({
    type: VersioningType.URI, // 启用版本控制
  });
  await app.listen(process.env.PORT ?? 3000);
}
bootstrap();
```

然后在`@Controller()`装饰器中添加版本号

```ts
import { Controller, Get } from "@nestjs/common";
import { AppService } from "./app.service";

@Controller({
  version: "1", // 添加版本控制
})
export class AppController {
  constructor(private readonly appService: AppService) {}

  @Get()
  getHello(): string {
    return this.appService.getHello();
  }
}
```

### HTTP 状态码

```text
200 OK                    请求成功
201 Created               资源创建成功
204 No Content            请求成功且没有响应体
304 Not Modified          条件请求命中缓存（不是普通成功响应）
400 Bad Request           请求语法或参数不合法
401 Unauthorized          未提供或提供了无效的身份凭据
403 Forbidden             身份已确认，但没有执行该操作的权限
404 Not Found             目标资源或路由不存在
500 Internal Server Error 服务器内部错误
502 Bad Gateway           网关或代理从上游收到无效响应
```

响应体里的 `code` 是自定义业务字段，不会自动改变 HTTP 状态码。Nest 默认对普通成功请求返回 200，对 `@Post()` 返回 201；需要调整时可以使用 `@HttpCode()`。

上面的根 Controller 配合 URI 版本控制，会生成 `/v1` 路由；若 Controller 配置 `path: "users"`，则对应 `/v1/users`。

## Controller 与请求参数

Controller 用路由装饰器声明接口，再用 `@Query()` 获取查询参数、`@Body()` 获取请求体、`@Param()` 获取路径参数、`@Headers()` 获取请求头。

仅写 TypeScript 类型不会自动校验输入，也不会把查询或路径参数变成 number；需要使用后面的 Pipe。

### Get

获取参数：

```ts
import { Controller, Get, Query } from "@nestjs/common";

@Controller("users")
export class UsersController {
  @Get()
  findAll(@Query("name") name?: string) {
    return {
      code: 200,
      message: name,
    };
  }
}
```

也可以使用`@Query()`装饰器:

```ts
import { Controller, Get, Query } from "@nestjs/common";

@Controller("users")
export class UsersController {
  @Get()
  findAll(@Query() query: { name?: string }) {
    return {
      code: 200,
      message: query.name,
    };
  }
}
```

### Post

```ts
import { Body, Controller, Post } from "@nestjs/common";

@Controller("users")
export class UsersController {
  @Post()
  create(@Body() body: { name: string }) {
    return {
      message: body,
    };
  }
}
```

也可以给 `@Body()` 传入字段名，直接取得请求体中的某个字段：

```ts
import { Body, Controller, Post } from "@nestjs/common";

@Controller("users")
export class UsersController {
  @Post()
  create(@Body("age") age: number) {
    return {
      message: age,
    };
  }
}
```

### 动态参数

```ts
import {
  Controller,
  Get,
  Headers,
  Param,
  ParseIntPipe,
} from "@nestjs/common";

@Controller("users")
export class UsersController {
  @Get(":id")
  findOne(
    @Param("id", ParseIntPipe) id: number,
    @Headers("user-agent") userAgent?: string,
  ) {
    return {
      code: 200,
      message: { id, userAgent },
    };
  }
}
```

### 标准返回值与 `@Res({ passthrough: true })`

默认情况下，直接返回对象或数组，Nest 会负责序列化为 JSON；字符串等简单值由框架发送响应，通常不需要操作底层 Response。

使用普通 `@Res()` 或 `@Next()` 后，路由会进入底层库的响应处理方式。若只想设置响应头或 Cookie，同时让 Nest 继续处理返回值，可使用 `@Res({ passthrough: true })`：

```ts
import { Controller, Get, Res } from "@nestjs/common";
import type { Response } from "express";

@Controller("users")
export class UsersController {
  @Get("profile")
  profile(@Res({ passthrough: true }) response: Response) {
    response.setHeader("X-App", "nestjs-notes");
    return { name: "Alex" };
  }
}
```

此时仍应通过 `return` 返回数据，避免同时调用 `response.json()` / `response.end()` 重复发送响应。`passthrough` 是 `@Res()` 的选项，不是 `@Next()` 的选项。

参考 [Controller 响应处理](https://docs.nestjs.com/controllers)。

## DTO 与 Pipe：输入转换和校验

### DTO 的职责

DTO（Data Transfer Object，数据传输对象）描述接口输入的数据结构。Nest 中通常使用 class 定义 DTO，因为 interface 和类型别名在编译后会被擦除，无法直接提供运行时校验所需的类型信息。

class 本身也不等于校验规则：还需要验证装饰器与 `ValidationPipe` 配合。下面统一使用 `CreateUserDto` 演示。

### 单个参数的转换

Pipe 有两个核心职责：

1. 转换：把进入路由处理器的数据转换成需要的值。
2. 校验：不符合要求时抛出异常，阻止 Controller 方法执行。

路径参数和查询参数最初都是字符串。`ParseIntPipe` 会校验并返回 number：

```ts
import {
  Controller,
  Get,
  Param,
  ParseIntPipe,
  ParseUUIDPipe,
} from "@nestjs/common";

@Controller("users")
export class UsersController {
  @Get(":id")
  findOne(@Param("id", ParseIntPipe) id: number) {
    return { id };
  }

  @Get("by-public-id/:id")
  findByPublicId(@Param("id", ParseUUIDPipe) id: string) {
    return { id };
  }
}
```

`ParseUUIDPipe` 是 Nest 内置管道，不需要为了使用它额外安装 `uuid`。只有在业务代码需要生成或操作 UUID 时，才按所选 UUID 库的要求安装依赖；现代 `uuid` 包已经自带 TypeScript 类型。

### DTO 的验证规则与全局配置

可以用 `nest g resource users` 生成资源骨架，再给 DTO 添加验证规则：

```sh
pnpm add class-validator class-transformer
```

```ts
// create-user.dto.ts
import { Type } from "class-transformer";
import {
  IsInt,
  IsNotEmpty,
  IsString,
  Length,
  Max,
  Min,
} from "class-validator";

export class CreateUserDto {
  @IsNotEmpty()
  @IsString()
  @Length(5, 30)
  name!: string;

  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(150)
  age!: number;
}
```

最常见的做法是在应用边界注册全局 `ValidationPipe`：

```ts
// main.ts
import { ValidationPipe } from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import { AppModule } from "./app.module";

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  app.useGlobalPipes(
    new ValidationPipe({
      transform: true,
      whitelist: true,
      forbidNonWhitelisted: true,
    }),
  );
  await app.listen(process.env.PORT ?? 3000);
}

void bootstrap();
```

`whitelist` 只保留 DTO 中带有验证装饰器的字段；`forbidNonWhitelisted` 会改为拒绝额外字段。`transform` 会创建 DTO 实例，但复杂字段仍应使用 `@Type()` 或显式转换，不能假定所有输入都会按 TypeScript 类型自动转换。



在 Controller 中使用 DTO 时，应让它作为运行时可用的类导入，不要写成 `import type { CreateUserDto } ...`：

```ts
import { Body, Controller, Post } from "@nestjs/common";
import { CreateUserDto } from "./dto/create-user.dto";

@Controller("users")
export class UsersController {
  @Post()
  create(@Body() body: CreateUserDto) {
    return body;
  }
}
```

`ParseIntPipe` 已经负责单个参数的转换和校验，转换后的变量类型应写 `number`；它不接受 `{ transform: true }` 选项。`transform: true` 是 `ValidationPipe` 的配置。

### 使用 PartialType 生成更新 DTO

对于“创建时必填、更新时可选”的字段，可以复用创建 DTO：

```sh
pnpm add @nestjs/mapped-types
```

```ts
// update-user.dto.ts
import { PartialType } from "@nestjs/mapped-types";
import { CreateUserDto } from "./create-user.dto";

export class UpdateUserDto extends PartialType(CreateUserDto) {}
```

`UpdateUserDto` 会继承字段和验证规则，并把字段变成可选，避免创建与更新 DTO 重复维护。项目接入 Swagger 后，应改从 `@nestjs/swagger` 导入 `PartialType`，以保留对应的 API 文档元数据。

参考 [Validation 与 mapped types](https://docs.nestjs.com/techniques/validation)。

### 手写校验 Pipe


理解机制时可以实现一个简化版 class-validator Pipe；生产项目通常直接使用内置 `ValidationPipe`：

```ts
import {
  type ArgumentMetadata,
  BadRequestException,
  Injectable,
  type PipeTransform,
  type Type,
} from "@nestjs/common";
import { plainToInstance } from "class-transformer";
import { validate } from "class-validator";

@Injectable()
export class DtoValidationPipe implements PipeTransform {
  async transform(value: unknown, metadata: ArgumentMetadata) {
    const metatype = metadata.metatype;
    if (!metatype || this.isPrimitive(metatype)) return value;

    const dto = plainToInstance(metatype, value);
    const errors = await validate(dto as object);
    if (errors.length > 0) {
      throw new BadRequestException(errors);
    }
    return dto;
  }

  private isPrimitive(metatype: Type<unknown>): boolean {
    const primitives: Type<unknown>[] = [
      String,
      Boolean,
      Number,
      Array,
      Object,
    ];
    return primitives.includes(metatype);
  }
}
```

这个简化实现没有覆盖内置 `ValidationPipe` 的 whitelist、异常工厂、转换选项等完整能力。

## 请求处理流程与扩展点

对于正常完成的 HTTP 请求，可以先按下面的主线理解：

```text
请求 → Middleware → Guard → Interceptor（前）
     → Pipe → Controller → Service
     → Interceptor（后）→ 响应
```

Service 由业务代码按需调用，并不是每个请求都必须经过的框架阶段。流程中抛出的未处理异常会交给相应异常处理层，可能跳过后续正常处理。

| 扩展点 | 主要职责 | 典型用途 |
| --- | --- | --- |
| Middleware | 在进入路由逻辑前处理请求 | 请求日志、Session |
| Guard | 判断请求能否访问处理器 | 认证、角色权限 |
| Pipe | 转换和校验路由参数 | 数字转换、DTO 校验 |
| Interceptor | 包装处理器执行和返回数据流 | 统一响应、耗时统计 |
| Exception Filter | 处理匹配的未捕获异常 | 规范错误响应 |

同类扩展点还存在全局、Controller、方法等作用域。详见 [Nest 请求生命周期](https://docs.nestjs.com/faq/request-lifecycle)。

## 中间件与 CORS

中间件在路由处理器之前执行，适合日志、请求上下文、通用头处理等任务。认证和授权通常应交给 Guard，因为 Guard 能读取 `ExecutionContext` 和路由元数据。

生成并实现一个类中间件：

```sh
nest g middleware logger
```

```ts
// logger.middleware.ts
import { Injectable, type NestMiddleware } from "@nestjs/common";
import type { NextFunction, Request, Response } from "express";

@Injectable()
export class LoggerMiddleware implements NestMiddleware {
  use(req: Request, _res: Response, next: NextFunction) {
    console.log(req.method, req.originalUrl);
    next();
  }
}
```

在模块中按路由注册。NestJS 11 使用命名通配符；`{*splat}` 还能匹配没有额外路径段的根路径。

```ts
// app.module.ts
import {
  MiddlewareConsumer,
  Module,
  RequestMethod,
  type NestModule,
} from "@nestjs/common";
import { LoggerMiddleware } from "./logger.middleware";

@Module({})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {
    consumer
      .apply(LoggerMiddleware)
      .exclude({ path: "health", method: RequestMethod.GET })
      .forRoutes({ path: "{*splat}", method: RequestMethod.ALL });
  }
}
```

不依赖 Nest DI 的简单函数也可以通过 `app.use()` 注册为全局中间件：

```ts
// main.ts
import { NestFactory } from "@nestjs/core";
import type { NextFunction, Request, Response } from "express";
import { AppModule } from "./app.module";

function requestLogger(req: Request, _res: Response, next: NextFunction) {
  console.log(req.method, req.originalUrl);
  next();
}

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  app.use(requestLogger);
  await app.listen(process.env.PORT ?? 3000);
}

void bootstrap();
```

不要用字符串白名单中间件代替权限校验：`originalUrl` 包含查询字符串，简单的 `startsWith` 还可能误匹配；直接 `res.send("无权访问")` 默认也可能返回 200。需要身份与权限判断时，应使用认证 Guard、授权 Guard，并返回正确的 401 或 403。

### CORS

Nest 已封装 Express/Fastify 对应的 CORS 能力，不必为了基础配置直接调用第三方中间件：

```ts
const app = await NestFactory.create(AppModule);
app.enableCors({
  origin: ["https://app.example.com"],
  credentials: true,
});
```

允许携带凭据时必须返回明确的允许来源，不能把 `Access-Control-Allow-Origin` 配成 `*`。还应只开放业务需要的方法和请求头。

## Guard：认证与授权

Guard 在 Controller 之前决定当前请求能否进入处理器。认证 Guard 负责确认“是谁”，授权 Guard 再判断“能做什么”；客户端传入的 query、body 或 header 角色值不能直接作为可信权限依据。

先声明角色元数据：

```ts
// roles.decorator.ts
import { SetMetadata } from "@nestjs/common";

export const ROLES_KEY = "roles";
export const Roles = (...roles: string[]) => SetMetadata(ROLES_KEY, roles);
```

授权 Guard 同时读取方法级和 Controller 级元数据，并使用认证阶段写入的 `request.user`：

```ts
// roles.guard.ts
import {
  type CanActivate,
  type ExecutionContext,
  Injectable,
  UnauthorizedException,
} from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import type { Request } from "express";
import { ROLES_KEY } from "./roles.decorator";

type AuthenticatedRequest = Request & {
  user?: { id: string; roles: string[] };
};

@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const requiredRoles =
      this.reflector.getAllAndOverride<string[]>(ROLES_KEY, [
        context.getHandler(),
        context.getClass(),
      ]) ?? [];

    if (requiredRoles.length === 0) return true;

    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    if (!request.user) throw new UnauthorizedException();

    return requiredRoles.every((role) => request.user!.roles.includes(role));
  }
}
```

在路由上声明权限：

```ts
import { Controller, Get, UseGuards } from "@nestjs/common";
import { Roles } from "./roles.decorator";
import { RolesGuard } from "./roles.guard";

@Controller("reports")
@UseGuards(RolesGuard)
export class ReportsController {
  @Get()
  @Roles("admin")
  findAll() {
    return [];
  }
}
```

上例假定更早的认证 Guard 已验证凭据并写入 `request.user`。如果直接单独使用 `RolesGuard`，请求不会凭空获得可信用户信息。

### 全局守卫

需要依赖注入的全局 Guard 应通过 `APP_GUARD` 注册，而不是在 `main.ts` 中手写 `new RolesGuard()`：

```ts
// app.module.ts
import { Module } from "@nestjs/common";
import { APP_GUARD } from "@nestjs/core";
import { RolesGuard } from "./roles.guard";

@Module({
  providers: [
    {
      provide: APP_GUARD,
      useClass: RolesGuard,
    },
  ],
})
export class AppModule {}
```

若同时注册认证和授权 Guard，应确认 provider 顺序和职责边界，让授权判断基于已经验证的用户信息。返回 `false` 时 Nest 会拒绝请求；缺少身份时主动抛出 `UnauthorizedException` 能更清楚地区分 401 与 403。

## 自定义参数装饰器

`createParamDecorator` 用于从当前执行上下文提取参数：

```ts
// request-url.decorator.ts
import {
  createParamDecorator,
  type ExecutionContext,
} from "@nestjs/common";
import type { Request } from "express";

export const RequestUrl = createParamDecorator(
  (_data: unknown, context: ExecutionContext): string => {
    const request = context.switchToHttp().getRequest<Request>();
    return request.originalUrl;
  },
);
```

使用方式：

```ts
import { Controller, Get } from "@nestjs/common";
import { RequestUrl } from "./request-url.decorator";

@Controller("debug")
export class DebugController {
  @Get()
  showUrl(@RequestUrl() url: string) {
    return { url };
  }
}
```

`applyDecorators()` 用于在“定义装饰器时”组合多个装饰器，不应从参数装饰器的运行时回调中返回。参数装饰器回调应返回要传给 Controller 参数的实际值。

## RxJS 与异步数据流

RxJS 用 Observable 表达随时间到达的值，并通过操作符组合异步数据流。它不只是“异步队列”，也不完全等同于把异步数据当数组处理。

1. Observable（可观察对象）
   - 描述值如何产生，可以发出零个、一个或多个值，也可能完成或报错。
   - 冷 Observable 通常在每次订阅时开始独立执行；热 Observable（例如某些 Subject 或共享事件源）即使没有当前订阅者也可能继续产生值。
2. Subscription（订阅）
   - `subscribe()` 返回 Subscription，可用 `unsubscribe()` 取消仍在进行的订阅。
   - 已完成或已报错的有限流会自动结束；长期事件流若由调用方手动订阅，则应根据生命周期取消或使用相应操作符管理。
3. Operators（操作符）
   - `map`、`filter`：变换或筛选值。
   - `concatMap`、`mergeMap`、`switchMap`：以不同并发和取消语义处理高阶流。
   - `debounceTime`：在一段静默时间后发出值。
   - `reduce`：在源 Observable 完成时聚合结果。

### 典型应用场景

- 搜索输入：`debounceTime` 配合 `switchMap` 可丢弃旧请求结果，减少竞态。
- 多请求编排：`concatMap` 适合按顺序处理，`mergeMap` 适合受控并发，`forkJoin` 等待所有有限输入完成后汇总最后值。
- 实时数据：处理 WebSocket、SSE 或消息事件流。
- NestJS：Controller 可以返回 Observable；`HttpService` 也返回 Observable，可在 `pipe()` 中转换响应。

Promise 更适合单次结果；Observable 更适合需要多个值、取消、组合或复杂时序的流程。具体选择取决于数据源和所有权，不存在所有异步逻辑都应改成 RxJS 的规则。

## 响应拦截器

拦截器可以在 Controller 前后执行逻辑。下面把普通业务返回值包装为统一响应结构：

```ts
// transform.interceptor.ts
import {
  type CallHandler,
  type ExecutionContext,
  Injectable,
  type NestInterceptor,
} from "@nestjs/common";
import { map, type Observable } from "rxjs";

export interface ApiResponse<T> {
  data: T;
  message: string;
  success: true;
}

@Injectable()
export class TransformInterceptor<T>
  implements NestInterceptor<T, ApiResponse<T>>
{
  intercept(
    _context: ExecutionContext,
    next: CallHandler<T>,
  ): Observable<ApiResponse<T>> {
    return next.handle().pipe(
      map((data) => ({
        data,
        message: "success",
        success: true,
      })),
    );
  }
}
```

若拦截器需要依赖注入，推荐通过 `APP_INTERCEPTOR` 注册：

```ts
// app.module.ts
import { Module } from "@nestjs/common";
import { APP_INTERCEPTOR } from "@nestjs/core";
import { TransformInterceptor } from "./transform.interceptor";

@Module({
  providers: [
    {
      provide: APP_INTERCEPTOR,
      useClass: TransformInterceptor,
    },
  ],
})
export class AppModule {}
```

统一包装前要排除不应转换的响应，例如 `StreamableFile`、SSE、手动使用 `@Res()` 的路由以及已经符合协议的第三方回调。否则全局 `map` 可能破坏流或文件响应。

## 异常过滤器

Exception Filter 只处理作用域内未被捕获且与 `@Catch()` 类型匹配的异常。下面的过滤器保留 Nest 的 HTTP 状态码，并规范化常见错误信息：

```ts
// http-exception.filter.ts
import {
  type ArgumentsHost,
  Catch,
  type ExceptionFilter,
  HttpException,
} from "@nestjs/common";
import type { Request, Response } from "express";

@Catch(HttpException)
export class HttpExceptionFilter implements ExceptionFilter {
  catch(exception: HttpException, host: ArgumentsHost) {
    const http = host.switchToHttp();
    const response = http.getResponse<Response>();
    const request = http.getRequest<Request>();
    const statusCode = exception.getStatus();
    const payload = exception.getResponse();

    response.status(statusCode).json({
      success: false,
      statusCode,
      timestamp: new Date().toISOString(),
      path: request.originalUrl,
      error: payload,
    });
  }
}
```

通过 `APP_FILTER` 注册可以保留依赖注入能力：

```ts
// app.module.ts
import { Module } from "@nestjs/common";
import { APP_FILTER } from "@nestjs/core";
import { HttpExceptionFilter } from "./http-exception.filter";

@Module({
  providers: [
    {
      provide: APP_FILTER,
      useClass: HttpExceptionFilter,
    },
  ],
})
export class AppModule {}
```

`@Catch(HttpException)` 不会捕获任意未知错误。Nest 的默认异常层会把未识别异常转换为 500，并避免直接把内部堆栈暴露给客户端；若编写 catch-all filter，也应记录内部详情但只返回稳定、无敏感信息的错误体。

## Session 与验证码

安装：

```sh
pnpm add express-session # session
pnpm add @types/express-session -D # session类型
```

配置session：

```ts
// main.ts
import { NestFactory } from "@nestjs/core";
import { AppModule } from "./app.module";
import session from "express-session"; // session

async function bootstrap() {
  const sessionSecret = process.env.SESSION_SECRET;
  if (!sessionSecret || sessionSecret.length < 32) {
    throw new Error("SESSION_SECRET 必须至少包含 32 个字符");
  }

  const app = await NestFactory.create(AppModule);
  app.use(
    // session
    session({
      secret: sessionSecret,
      resave: false,
      saveUninitialized: false,
      rolling: true, // 每次请求都重置过期时间
      name: "xxx.sid", // sessionId
      cookie: {
        maxAge: 1000 * 60 * 60 * 24 * 7, // 过期时间 7天
        httpOnly: true,
        sameSite: "lax",
        secure: process.env.NODE_ENV === "production",
      },
    }),
  );
  await app.listen(process.env.PORT ?? 3000);
}
bootstrap();
```

`express-session` 的默认 MemoryStore 只适合开发调试，会泄漏内存且不能跨进程共享。生产环境应配置 Redis 等外部 Store，使用足够强且来自环境变量的 secret，并在 HTTPS 和反向代理场景正确设置 `trust proxy` 与安全 Cookie 属性。

### 验证码模块

```sh
pnpm add svg-captcha
```

`svg-captcha` 这里只记录安装入口，还未实现验证码接口。完整流程需要在服务端保存答案、校验有效期并在校验后使其失效，配合尝试次数限制；不要把答案随 SVG 一起返回给客户端。

## 文件上传与静态目录

Nest 的 `FileInterceptor` 基于 Multer，仅适用于 Express adapter，并处理 `multipart/form-data`。Fastify 项目需要使用与 Fastify 兼容的上传方案。

```sh
pnpm add multer file-type
pnpm add -D @types/multer
```

下面先用有大小限制的 `memoryStorage` 接收文件，通过 Pipe 校验后再写入磁盘。这样 `FileTypeValidator` 可以读取 buffer 检查内容；直接把该校验方式配到 `diskStorage` 上，可能因缺少 buffer 而失败。

```ts
// upload.config.ts
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { MulterModule } from "@nestjs/platform-express";
import { memoryStorage } from "multer";

export const uploadDir = join(process.cwd(), "uploads");
mkdirSync(uploadDir, { recursive: true });

export const UploadStorageModule = MulterModule.register({
  storage: memoryStorage(),
  limits: {
    fileSize: 5 * 1024 * 1024,
    files: 1,
  },
});
```

在业务模块的 `imports` 中导入 `UploadStorageModule`，并注册下面的 Controller。Multer 的 `limits` 在接收文件时生效，Pipe 在接收完成后继续校验：

```ts
// uploads.controller.ts
import {
  BadRequestException,
  Controller,
  ParseFilePipeBuilder,
  Post,
  UploadedFile,
  UseInterceptors,
} from "@nestjs/common";
import { FileInterceptor } from "@nestjs/platform-express";
import { randomUUID } from "node:crypto";
import { writeFile } from "node:fs/promises";
import { join } from "node:path";
import { fileTypeFromBuffer } from "file-type";
import { uploadDir } from "./upload.config";

@Controller("uploads")
export class UploadsController {
  @Post("image")
  @UseInterceptors(FileInterceptor("file"))
  async upload(
    @UploadedFile(
      new ParseFilePipeBuilder()
        .addFileTypeValidator({ fileType: /^image\/(png|jpeg)$/ })
        .addMaxSizeValidator({ maxSize: 5 * 1024 * 1024 })
        .build(),
    )
    file: Express.Multer.File,
  ) {
    const detected = await fileTypeFromBuffer(file.buffer);
    if (!detected || !["image/png", "image/jpeg"].includes(detected.mime)) {
      throw new BadRequestException("仅支持 PNG 或 JPEG 图片");
    }

    const filename = randomUUID() + "." + detected.ext;
    await writeFile(join(uploadDir, filename), file.buffer, { flag: "wx" });

    return {
      filename,
      size: file.size,
      mimetype: detected.mime,
    };
  }
}
```

这里再次检测内容，是为了取得可信的扩展名，避免从客户端的 `originalname` 或 `mimetype` 直接决定文件类型。`file-type` 的导入方式还需与项目的 Node.js 和 ESM/CommonJS 配置匹配。

内存存储适合有明确大小限制的小文件；大文件应采用临时磁盘、流式处理或对象存储，并设计校验、转存及失败清理流程。生产系统还应考虑恶意文件扫描、配额和鉴权。

若这些文件确实允许任何人公开访问，可通过 Express adapter 暴露静态目录：

```ts
// main.ts
import { NestFactory } from "@nestjs/core";
import { NestExpressApplication } from "@nestjs/platform-express";
import { AppModule } from "./app.module";
import { uploadDir } from "./upload.config";

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);
  app.useStaticAssets(uploadDir, { prefix: "/images/" });
  await app.listen(process.env.PORT ?? 3000);
}

void bootstrap();
```

静态资源中间件会绕过普通 Controller 的对象级授权。私有文件不应放在公开静态目录，应通过受保护的下载接口读取。

参考 [Nest 文件上传与校验](https://docs.nestjs.com/techniques/file-upload)。

## 下载文件与文件流

Nest 的 `StreamableFile` 可以把 Node.js 可读流交给框架处理，同时保留拦截器等框架能力：

```ts
// downloads.controller.ts
import {
  Controller,
  Get,
  Res,
  StreamableFile,
} from "@nestjs/common";
import { createReadStream } from "node:fs";
import { join } from "node:path";
import type { Response } from "express";
import { uploadDir } from "./upload.config";

@Controller("downloads")
export class DownloadsController {
  @Get("example")
  download(
    @Res({ passthrough: true }) response: Response,
  ): StreamableFile {
    const filePath = join(uploadDir, "example.png");

    response.setHeader("Content-Type", "image/png");
    response.setHeader(
      "Content-Disposition",
      'attachment; filename="example.png"',
    );

    return new StreamableFile(createReadStream(filePath));
  }
}
```

如果文件名来自请求参数，必须先把业务 ID 映射到服务端保存的真实路径，并验证解析后的路径仍位于允许目录中，不能直接把用户输入拼进文件系统路径。还应正确处理文件不存在、流错误、缓存策略和大文件的范围请求需求。

## Swagger / OpenAPI 文档

### 安装与启动配置

```sh
pnpm add @nestjs/swagger
```

统一用 `/api-docs` 作为界面路由，`/swagger/json` 作为可供其他工具导入的 OpenAPI JSON 路由：

```ts
// main.ts
import { NestFactory } from "@nestjs/core";
import { DocumentBuilder, SwaggerModule } from "@nestjs/swagger";
import { AppModule } from "./app.module";

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  const config = new DocumentBuilder()
    .setTitle("Users API")
    .setDescription("NestJS 学习示例")
    .setVersion("1.0")
    .addTag("users")
    .addBearerAuth()
    .build();

  const documentFactory = () => SwaggerModule.createDocument(app, config);
  SwaggerModule.setup("api-docs", app, documentFactory, {
    jsonDocumentUrl: "swagger/json",
  });

  await app.listen(process.env.PORT ?? 3000);
}

void bootstrap();
```

启动后访问 `http://localhost:3000/api-docs`；JSON 路由只提供 HTTP 文档响应，不会自动在磁盘生成 JSON 文件。

### 常用装饰器

| 装饰器 | 用途 |
| --- | --- |
| `@ApiTags()` | 给接口分组 |
| `@ApiOperation()` | 描述接口用途 |
| `@ApiQuery()` | 描述查询参数 |
| `@ApiParam()` | 描述路径参数 |
| `@ApiProperty()` / `@ApiPropertyOptional()` | 描述 DTO 字段 |
| `@ApiBearerAuth()` | 声明接口使用 Bearer 认证 |

```ts
// users.controller.ts
import { Body, Controller, Delete, Get, Param, ParseIntPipe, Patch, Post, Query } from "@nestjs/common";
import {
  ApiBearerAuth,
  ApiOperation,
  ApiParam,
  ApiQuery,
  ApiTags,
} from "@nestjs/swagger";
import { CreateUserDto } from "./dto/create-user.dto";
import { UpdateUserDto } from "./dto/update-user.dto";

@ApiTags("users")
@Controller("users")
export class UsersController {
  @Get()
  @ApiOperation({ summary: "查询用户列表" })
  @ApiQuery({ name: "name", required: false, type: String })
  findAll(@Query("name") name?: string) {
    return { name };
  }

  @Get(":id")
  @ApiBearerAuth()
  @ApiParam({ name: "id", type: Number, description: "用户 ID" })
  findOne(@Param("id", ParseIntPipe) id: number) {
    return { id };
  }

  @Post()
  @ApiOperation({ summary: "创建用户" })
  create(@Body() body: CreateUserDto) {
    return body;
  }

  @Patch(":id")
  @ApiOperation({ summary: "更新用户" })
  update(
    @Param("id", ParseIntPipe) id: number,
    @Body() body: UpdateUserDto,
  ) {
    return { id, ...body };
  }

  @Delete(":id")
  @ApiOperation({ summary: "删除用户" })
  remove(@Param("id", ParseIntPipe) id: number) {
    return { id };
  }
}
```

`.addBearerAuth()` 与 `@ApiBearerAuth()` 只描述认证方案，不会替接口验证 Token；实际认证需要 Guard。`@ApiQuery()` 等文档装饰器也不能代替参数校验。

### 使用 CLI 插件补充文档元数据

在 `nest-cli.json` 中配置插件，可减少 DTO 字段文档的手动声明：

```json
{
  "$schema": "https://json.schemastore.org/nest-cli",
  "collection": "@nestjs/schematics",
  "sourceRoot": "src",
  "compilerOptions": {
    "deleteOutDir": true,
    "plugins": ["@nestjs/swagger"]
  }
}
```

默认识别 `.dto.ts` 和 `.entity.ts` 后缀；其他命名需要按插件配置调整。插件不会替代运行时 `class-validator` 校验。修改插件配置后应清理旧构建产物并重新构建。

若更新 DTO 使用 `PartialType`，应从 Swagger 包导入：

```ts
import { PartialType } from "@nestjs/swagger";
import { CreateUserDto } from "./create-user.dto";

export class UpdateUserDto extends PartialType(CreateUserDto) {}
```

参考 [Swagger CLI 插件](https://docs.nestjs.com/openapi/cli-plugin)。

## SWC 构建与 Swagger 元数据

SWC 可以加快 TypeScript 转译，但它自身不负责类型检查。以下配置针对标准单项目 Nest CLI 工程；monorepo 或自定义构建器需要采用对应方案。

### 安装和启用

```sh
pnpm add -D @swc/cli @swc/core
```

把 Swagger 插件和 SWC 配置合并到同一份 `nest-cli.json`：

```json
{
  "$schema": "https://json.schemastore.org/nest-cli",
  "collection": "@nestjs/schematics",
  "sourceRoot": "src",
  "compilerOptions": {
    "deleteOutDir": true,
    "builder": "swc",
    "typeCheck": true,
    "plugins": ["@nestjs/swagger"]
  }
}
```

也可以临时使用 `nest start --builder swc --type-check`。`typeCheck: true` 会让 Nest CLI 配合 TypeScript 执行类型检查，并运行已配置的 CLI 插件，生成可供运行时加载的文档元数据。

### 在创建 Swagger 文档前加载元数据

使用生成的元数据时，在 `SwaggerModule.createDocument()` 之前加载：

```ts
// main.ts 顶部
// 路径应对应构建流程实际生成的 metadata 文件。
import metadata from "./metadata";

// bootstrap() 中，创建 Swagger 文档之前
await SwaggerModule.loadPluginMetadata(metadata);
const document = SwaggerModule.createDocument(app, config);
SwaggerModule.setup("api-docs", app, document, {
  jsonDocumentUrl: "swagger/json",
});
```

上面的代码替换 Swagger 初始化示例中对应的创建文档逻辑，不要重复注册同一路由。ESM 工程可能需要按 TypeScript 模块配置写成 `"./metadata.js"`。

只有构建流程确实生成了对应文件后才能导入；不能把“启用 SWC”理解为固定会在所有项目的 `src` 目录生成 `metadata.ts`。monorepo 或自定义构建器可能需要额外运行元数据生成脚本，输出目录取决于配置。

SWC 与 Swagger 可以配合使用，关键是区分代码转译、类型检查和插件元数据加载。

参考 [Nest SWC 配置](https://docs.nestjs.com/recipes/swc) 与 [Swagger 的 SWC 集成](https://docs.nestjs.com/openapi/cli-plugin#swc-builder)。

## ORM 选型与 Prisma 接入思路

### 四种方案的关注点

ORM 应围绕数据库、查询方式、事务、迁移、团队经验和维护成本选择。以下保留原笔记关注的四种方案，作为比较入口：

| 方案 | 主要建模或查询方式 | 选型时重点验证 |
| --- | --- | --- |
| MikroORM | Entity、Data Mapper、Unit of Work | 请求上下文、实体关系与事务管理 |
| Drizzle | TypeScript 表定义、接近 SQL 的查询构造 | SQL 可控性、类型推导与迁移流程 |
| TypeORM | 装饰器 Entity、Repository | 与 Nest 的集成、实体设计及迁移管理 |
| Prisma | Schema 文件与生成的类型安全 Client | Client 生成、关系查询及连接生命周期 |

学习记录：MikroORM 是待实践的候选项，Prisma 的实际接入也有待补充。目前不把个人偏好、未经核实的流行度或版本发布日期作为统一选型结论。

参考 [Nest 数据库接入概览](https://docs.nestjs.com/techniques/database)；具体 API 和兼容范围以所选 ORM 的版本文档为准。

### Prisma 在 Nest 中的组织方式

Prisma 可以通过自定义 Provider 接入 Nest，并不要求每个 Controller 自行创建 Client。一般按下面的职责组织：

1. 使用 Prisma Schema 定义数据模型，并按所选版本完成 Client 生成与数据库配置。
2. 在 `PrismaService` 中集中管理 Client 和连接生命周期。
3. 通过 `PrismaModule` 注册并导出 `PrismaService`。
4. 在消费方业务 Module 的 `imports` 中导入 `PrismaModule`，业务 Service 再通过构造函数注入 `PrismaService`；Controller 仍只调用业务 Service。

Prisma 各主要版本的驱动适配器、Client 生成位置和连接配置可能不同，接入时应按当前依赖版本完成示例。原笔记没有完整的 Prisma CRUD 实现，这里保留为后续补充方向。

参考 [Nest Prisma 集成](https://docs.nestjs.com/recipes/prisma)。
