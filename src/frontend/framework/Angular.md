# Angular 22

本项目是一个小型学习沙盒，用来练习现代 Angular 的核心概念，而不是完整的业务系统。

当前技术栈：

- Angular 22.1.x、TypeScript 6.x、Tailwind CSS 4.x
- standalone 组件与 Signals 状态
- pnpm 包管理器

Angular 22 默认使用 OnPush 变更检测，Angular 21 起默认使用 zoneless。本项目不需要额外配置它们。

本文只描述当前代码和后续学习方向，不保留已经被替换的历史代码快照。

## 1. 项目结构

最小结构如下：

```
angular-demo-alex/
├── src/
│   ├── app/
│   │   ├── app.config.ts
│   │   ├── app.html
│   │   ├── app.spec.ts
│   │   └── app.ts
│   ├── index.html
│   ├── main.ts
│   └── styles.css
├── public/
├── angular.json
├── package.json
└── tsconfig*.json
```

各文件职责：

- **src/index.html / main.ts**：提供 app-root 挂载点并调用 bootstrapApplication。
- **src/app/app.config.ts**：保存应用级 providers。
- **src/app/app.ts / app.html**：根组件状态、交互逻辑和模板。
- **src/styles.css**：全局样式，并通过 PostCSS 引入 Tailwind CSS。
- `angular.json / tsconfig*.json`：构建、测试与严格类型检查配置。

### 启动链路

index.html 中的 app-root → main.ts 的 bootstrapApplication(App, appConfig) → app.config.ts 的 providers → App 组件与模板。

## 2. 定义组件

Here is a simplified example of a `UserProfile` component.

```ts
// user-profile.ts
@Component({
  selector: "user-profile",
  template: `
    <h1>User profile</h1>
    <p>This is the user profile page</p>
  `,
})
export class UserProfile {
  /* Your component code goes here */
}
```

The `@Component` decorator also optionally accepts a `styles` property for any CSS you want to apply to your template:

```ts
// user-profile.ts
@Component({
  selector: "user-profile",
  template: `
    <h1>User profile</h1>
    <p>This is the user profile page</p>
  `,
  styles: `
    h1 {
      font-size: 3em;
    }
  `,
})
export class UserProfile {
  /* Your component code goes here */
}
```

### Separating HTML and CSS into separate files

```ts
// user-profile.ts
@Component({
  selector: "user-profile",
  templateUrl: "user-profile.html",
  styleUrl: "user-profile.css",
})
export class UserProfile {
  // Component behavior is defined in here
}
```

```html
<!-- user-profile.html -->
<h1>User profile</h1>
<p>This is the user profile page</p>
```

```css
/* user-profile.css */
h1 {
  font-size: 3em;
}
```

### `standalone` 与 `NgModule`

`standalone` 表示组件、指令或管道可以直接管理自己的模板依赖，不需要先声明在某个 `NgModule` 中。Angular 22 默认创建 standalone 组件，因此通常不需要再写 `standalone: true`。

| 对比项   | standalone（Angular 22 新项目推荐） | NgModule（仍然有效）                                        |
| -------- | ----------------------------------- | ----------------------------------------------------------- |
| 组件声明 | 不放入 `NgModule.declarations`      | 组件必须显式设置 `standalone: false`，并放入 `declarations` |
| 模板依赖 | 写在组件自己的 `imports` 中         | 由所在 NgModule 的 `imports` 提供                           |
| 应用启动 | `bootstrapApplication()`            | `platformBrowser().bootstrapModule()`                       |
| 主要场景 | 新项目、新组件                      | 维护旧项目、兼容已有模块化代码                              |

standalone 组件可以直接导入其他 standalone 组件、指令、管道，也可以导入现有的 NgModule：

```ts
import { Component } from "@angular/core";

@Component({
  selector: "app-profile",
  imports: [UserProfile],
  template: `<user-profile />`,
})
export class Profile {}
```

使用 NgModule 模式时，组件必须明确设置 `standalone: false`：

```ts
import { Component, NgModule } from "@angular/core";

@Component({
  selector: "legacy-profile",
  standalone: false,
  template: `<p>Legacy profile</p>`,
})
export class LegacyProfile {}

@NgModule({
  declarations: [LegacyProfile],
  exports: [LegacyProfile],
})
export class LegacyProfileModule {}
```

两种模式可以互相配合：standalone 组件能够导入 NgModule，NgModule 也能在 `imports` 中导入 standalone 组件。Angular 22 的新代码优先使用 standalone；NgModule 主要用于理解和维护已有项目。

## 3. 属性绑定与事件绑定

Angular 模板中的数据流可以拆成两个方向：方括号把组件表达式写入页面属性，圆括号监听页面事件并调用组件逻辑。

```html
<button [disabled]="submissionStatus() === 'success'">提交</button>
<input (input)="handleFieldInput()" />
```

属性表达式可以返回布尔值、对象或其他类型，不必先转成字符串。需要读取原生事件时，应从 Event 开始，通过 instanceof 窄化，不使用 any 跳过检查。

组件中的动态状态优先使用 signal，模板读取时调用它：

```ts
readonly username = signal('');
```

模板：

```html
<p>{{ username() }}</p>
```

模板事件本身会通知 Angular 检查组件；signal 更新也会通知依赖它的模板。Signals 让 OnPush 和 zoneless 环境下的更新来源更明确。

## 4. ngModel 双向绑定

双向绑定把“组件到页面”和“页面到组件”合并成一个写法：

```html
<input name="username" [(ngModel)]="username" />
```

当前 username 是 WritableSignal。Angular 会把这段代码理解为类似下面的双向数据流：

```html
<input
  name="username"
  [ngModel]="username()"
  (ngModelChange)="username.set($event)"
/>
```

注意：

- 普通读取 signal 使用 username()。
- 双向绑定 WritableSignal 时写 [(ngModel)]="username"，传入 signal 本身。
- 不需要为了 ngModel 把本地状态改成 model()。
- model() 主要用于声明组件或指令对外暴露的双向 model input。

使用 ngModel 前，当前 standalone 组件必须在 @Component 的 imports 中加入 FormsModule。当控件位于 NgForm 管理的 form 内时，还必须有唯一的 name，Angular 用它把控件注册到表单。

## 5. 动态校验

模板驱动表单可以通过 `required`、`minlength`、`maxlength`、`pattern` 等校验属性声明规则。`NgModel` 会在输入值变化时重新计算校验状态，并提供 `valid`、`invalid`、`dirty`、`touched` 和 `errors` 等状态。

```html
<form #loginForm="ngForm" (ngSubmit)="handleSubmit()" novalidate>
  <label for="username">用户名</label>
  <input
    id="username"
    name="username"
    type="text"
    [(ngModel)]="username"
    required
    minlength="4"
    maxlength="20"
    #usernameControl="ngModel"
  />

  @if (usernameControl.invalid && (usernameControl.dirty ||
  usernameControl.touched)) { @if (usernameControl.errors?.['required']) {
  <p>请输入用户名。</p>
  } @if (usernameControl.errors?.['minlength']) {
  <p>用户名至少需要 4 个字符。</p>
  } }

  <button type="submit" [disabled]="loginForm.invalid">提交</button>
</form>
```

- `dirty`：用户已经修改过控件的值。
- `touched`：控件获得焦点后又失去焦点。
- `errors`：保存具体的校验错误；通过 `errors?.['required']` 等键判断错误类型。
- 动态错误提示用于及时反馈，提交时仍应检查整个表单是否有效。

## 6. signal

用于代替曾经的 `zone.js`，提供更明确的状态管理和变更检测机制。通过 `signal`，可以轻松实现组件状态的响应式更新。目前官方文档统一推荐使用 `signal`，没有任何普通属性相关的例子.

基本使用:

```ts
import { signal } from "@angular/core";
// Create a signal with the `signal` function.
const firstName = signal("Morgan");
// Read a signal value by calling it— signals are functions.
console.log(firstName());
// Change the value of this signal by calling its `set` method with a new value.
firstName.set("Jaime");
// You can also use the `update` method to change the value
// based on the previous value.
firstName.update((name) => name.toUpperCase());
```

### computed

基于 `signal` 变量来生成一个动态更新的值, 有专门的写法即 `computed`，它会在依赖的 signal 发生变化时自动重新计算.

A computed signal is `read-only`; it does not have a `set` or an `update` method. Instead, the value of the computed signal automatically changes when any of the signals it reads change(信号 `computed` 是只读的；它没有 `set` 或 `update` 方法。相反，当 `computed` 读取的任何信号发生变化时，`computed` 信号的值会自动更新。)

## 7. Forms with Signals (v22)

通过这个实现数据和视图的双向绑定, 同时内置了许多常用的表单验证器，避免了手动实现表单验证逻辑。不需要使用任何第三方库，Angular 22 自带的 `form()` API 就可以实现表单功能。

1. Create a form model with `signal()`

```ts
import { signal } from "@angular/core";
import { email, form, minLength, required } from "@angular/forms/signals";

interface LoginData {
  email: string;
  password: string;
}
const loginModel = signal<LoginData>({
  email: "",
  password: "",
});
```

2. Pass the form model to `form()` to create a `FieldTree`

```ts
const loginForm = form(loginModel, (path) => {
  required(path.email, { message: "请输入邮箱" });
  email(path.email, { message: "请输入有效的邮箱地址" });
  required(path.password, { message: "请输入密码" });
  minLength(path.password, 8, { message: "密码至少需要 8 个字符" });
});
loginForm; // is a FieldTree
loginForm.email; // is also a FieldTree
```

这里的 `required`、`email`、`minLength` 和 `form` 来自 `@angular/forms/signals`。schema 回调只在创建表单时执行一次，校验规则会在字段值变化时自动运行。

3. Bind HTML inputs with `[formField]` directive

```html
<input type="email" [formField]="loginForm.email" />
<input type="password" [formField]="loginForm.password" />
```

组件需要从 `@angular/forms/signals` 导入 `FormField`，并把它加入 `@Component` 的 `imports`。

4. Read state with `FieldTree` signals

```html
<!-- Render values that update automatically as user types -->
<p>Form value: {{ loginForm().value() | json }}</p>
<p>Email: {{ loginForm.email().value() }}</p>
```

```ts
// Get the current value
const currentEmail = loginForm.email().value();
```

5. Update values with `set()`

```ts
// 替换整个表单模型，FieldTree 会同步更新
loginModel.set({
  email: "alex@example.com",
  password: "12345678",
});

// 只更新一个字段，同时会同步回 loginModel
loginForm.email().value.set("new@example.com");

// 需要根据旧值计算新值时使用 update()
loginForm.password().value.update((value) => value.trim());
```

### 表单错误提示

字段状态通过 Signal 暴露。通常在用户接触过字段并且字段无效时读取 `errors()`，避免页面刚打开就显示错误：

```html
<label for="email">邮箱</label>
<input id="email" type="email" [formField]="loginForm.email" />

@if (loginForm.email().touched() && loginForm.email().invalid()) {
<div role="alert">
  @for (error of loginForm.email().errors(); track $index) {
  <p>{{ error.message }}</p>
  }
</div>
}
```

- `touched()`：字段获得焦点后又失去焦点。
- `invalid()`：当前字段至少有一条校验未通过。
- `errors()`：返回当前字段的错误数组，每项可以提供 `kind` 和 `message`。

## 8. 条件渲染 `@if`

```html
<h1>User profile</h1>
@if (isAdmin()) {
<h2>Admin settings</h2>
<!-- ... -->
}
```

```html
<h1>User profile</h1>
@if (isAdmin()) {
<h2>Admin settings</h2>
<!-- ... -->
} @else {
<h2>User settings</h2>
<!-- ... -->
}
```

## 9. 列表渲染 `@for`

```html
<h1>User profile</h1>
<ul class="user-badge-list">
  @for (badge of badges(); track badge.id) {
  <li class="user-badge">{{ badge.name }}</li>
  }
</ul>
```

Angular uses the `track` keyword, shown in the example above, to associate data with the DOM elements created by `@for`.

## 10. 更新机制

signal属性: `Click`--> `Update Signal` --> `Mark Component as Changed` (注意是整个组件) --> `Angular Change Component` --> `Update UI`

普通属性: `Click`--> `Cilck Event` --> `Mark Component as Changed` (注意是整个组件) --> `Angular Change Component` --> `Update UI`

在`signal`中, 不管`signal`的值在更新过程中发生了多少延迟, 只要`signal`的值发生了变化, 就会触发组件的更新. 而普通属性则需要手动触发组件的更新. (默认使用`OnPush`变更检测策略, 需要手动触发组件的更新)

## 11. 父子组件

创建一个新的组件, 可以使用angular-cli命令: `ng g c 组件名 --skip-tests -d` 来创建一个新的组件, 并且是独立的组件.(当前命令是: 模拟运行 且不添加测试文件), 确认没有问题了之后就可以使用`ng g c 组件名 --skip-tests`来生成组件.

### `input()` / `output()`

Angular 22 的新项目推荐使用函数式的 `input()` 和 `output()`：

- `input()`：声明父组件传给子组件的数据，返回只读的 `InputSignal`，读取时需要调用它。
- `input.required<T>()`：声明父组件必须提供的输入。
- `output<T>()`：声明子组件发给父组件的自定义事件，通过 `emit()` 发送数据。

子组件：

```ts
import { Component, input, output } from "@angular/core";

@Component({
  selector: "app-circle-color",
  template: `
    <button type="button" (click)="selectColor('red')">选择红色</button>
    <p>当前颜色：{{ color() }}</p>
  `,
})
export class CircleColor {
  readonly color = input.required<string>();
  readonly colorChange = output<string>();

  selectColor(color: string) {
    this.colorChange.emit(color);
  }
}
```

父组件：

```ts
export class App {
  selectedColor = "blue";
}
```

```html
<app-circle-color
  [color]="selectedColor"
  (colorChange)="selectedColor = $event"
/>
```

数据流为：父组件通过 `[color]` 向下传值，子组件通过 `(colorChange)` 向上发送事件。standalone 父组件还需要在 `imports` 中加入 `CircleColor`。

`@Input()` 和 `@Output()` 装饰器仍然受到支持，适合维护已有代码；Angular 22 新项目优先使用 `input()` 和 `output()`。

### `model()` 双向绑定

`input()` 和 `output()` 分别处理两个方向的数据流；当父组件把一个值传给子组件，并且子组件还需要修改这个值时，可以使用 `model()` 把这两个方向组合成一个双向绑定。

| API        | 数据方向        | 子组件中的用法                                    | 父组件模板写法                         |
| ---------- | --------------- | ------------------------------------------------- | -------------------------------------- |
| `input()`  | 父组件 → 子组件 | 调用 Signal 读取，不能直接修改                    | `[value]="parentValue"`                |
| `output()` | 子组件 → 父组件 | 调用 `emit()` 发送事件                            | `(valueChange)="handleChange($event)"` |
| `model()`  | 父组件 ↔ 子组件 | 调用 Signal 读取，使用 `set()` 或 `update()` 修改 | `[(value)]="parentValue"`              |

子组件使用 `model()` 声明一个可以读写的 model input：

```ts
import { Component, model } from "@angular/core";

@Component({
  selector: "app-circle-color",
  template: `
    <button type="button" (click)="selectColor('red')">红色</button>
    <button type="button" (click)="selectColor('blue')">蓝色</button>
    <p>子组件中的颜色：{{ color() }}</p>
  `,
})
export class CircleColor {
  readonly color = model("blue");

  selectColor(color: string) {
    this.color.set(color);
  }
}
```

父组件使用 `[(color)]` 与子组件双向绑定：

```ts
export class App {
  selectedColor = "blue";
}
```

```html
<app-circle-color [(color)]="selectedColor" />
<p>父组件中的颜色：{{ selectedColor }}</p>
```

这里的双向绑定可以理解为下面两个绑定的组合：

```html
<app-circle-color
  [color]="selectedColor"
  (colorChange)="selectedColor = $event"
/>
```

`model()` 声明 `color` 后，Angular 会自动生成对应的 `colorChange` 输出。子组件调用 `color.set()` 或 `color.update()` 时，新值会通过 `colorChange` 写回父组件。

如果父组件使用 `WritableSignal`，绑定方式仍然相同：

```ts
readonly selectedColor = signal('blue');
```

```html
<app-circle-color [(color)]="selectedColor" />
<p>父组件中的颜色：{{ selectedColor() }}</p>
```

没有默认值并且要求父组件必须提供该值时，可以使用 `model.required<T>()`：

```ts
readonly color = model.required<string>();
```

注意：这里的 `model()` 是组件之间的双向 model input，不是 Signal Forms 中传给 `form()` 的表单数据模型。只有子组件确实需要修改并回传同一个值时才使用 `model()`；普通的单向参数仍然使用 `input()`。

## 12. Angular 22 三种双向数据同步方式

Angular 22 中常见的双向数据同步可以分为 `ngModel`、组件 `model()` 和 Signal Forms 三种方式。严格来说，前两种使用 `[()]` 双向绑定语法；Signal Forms 使用 `[formField]` 属性绑定，由指令在表单模型和控件之间自动完成双向同步。

三种方式解决的问题不同：

```text
ngModel：      组件状态 ↔ 原生表单控件
model()：      父组件状态 ↔ 子组件
Signal Forms：表单模型 Signal ↔ FieldTree ↔ 表单控件
```

| 方式         | 典型语法                                  | 同步边界                     | 状态来源                          | 适合场景                                     |
| ------------ | ----------------------------------------- | ---------------------------- | --------------------------------- | -------------------------------------------- |
| `ngModel`    | `<input [(ngModel)]="name" />`            | 组件与原生表单控件           | 普通属性或 `WritableSignal`       | 简单表单、模板驱动表单、快速完成输入绑定     |
| `model()`    | `<app-counter [(count)]="count" />`       | 父组件与子组件               | 子组件声明的 `ModelSignal`        | 子组件需要修改并回传父组件传入的同一个值     |
| Signal Forms | `<input [formField]="loginForm.email" />` | 表单模型、字段状态与表单控件 | 传给 `form()` 的 `WritableSignal` | 结构化、强类型、需要完整校验和字段状态的表单 |

### `ngModel`：绑定原生表单控件

```ts
name = "";
```

```html
<input name="name" [(ngModel)]="name" />
```

`[(ngModel)]` 可以理解为属性绑定和事件绑定的组合：

```html
<input name="name" [ngModel]="name" (ngModelChange)="name = $event" />
```

上面的展开方式对应普通属性。绑定 `WritableSignal` 时模板仍然写 `[(ngModel)]="name"`，组件中通过 `name()` 读取值，Angular 负责向 Signal 写回。

它属于模板驱动表单，需要导入 `FormsModule`。适合字段不多、表单逻辑主要写在模板中的场景。

### `model()`：绑定父子组件

子组件声明 model input：

```ts
readonly count = model(0);
```

父组件进行双向绑定：

```html
<app-counter [(count)]="count" />
```

Angular 会为 `count` 自动创建 `countChange` 输出，因此上面的代码可以理解为：

```html
<app-counter [count]="count" (countChange)="count = $event" />
```

它适合计数器、滑块、日期选择器等“子组件本身会修改当前值”的组件，不用于代替普通表单方案。

### Signal Forms：绑定结构化表单

```ts
import { Component, signal } from "@angular/core";
import { form, FormField } from "@angular/forms/signals";

@Component({
  selector: "app-login",
  imports: [FormField],
  templateUrl: "./login.html",
})
export class Login {
  readonly loginModel = signal({
    email: "",
    password: "",
  });

  readonly loginForm = form(this.loginModel);
}
```

```html
<input type="email" [formField]="loginForm.email" />
<input type="password" [formField]="loginForm.password" />
```

`[formField]` 虽然不是 `[()]` 语法，但会自动完成两个方向的同步：

```text
用户输入 → FieldState → loginModel
loginModel 更新 → FieldState → 输入框
```

Signal Forms 适合字段较多、数据结构明确，并且需要 `valid()`、`errors()`、`touched()`、`dirty()` 等响应式状态的表单。

### 如何选择

- 绑定普通输入框并快速完成简单表单：使用 `ngModel`。
- 父组件把值交给子组件，并允许子组件修改后写回：使用 `model()`。
- 管理一个完整、强类型并带有复杂校验状态的表单：使用 Signal Forms。

不要把组件 `model()` 和 Signal Forms 的表单模型混为一谈：前者定义父子组件的双向接口，后者是保存整份表单数据的 `WritableSignal`。同一个原生表单控件通常只选择 `ngModel` 或 `[formField]` 中的一种绑定方式。

## 13. `ng-content`

`ng-content` 用于内容投影：父组件把一段模板内容写在子组件标签内部，子组件决定这段内容最终显示在自己模板的哪个位置。

它适合卡片、弹窗、面板、布局容器等组件。子组件只负责外壳和布局，不需要提前知道父组件会传入什么具体内容。

```text
input()：传递数据
output()：传递事件
ng-content：传递一段模板内容
```

### 基础内容投影

子组件使用 `<ng-content />` 声明投影位置。`ng-content` 是 Angular 编译器识别的特殊占位符，不是真实 DOM 元素，也不需要导入任何指令。

```ts
import { Component } from "@angular/core";

@Component({
  selector: "app-panel",
  template: `
    <section class="panel">
      <ng-content />
    </section>
  `,
})
export class Panel {}
```

父组件把内容写在 `<app-panel>` 内部：

```html
<app-panel>
  <h2>账户信息</h2>
  <p>这里的内容由父组件提供。</p>
</app-panel>
```

渲染结果可以理解为：

```html
<app-panel>
  <section class="panel">
    <h2>账户信息</h2>
    <p>这里的内容由父组件提供。</p>
  </section>
</app-panel>
```

Angular 22 中组件默认是 standalone，因此上面的子组件不需要再写 `standalone: true`；使用它的父组件仍需在 `imports` 中加入 `Panel`。

### 多插槽投影与 `select`

一个组件可以声明多个投影位置，并使用 `select` 按 CSS 选择器分配内容。常用方式是使用标记属性：

```ts
import { Component } from "@angular/core";

@Component({
  selector: "app-card",
  template: `
    <article class="card">
      <header>
        <ng-content select="[card-title]">
          <h2>默认标题</h2>
        </ng-content>
      </header>

      <section>
        <ng-content />
      </section>

      <footer>
        <ng-content select="[card-actions]" />
      </footer>
    </article>
  `,
})
export class Card {}
```

父组件提供不同插槽的内容：

```html
<app-card>
  <h2 card-title>用户资料</h2>

  <p>没有匹配指定插槽的内容会进入不带 select 的 ng-content。</p>

  <button card-actions type="button">保存</button>
</app-card>
```

对应关系如下：

```text
[card-title]   → header 中的标题插槽
未匹配的内容  → 不带 select 的默认插槽
[card-actions] → footer 中的操作插槽
```

`select` 支持与组件选择器相同类型的 CSS 选择器，例如：

```html
<ng-content select="app-card-title" />
<ng-content select="[card-title]" />
<ng-content select=".card-actions" />
```

如果组件没有提供不带 `select` 的默认 `<ng-content />`，那么所有未匹配任何插槽的内容都不会渲染。

### 默认内容

可以把默认内容写在 `<ng-content>` 内部。当父组件没有提供匹配内容时，Angular 显示默认内容：

```html
<ng-content select="[card-title]">
  <h2>默认标题</h2>
</ng-content>
```

父组件提供了 `[card-title]` 时，默认标题会被替换；没有提供时，则显示“默认标题”。

### 使用 `ngProjectAs` 改变匹配身份

有时希望使用语义更合适的 HTML 元素，但仍然投影到指定插槽，可以使用 `ngProjectAs`：

```html
<app-card>
  <h2 ngProjectAs="[card-title]">订单详情</h2>
  <p>订单正文。</p>
</app-card>
```

虽然元素本身是 `<h2>`，但 Angular 在内容投影匹配时会把它当成 `[card-title]`。

`ngProjectAs` 只支持静态值，不能写成属性绑定：

```html
<!-- 正确 -->
<h2 ngProjectAs="[card-title]">标题</h2>

<!-- 错误：不能动态绑定 -->
<h2 [ngProjectAs]="targetSlot">标题</h2>
```

### 投影内容属于父组件

投影内容虽然显示在子组件内部，但仍然属于声明它的父组件视图。内容中的变量、Signal 和事件处理方法都从父组件读取：

```html
<app-card>
  <p>当前用户：{{ userName() }}</p>
  <button type="button" (click)="save()">保存</button>
</app-card>
```

这里的 `userName` 和 `save` 必须定义在父组件中，而不是 `app-card` 子组件中。子组件如果需要和父组件交换数据，应另外使用 `input()`、`output()` 或 `model()`。

投影内容的依赖注入上下文也来自父组件，变更检测时它仍作为父组件视图的一部分被检查。

### 使用 `contentChild()` 查询投影内容

`ng-content` 只负责决定内容显示在哪里。如果子组件还需要知道父组件是否传入了某类内容，可以使用 Angular 22 推荐的信号查询函数 `contentChild()` 或 `contentChildren()`。

先创建一个用于标记标题内容的指令：

```ts
import { Directive } from "@angular/core";

@Directive({
  selector: "[cardTitle]",
})
export class CardTitle {}
```

卡片组件查询父组件投影进来的标题：

```ts
import { Component, computed, contentChild } from "@angular/core";
import { CardTitle } from "./card-title";

@Component({
  selector: "app-card",
  template: `
    <p>是否提供标题：{{ hasTitle() }}</p>
    <ng-content select="[cardTitle]" />
    <ng-content />
  `,
})
export class Card {
  readonly title = contentChild(CardTitle);
  readonly hasTitle = computed(() => this.title() !== undefined);
}
```

父组件使用标记指令：

```html
<app-card>
  <h2 cardTitle>用户资料</h2>
  <p>卡片正文。</p>
</app-card>
```

`contentChild()` 返回一个 Signal；没有匹配内容时值为 `undefined`。如果该内容必须存在，可以使用 `contentChild.required(CardTitle)`。查询多个投影项时使用 `contentChildren()`，它返回包含所有匹配结果的 Signal 数组。

标记指令出现在父组件模板中，因此使用它的父组件需要在 `imports` 中加入 `CardTitle`。旧式 `@ContentChild` 和 `@ContentChildren` 仍受支持，但 Angular 22 新代码优先使用信号查询函数。

### 不要条件化 `<ng-content>`

`ng-content` 的投影位置在编译阶段确定，不能在运行时增加、删除或修改。不要把 `<ng-content>` 放进 `@if`、`@for` 或 `@switch`：

```html
<!-- 不推荐 -->
@if (showContent()) {
<ng-content />
}
```

即使该分支没有显示，Angular 仍然会创建需要投影的内容，不能用这种方式实现懒加载或真正的条件创建。

如果显示条件由父组件决定，应在父组件提供内容时使用 Angular 22 的控制流语法：

```html
<app-card>
  @if (showDetails()) {
  <p>只有条件成立时才创建的详情内容。</p>
  }
</app-card>
```

如果必须由容器子组件决定何时创建内容，应改用 `<ng-template>`、`TemplateRef` 和 `NgTemplateOutlet`，而不是条件化 `<ng-content>`。

### 使用限制

- `<ng-content>` 不是 DOM 元素，无法在运行时查询或创建。
- 除 `select` 和内部默认内容外，不要给 `<ng-content>` 添加样式、任意属性或指令。
- 插槽匹配在编译阶段完成，`select` 不能通过属性绑定动态改变。
- `ngProjectAs` 只能使用静态值。
- 投影负责传递模板结构；普通数据和事件仍使用 `input()`、`output()` 或 `model()`。

### 如何选择

| 需求                               | 推荐方式                                             |
| ---------------------------------- | ---------------------------------------------------- |
| 父组件向子组件传递一个值           | `input()`                                            |
| 子组件向父组件发送事件             | `output()`                                           |
| 父子组件共同修改同一个值           | `model()`                                            |
| 父组件把一段界面结构交给子组件布局 | `ng-content`                                         |
| 需要按条件或按需创建模板内容       | `<ng-template>` + `TemplateRef` / `NgTemplateOutlet` |

## 14. 数据请求

普通的fetch请求:

```ts
// app.ts
import { Component, signal } from "@angular/core";
import { FormsModule } from "@angular/forms";

@Component({
  imports: [FormsModule],
  selector: "app-root",
  templateUrl: "./app.html",
})
export class App {
  advice = signal(""); // 定义一个信号变量来存储建议文本
  isLoading = signal(false); // 定义一个信号变量来表示加载状态

  // 用于请求
  async getAdvice(): Promise<void> {
    this.isLoading.set(true); // 设置加载状态为 true

    try {
      const response = await fetch("https://api.adviceslip.com/advice");

      if (!response.ok) {
        throw new Error(`请求失败：${response.status}`);
      }

      const data = (await response.json()) as {
        slip: { id: number; advice: string };
      };
      this.advice.set(data.slip.advice); // 更新信号变量的值
    } catch (error: unknown) {
      console.error("获取建议失败", error);
      this.advice.set("获取建议失败，请稍后重试。");
    } finally {
      this.isLoading.set(false); // 无论成功或失败都结束加载状态
    }
  }
}
```

```html
<!-- app.html -->
<h1 class="text-5xl font-bold">Advice App</h1>
@if (advice().length ===0 && !isLoading()) {
<p class="text-4xl">Click the button to get some advice!</p>
} @else {
<p class="text-4xl">{{ isLoading() ? 'Loading...' : advice() }}</p>
}
<button
  type="button"
  class="rounded-2xl bg-red-500 text-white py-2 px-4 mt-2"
  (click)="getAdvice()"
  [disabled]="isLoading()"
>
  Get Advice
</button>
```

这种方式并不能显示的去定义响应数据的结构, 因此可以使用Angular 22的`HttpClient`来定义响应数据的类型.

```ts
import { HttpClient } from "@angular/common/http";
import { Component, inject, signal } from "@angular/core";
import { FormsModule } from "@angular/forms";
import { finalize } from "rxjs";

@Component({
  imports: [FormsModule],
  selector: "app-root",
  templateUrl: "./app.html",
})
export class App {
  advice = signal(""); // 定义一个信号变量来存储建议文本
  isLoading = signal(false); // 定义一个信号变量来表示加载状态

  httpClient = inject(HttpClient); // 注入 HttpClient 以便进行 HTTP 请求

  // 用于请求
  getAdvice(): void {
    this.isLoading.set(true); // 设置加载状态为 true

    this.httpClient
      .get<{ slip: { id: number; advice: string } }>(
        "https://api.adviceslip.com/advice",
      )
      .pipe(finalize(() => this.isLoading.set(false)))
      .subscribe({
        next: (data) => this.advice.set(data.slip.advice),
        error: (error: unknown) => {
          console.error("获取建议失败", error);
          this.advice.set("获取建议失败，请稍后重试。");
        },
      });
  }
}
```

`HttpClient` 返回 Observable。请求错误会进入 `error` 回调；`finalize()` 会在请求成功、失败或取消订阅时执行，因此适合统一恢复加载状态。

## 15. 生命周期

Angular 会从上到下检查组件树，并在创建、检查、渲染和销毁过程中调用对应的生命周期 API。生命周期钩子既可以用于组件，也可以用于指令。完整说明可以参考[官方生命周期文档](https://angular.dev/guide/components/lifecycle)。

| 阶段       | API                     | 执行时机                                                                    |
| ---------- | ----------------------- | --------------------------------------------------------------------------- |
| 创建       | `constructor`           | Angular 创建实例时执行；它是 JavaScript 构造函数，不是 Angular 生命周期钩子 |
| 变更检测   | `ngOnChanges`           | 输入发生变化时执行；第一次执行早于 `ngOnInit`                               |
| 变更检测   | `ngOnInit`              | 初始输入设置完成后执行一次                                                  |
| 变更检测   | `ngDoCheck`             | 每次检查组件或指令时执行，频率很高                                          |
| 内容初始化 | `ngAfterContentInit`    | `ng-content` 投影内容初始化后执行一次                                       |
| 内容检查   | `ngAfterContentChecked` | 每次检查投影内容后执行                                                      |
| 视图初始化 | `ngAfterViewInit`       | 组件自身视图及其子视图初始化后执行一次                                      |
| 视图检查   | `ngAfterViewChecked`    | 每次检查组件视图后执行                                                      |
| 渲染       | `afterNextRender`       | 下一次整个应用完成 DOM 渲染后执行一次                                       |
| 渲染       | `afterEveryRender`      | 每次整个应用完成 DOM 渲染后执行                                             |
| 销毁       | `ngOnDestroy`           | 实例销毁前执行一次                                                          |

首次初始化的简化顺序：

```text
constructor
→ ngOnChanges
→ ngOnInit
→ ngDoCheck
→ ngAfterContentInit
→ ngAfterContentChecked
→ ngAfterViewInit
→ ngAfterViewChecked
→ 渲染回调
```

后续更新的简化顺序：

```text
ngOnChanges（输入发生变化时）
→ ngDoCheck
→ ngAfterContentChecked
→ ngAfterViewChecked
→ afterEveryRender
```

- `ngOnChanges(changes: SimpleChanges)` 可以读取输入的前一个值、当前值以及是否为第一次变化。
- `content` 指父组件通过 `ng-content` 投影进来的内容；`view` 指组件自己的模板及其子视图。
- `ngDoCheck`、`ngAfterContentChecked` 和 `ngAfterViewChecked` 执行频繁，不适合放昂贵计算。
- 在内容或视图检查过程中修改已经检查过的状态，可能触发 `ExpressionChangedAfterItHasBeenCheckedError`。
- `OnInit`、`OnChanges`、`OnDestroy` 等接口不是强制的，但实现接口可以让 TypeScript 检查方法名和签名。

### `ngOnInit` 示例

```ts
import { HttpClient } from "@angular/common/http";
import { Component, inject, OnInit, signal } from "@angular/core";
import { FormsModule } from "@angular/forms";
import { finalize } from "rxjs";

@Component({
  imports: [FormsModule],
  selector: "app-root",
  templateUrl: "./app.html",
})
export class App implements OnInit {
  advice = signal(""); // 定义一个信号变量来存储建议文本
  isLoading = signal(false); // 定义一个信号变量来表示加载状态

  httpClient = inject(HttpClient); // 注入 HttpClient 以便进行 HTTP 请求

  // 用于请求
  getAdvice(): void {
    this.isLoading.set(true); // 设置加载状态为 true

    this.httpClient
      .get<{ slip: { id: number; advice: string } }>(
        "https://api.adviceslip.com/advice",
      )
      .pipe(finalize(() => this.isLoading.set(false)))
      .subscribe({
        next: (data) => this.advice.set(data.slip.advice),
        error: (error: unknown) => {
          console.error("获取建议失败", error);
          this.advice.set("获取建议失败，请稍后重试。");
        },
      });
  }

  ngOnInit(): void {
    this.getAdvice(); // 在组件初始化时调用 getAdvice 方法获取建议
  }
}
```

### `ngOnDestroy` 与 `DestroyRef`

`ngOnDestroy` 适合集中清理订阅、定时器或事件监听器。Angular 22 也可以注入 `DestroyRef`，把初始化逻辑和清理逻辑放在一起：

```ts
import { Component, DestroyRef, inject, OnDestroy } from "@angular/core";

@Component({
  selector: "app-cleanup-example",
  template: `<p>Cleanup example</p>`,
})
export class CleanupExample implements OnDestroy {
  private readonly destroyRef = inject(DestroyRef);

  constructor() {
    this.destroyRef.onDestroy(() => {
      // 取消订阅、移除监听器或释放其他资源
    });
  }

  ngOnDestroy(): void {
    // 也可以在这里集中执行清理
  }
}
```

通常根据代码组织方式选择 `ngOnDestroy` 或 `DestroyRef.onDestroy()`。`DestroyRef` 还可以传给组件外部的函数或类，并通过 `destroyed` 判断实例是否已经销毁。

### 渲染回调

`afterNextRender()` 和 `afterEveryRender()` 是独立函数，不是类生命周期方法。它们必须在注入上下文中注册，通常放在构造函数中：

```ts
import { afterEveryRender, afterNextRender, Component } from "@angular/core";

@Component({
  selector: "app-render-example",
  template: `<p>Render example</p>`,
})
export class RenderExample {
  constructor() {
    afterNextRender(() => {
      // 下一次整个应用渲染到 DOM 后执行一次
    });

    afterEveryRender(() => {
      // 每次整个应用渲染到 DOM 后执行
    });
  }
}
```

渲染回调属于应用级回调，不绑定到某一个组件实例，并且不会在服务端渲染或构建时预渲染期间执行。

## 16. Service (v22)

```ts
import { Service } from "@angular/core";
@Service()
export class AnalyticsLogger {
  trackEvent(category: string, value: string) {
    console.log("Analytics event logged:", {
      category,
      value,
      timestamp: new Date().toISOString(),
    });
  }
}
```

- 使用 `ng g s advice-store --skip-tests` 命令生成一个 service 文件, 该命令会生成一个 `advice-store.ts` 文件.
- 在 service 中使用 `@Service()` 装饰器来标记该类为服务类, 这样 Angular 就可以将其注入到组件中.

### `@Service()` 与 `@Injectable()`

`@Service()` 是 Angular 22 提供的简化写法，默认相当于 `@Injectable({ providedIn: 'root' })`。两者都有效，但适用场景不同：

| 对比项         | `@Service()`                          | `@Injectable()`                                                           |
| -------------- | ------------------------------------- | ------------------------------------------------------------------------- |
| 默认提供范围   | 自动提供到根注入器                    | 需要配置 `providedIn` 或手动加入 `providers`                              |
| 获取依赖       | 使用 `inject()`                       | 支持 `inject()` 和构造函数注入                                            |
| 默认根级单例   | 是                                    | 使用 `providedIn: 'root'` 时是                                            |
| 自定义创建方式 | 使用 `factory` 选项                   | 支持 `useClass`、`useValue`、`useExisting`、`useFactory` 等 Provider 配置 |
| 非根级范围     | 设置 `autoProvided: false` 后手动提供 | 可以手动提供，也支持 `providedIn: 'platform'` 等配置                      |

新建使用 `inject()` 获取依赖的根级服务时，优先使用 `@Service()`。需要构造函数注入、传统高级 Provider 配置或 `providedIn: 'platform'` 时，使用 `@Injectable()`。

`@Service()` 默认在整个应用的根注入器中共享一个实例。如果需要组件级或路由级实例，先关闭自动提供，再把服务加入对应范围的 `providers`：

```ts
import { Component, inject, Service } from "@angular/core";

@Service({ autoProvided: false })
export class LocalDraftStore {}

@Component({
  selector: "app-editor",
  template: `<p>Editor</p>`,
  providers: [LocalDraftStore],
})
export class Editor {
  readonly draftStore = inject(LocalDraftStore);
}
```

组件 `providers` 中提供的服务会为每个组件实例创建独立实例，并由该组件及其后代共享；路由 `providers` 中提供的服务则在对应路由注入器范围内共享。CLI 默认生成 `@Service()`；需要生成 `@Injectable()` 时可以使用 `ng g s advice-store --injectable`。

```ts
import { HttpClient } from "@angular/common/http";
import { inject, Service, signal } from "@angular/core";
import { finalize } from "rxjs";

@Service()
export class AdviceStore {
  advice = signal(""); // 定义一个信号变量来存储建议文本
  isLoading = signal(false); // 定义一个信号变量来表示加载状态

  httpClient = inject(HttpClient); // 注入 HttpClient 以便进行 HTTP 请求

  // 用于请求
  getAdvice(): void {
    this.isLoading.set(true); // 设置加载状态为 true

    this.httpClient
      .get<{ slip: { id: number; advice: string } }>(
        "https://api.adviceslip.com/advice",
      )
      .pipe(finalize(() => this.isLoading.set(false)))
      .subscribe({
        next: (data) => this.advice.set(data.slip.advice),
        error: (error: unknown) => {
          console.error("获取建议失败", error);
          this.advice.set("获取建议失败，请稍后重试。");
        },
      });
  }
}
```

- 在组件中使用 `inject()` 注入 `AdviceStore` 服务，并调用其方法获取建议。

```ts
import { Component, inject, OnInit } from "@angular/core";
import { FormsModule } from "@angular/forms";
import { AdviceStore } from "./advice-store";

@Component({
  imports: [FormsModule],
  selector: "app-root",
  templateUrl: "./app.html",
})
export class App implements OnInit {
  adviceStore = inject(AdviceStore); // 注入 AdviceStore 服务以便在组件中使用

  advice = this.adviceStore.advice; // 绑定 AdviceStore 中的 advice 信号变量
  isLoading = this.adviceStore.isLoading; // 绑定 AdviceStore 中的 isLoading 信号变量
  ngOnInit(): void {
    this.adviceStore.getAdvice(); // 在组件初始化时调用 getAdvice 方法获取建议
  }
}
```

- 在模板中使用 `advice` 和 `isLoading` 信号变量来显示建议和加载状态。

```html
<h1 class="text-5xl font-bold">Advice App</h1>
@if (advice().length ===0 && !isLoading()) {
<p class="text-4xl">Click the button to get some advice!</p>
} @else {
<p class="text-4xl">{{ isLoading() ? 'Loading...' : advice() }}</p>
}
<button
  type="button"
  class="rounded-2xl bg-red-500 text-white py-2 px-4 mt-2"
  (click)="adviceStore.getAdvice()"
  [disabled]="isLoading()"
>
  Get Advice
</button>
```

> 注意: `@Service()` 默认提供到根注入器，因此整个应用共享一个实例；设置 `autoProvided: false` 并在组件或路由中提供时，实例只在对应注入器范围内共享。根级实例在不同组件中注入时会共享同一个状态(比如在不同组件中调用`signal`状态是互通的, 因此可以不再需要使用第三方的状态管理库 同时由于Angular是基于`signal`进行状态管理的, 因此不用担心性能问题, 性能就是最优解).

## 17.组件库

官方推荐的组件库为[Angular Material](https://material.angular.dev/), 该组件库提供了丰富的UI组件, 并且与Angular框架高度集成, 可以帮助开发者快速构建现代化的Web应用.

还有一个组件库为[PrimeNG](https://primeng.dev/), 但是现在已经不再MIT开源, 全面转向商业许可.

## 18. `Angular Material` 简单使用

- 这个组件库随Angular主版本发布, 使用上比较方便且稳定.
- 它提供的组件有`aria-label`、`aria-describedby`等无障碍属性, 可以帮助开发者快速构建无障碍的Web应用.
- 这个组件缺点是提供的组件没有第三方的组件那么多.

### 18.1 明暗模式切换

```scss
// material-theme.scss
body {
  color-scheme: light dark;
}
```
