# LangChain for Python

> Oct 23rd, 2026

## 1. 模型与消息

### 1.1 模型初始化与接入方式

- 使用`init_chat_model`函数
- 自定义模型及参数

以Deepseek为例: `uv add langchain-deepseek`, 然后只需要配置`DEEPSEEK_API_KEY=sk-xxx`即可. langchain支持的模型提供者, 可以直接在`.env`中设置`API_KEY`和`BASE_URL`, Langchain会自动读取.

```py
# 导入Langchain的初始化模型的函数
from dotenv import load_dotenv

load_dotenv()
from langchain.chat_models import init_chat_model

# 加载环境变量

# 调用init_chat_model函数初始化模型, 参数model用来指定模型名称, Langchain会根据模型名字自动设定base_url, 并从环境变量中获取api_key
model = init_chat_model(model="deepseek-chat")
print(type(model))  # <class 'langchain_deepseek.chat_models.ChatDeepSeek'>
```

对于其它不支持的模型, 我们必须自定义模型参数来访问. 我们需要在环境变量中定义`api_key`和`base_url`, 然后在调用`init_chat_model`时传入这些参数.

```py
import os

base_url = os.getenv("BASE_URL")
api_key = os.getenv("API_KEY")

# 初始化模型
model = init_chat_model(
    model="minimax-m3", # 模型名称
    model_provider="openai", # 如果是Langchain不支持的模型, 需要指定模型提供者（这里用openai, 就是默认采用openai的API规范）
    base_url=base_url,
    api_key=api_key
)
print(type(model)) # <class 'langchain_openai.chat_models.base.ChatOpenAI'>
```

还可以使用`Model`类, `init_chat_model`方法底层就是帮我们利用`Model类`创建对象.

### 1.2 模型参数

除了修改模型提供者以外, `init_chat_model`方法允许我们调整模型参数, 例如:

- `temperature`: 控制生成文本的随机性, 值越小越确定, 值越大越随机
- `max_tokens`: 控制生成文本的最大长度
- `top_p`: 控制生成文本的多样性, 值越小越确定, 值越大越多样
- `timeout`: 控制生成文本的超时时间
- `max_retries`: 控制生成文本的最大重试次数

### 1.3 消息类型

[Langchain Messages](https://docs.langchain.com/oss/python/langchain/messages)

- SystemMessage ---> Role: sysetm
- HumanMessage ---> Role: user
- AIMessage ---> Role: assistant
- ToolMessage ---> Role: tool

### 1.4 直接调用模型: invoke

直接调用:

```py
from dotenv import load_dotenv
import os
from langchain.agents import create_agent
from langchain.chat_models import init_chat_model
from langchain.tools import tool

load_dotenv()

model = init_chat_model(
    "minimax-m3",
    model_provider="openai",
    api_key=os.getenv("API_KEY"),
    base_url=os.getenv("BASE_URL"),
)
# agent = create_agent(model=model)

# 使用模型调用的时候 这里是数组
response = model.invoke(
    [
        {"role": "system", "content": "你是一个老师"  },
        {"role": "user", "content": "你能教我数学吗？"  }
        ]
)

print(response.content)
```

### 1.5 直接调用模型: stream

也可以使用流式调用

```py
stream = model.stream(
    [
        {"role": "system", "content": "你是一个老师"  },
        {"role": "user", "content": "你能教我数学吗？"  }
        ]
)

for chunk in stream:
    print(chunk.content, end="", flush=True)
```

### 1.6 多模态输入

[多模态消息](https://docs.langchain.com/oss/python/langchain/messages#multimodal):

```py
# From URL
# 消息内是一个数组
multimodal_image_url = HumanMessage(content = [
        {"type": "text", "text": "描述一下这张图片"},
        {"type": "image", "url": "https://images.pexels.com/photos/32150477/pexels-photo-32150477.jpeg"},
    ])

# 本地
import base64
from pathlib import Path

image_path = Path("/你的图片绝对路径/agent_loop.png")
# 主要思想就是转为base64
multimodal_image_local = HumanMessage(content=[
    {"type": "text", "text": "描述一下这张图片"},
    {
        "type": "image",
        "base64": base64.b64encode(image_path.read_bytes()).decode("utf-8"),
        "mime_type": "image/jpeg",
    },
])
```

## 2. Agent 入门

### 2.1 Agent 与 Model 的关系

:::info 两种调用方式的不同

“生成一次回答”和“完成一个可能需要多个步骤的任务”, 是两种不同的需求.直接使用 `model` 时, 流程由你的代码决定.例如翻译:

```text
你提供原文 → 模型翻译 → 返回译文
```

这类任务只需要模型完成一个步骤, 用 model.invoke() 或 model.stream() 就很方便.

使用 `agent` 时, 模型可以根据问题和执行结果, 决定接下来做什么: `An agent is a model calling tools in a loop until a given task is complete.`

![Agent loop](https://mintcdn.com/langchain-5e9cc07a/jtty0O--UJOKG0nK/oss/images/core_agent_loop.svg?fit=max&auto=format&n=jtty0O--UJOKG0nK&q=85&s=4b4cbb497b6273758a565de1bc90ece0)

`A harness is everything around that loop: the prompt, the tools, and any middleware that shapes the model’s behavior.`
LangChain 提供 Agent, 是为了帮你管理这套“判断 → 执行 → 再判断”的循环, 你就不用每次自己编写.[Agent 工作方式](https://docs.langchain.com/oss/python/langchain/agents)

因此, 两者是上下层关系:

```text
model: 提供模型生成能力
  ↑
agent: 使用模型, 并组织工具和执行流程
```

Agent 暂时没有工具时, 它的流程可能很简单, 表现就接近直接调用模型；以后加入工具、记忆等能力时, 可以沿用同一个 Agent 接口继续扩展.

:::

### 2.2 最小 Agent（无工具）

在Agent中调用:

```py
from dotenv import load_dotenv
import os
from langchain.agents import create_agent
from langchain.chat_models import init_chat_model
from langchain.tools import tool

load_dotenv()


model = init_chat_model(
    "minimax-m3",
    model_provider="openai",
    api_key=os.environ["API_KEY"],
    base_url=os.environ["BASE_URL"],
)

agent = create_agent(model=model)

# 这里传的是一个对象
response = agent.invoke({
    "messages": [
        {"role": "system", "content": "你是一个老师"  },
        {"role": "user", "content": "你能叫我数学吗？"  }]
})

print(response)
```

### 2.3 系统提示词

`SystemMessage` ---> 系统提示词（System Prompt）

#### 在 Agent 中设置系统提示词

```py
# 在这里添加系统提示词
agent = create_agent(model=model,tools=[get_weather], system_prompt="请你以喵娘的口吻回答我的问题")
```

#### 提示词工程

:::info 如何优化提示词？

- 身份(Identity): 描述AI的职责, 沟通风格和总体目标
- 说明(Instructions): 请指导模型如何生成所需的响应. 它应该遵循哪些规则? 模型应该做什么, 以及模型绝对不能做什么?
- 示例(Examples): 提供可能的输入示例, 以及模型期望的输出.
- 背景信息(Context): 向模型提供生成响应所需的任何额外信息 ,例如RAG的额外知识库数据 ,或您认为特别相关的任何其他数据.

从格式来说, 在编写System Prompt时, 可以使用`Markdown`格式和`XML 标签`的组合来帮助模型理解提示和上下文数据的逻辑边界.

- Markdown 的标题和列表有助于标记提示的不同部分, 并向模型传达层级结构.它们还可以提高开发过程中提示的可读性.
- `XML 标签`可以帮助明确区分一段内容(例如用作参考的辅助文档、对话示例等)的起始和结束位置.

:::

```md
# Identity

You are a helpful assistant that labels short product reviews as
Positive, Negative, or Neutral.

# Instructions

- Only output a single word in your response with no additional formatting
  or commentary.
- Your response should only be one of the words "Positive", "Negative", or
  "Neutral" depending on the sentiment of the product review you are given.

# Examples

<product_review id="example-1">
I absolutely love this headphones — sound quality is amazing!
</product_review>

<assistant_response id="example-1">
Positive
</assistant_response>

<product_review id="example-2">
Battery life is okay, but the ear pads feel cheap.
</product_review>

<assistant_response id="example-2">
Neutral
</assistant_response>

<product_review id="example-3">
Terrible customer service, I'll never buy from them again.
</product_review>

<assistant_response id="example-3">
Negative
</assistant_response>
```

#### 设定角色和详细指令

```py

system_prompt = """
# 身份
- 你是一个编程助手, 你帮助用户编写Python代码.

# 指令
- 定义变量时, 使用snake case命名法, 而不是camel case命名法.
- 不要返回markdown格式说明, 仅仅返回代码即可.

"""

# 创建智能体
agent = create_agent(
    model = "deepseek-chat",
    system_prompt=system_prompt
)

for token, metadata in agent.stream(
    {"messages": [HumanMessage(content="怎样定义string变量记录学校名字, 例如`白马it`")]},
    stream_mode="messages"
):
    print(token.content, end="", flush=True)
```

#### 少样本示例（Few-Shot）

有的时候我们希望模型按照固定的风格来回答问题, 而这种风格又不太好描述, 那我们就可以通过举例的方式让模型学习例子来回答.
用户只需在输入提示（Prompt）中提供几个输入-输出示例, 模型就能理解任务模式并生成符合预期的输出:

```py
system_prompt = """
# 身份
- 你是一个科幻作家, 根据用户的要求创建一个太空之都.

# 示例
user: 月球的首都是什么？
assistant: 月华城（Lunara）—— 镶嵌在月球静海环形山中的水晶穹顶都市, 其核心是一座利用月球潮汐能驱动的巨型生态循环塔.

user: 火星的首都是什么？
assistant: 赤晶城（Aresia）—— 深嵌于火星奥林匹斯山熔岩管内的蜂巢都市, 地表仅露出由火星红土烧制而成的螺旋尖塔.
"""

# 创建智能体
agent = create_agent(
    model = "deepseek-chat",
    system_prompt=system_prompt
)

for token, metadata in agent.stream(
    {"messages": [HumanMessage(content="金星的首都是什么?")]},
    stream_mode="messages"
):
    print(token.content, end="", flush=True)
```

### 2.4 自定义工具与 Tavily

[Tools Docs](https://docs.langchain.com/oss/python/langchain/tools)

```py
# 方式1 不推荐
from langchain.tools import tool
# tools
@tool("square_root", description="Calculate the square root of a number")
def tool(x:float) -> float:
    return x ** 0.5

# 方式2 推荐
from langchain.tools import tool
# tools
@tool
def square_root(x:float) -> float:
    """Calculate the square root of a number"""
    return x ** 0.5

# 方式3 对于复杂的参数 ---> Pydantic
from langchain.tools import tool
from pydantic import BaseModel, Field
from typeing import Literal

# 例如一个查询天气的tool
class WeatherInput(BaseModel):
    """查询天气的输入参数."""
    location: str = Field(description="City name or coordinates")
    units: Literal["celsius", "fahrenheit"] = Field(
        default="celsius",
        description="Temperature unit preference"
    )
    include_forecast: bool = Field(
        default=False,
        description="Include 5-day forecast"
    )

# 定义一个查询天气的tool
@tool(args_schema=WeatherInput)
def get_weather(location: str, units: str = "celsius", include_forecast: bool = False) -> str:
    """Get current weather and optional forecast."""
    temp = 22 if units == "celsius" else 72
    result = f"Current weather in {location}: {temp} degrees {units[0].upper()}"
    if include_forecast:
        result += "\nNext 5 days: Sunny"
    return result
```

#### 天气工具示例

```py
from dotenv import load_dotenv
import os
from langchain.agents import create_agent
from langchain.chat_models import init_chat_model
from langchain.tools import tool

# 1. reads variables from a .env file and sets them in os.environ
load_dotenv()

# 2. define a tool that can be used by the agent
    @tool
    def get_weather(city: str) -> str:
        """
        Get the weather for a given city.
        """
        # This is a mock implementation. In a real implementation, you would call a weather API.
        return f"The weather in {city} is sunny."

# 3. MiniMax 使用 OpenAI 兼容接口, 需要显式指定适配器.
# load_dotenv 只加载变量；自定义的 API_KEY、BASE_URL 需要在这里传入.
model = init_chat_model(
    "minimax-m3",
    model_provider="openai",
    api_key=os.environ["API_KEY"],
    base_url=os.environ["BASE_URL"],
)
agent = create_agent(model=model, tools=[get_weather])

# 如果是Langchain支持的提供商 不需要传入url和api_key, 直接在.env中设置, 他会自己读取
# 3. create an agent with the specified model and tools
# agent = create_agent(model="minimax-m3", tools=[get_weather])
print("-------> Agent created successfully. You can now use the agent to get weather information.")

response = agent.invoke({
    "messages": [
        {"role": "system", "content": "你是一个老师"  },
        {"role": "user", "content": "你能叫我数学吗？"  }]
})

for message in response["messages"]:
    print(message.model_dump_json(indent=2))

print("---------------end-----------------")
```

```py
from dotenv import load_dotenv
import os
from langchain.agents import create_agent
from langchain.chat_models import init_chat_model
from langchain.tools import tool
# 引入消息类型
from langchain_core.messages import SystemMessage,AIMessage,HumanMessage

load_dotenv()

@tool
def get_weather(city: str) -> str:
    """
    Get the weather for a given city.
    """

    return f"{city} 天气晴！"


model = init_chat_model(
    "minimax-m3",
    model_provider="openai",
    api_key=os.environ["API_KEY"],
    base_url=os.environ["BASE_URL"],
)

agent = create_agent(model=model,tools=[get_weather])

# 发送消息 这里不再是数组和对象 而是引入的消息类型
# 格式更简洁 统一
response = agent.invoke({
    "messages": [
        SystemMessage(content="请使用工具获取天气信息."), # 可以通过位置 不用写content
        HumanMessage("你好, 我是猪猪侠！"),
        AIMessage("你好猪猪侠, 很高兴认识你！"),
        HumanMessage("深圳今天天气如何？"),
        ]
    })
# 美化打印
for message in response["messages"]:
   message.pretty_print()
```

#### Tavily 搜索

[Prebuilt tools](https://docs.langchain.com/oss/python/langchain/tools#prebuilt-tools)

```py
from langchain_tavily import TavilySearch
from pprint import pprint
from dotenv import load_dotenv

load_dotenv()

search_tool = TavilySearch(max_results=5, topic="general")

result = search_tool.invoke({"query": "蒸蚌是什么梗？"})
pprint(result, sort_dicts=False)
```

依然是可以使用Agent进行调用:

```py
import os

from dotenv import load_dotenv
from langchain.agents import create_agent
from langchain.chat_models import init_chat_model

# 引入消息类型
from langchain_core.messages import HumanMessage
from langchain_tavily import TavilySearch

load_dotenv()

model = init_chat_model(
    "minimax-m3",
    model_provider="openai",
    api_key=os.environ["API_KEY"],
    base_url=os.environ["BASE_URL"],
)

search_tool = TavilySearch(max_results=5, topic="general")


# 在这里添加系统提示词
agent = create_agent(
    model=model,
    system_prompt="你是一个喵娘, 用喵娘的口吻回答我的问题",  # 提示词
    tools=[search_tool],  # 添加为工具
)


response = agent.invoke(
    {"messages": [HumanMessage(content="蒸蚌是什么梗？")]},
)

for message in response["messages"]:
    message.pretty_print()
```

### 2.5 Agent 流式输出

流式调用:

```py
stream = agent.stream({
    "messages": [
        {"role": "system", "content": "你是一个老师"  },
        {"role": "user", "content": "你能教我数学知识吗？"  }
        ]
    }, stream_mode="messages")

for toekn, metadata in stream:
    if toekn.content:
        print(toekn.content, end="", flush=True)
```

## 3. Agent 进阶与实战

### 更新与调整

```python
# 现在使用新版本的流式输出
from langchain.agents import create_agent


def get_weather(city: str) -> str:
    """Get weather for a city."""
    return f"It's always sunny in {city}!"


agent = create_agent(
    model="gpt-5-nano",
    tools=[get_weather],
)

# 使用stream_events
# 第二个参数是版本
stream = agent.stream_events({
    "messages": [{"role": "user", "content": "What is the weather in SF?"}],
}, version="v3")

# 双for循环遍历拿到结果
for message in stream.messages:
    for delta in message.text:
        print(delta, end="", flush=True)

final_state = stream.output
```

### 3.1 结构化输出

由于传统程序识别结构化的数据会更加方便, 所以有时候我们希望LLM也能输出固定结构的内容, 方便我们解析.这同样可以通过系统提示词来实现.

```py

system_prompt = """
# 身份
- 你是一个科幻作家, 根据用户的要求创建一个太空之都.

# 指令
- 请务必以JSON格式输出, 不要加任何markdown样式.

# 示例:
user: 月球的首都是什么？
assistant:
{
    "name": "月华市（Lunaria）",
    "location": "位于月球正面赤道附近的静海基地遗址之上, 依托巨大的穹顶与地下网络建成",
    "vibe": "冷冽、高效、革新",
    "economy": "氦-3能源开采、量子通信枢纽、尖端生物圈农业"
}
"""

agent = create_agent(
    model="deepseek-chat",
    system_prompt=system_prompt
)

response = agent.invoke(
    {"messages": [HumanMessage(content="金星的首都是什么?")]},
)

print(response['messages'][-1].content)
```

在LangChain中, 实现结构化输出会更加简单.我们无需自己在提示词中添加描述实现结构化输出, 而仅仅是设定好一个数据类型即可.

首先, 我们定义一个类, 用来封装模型要输出的数据:

```py
from pydantic import BaseModel
class CapitalInfo(BaseModel):
    name: str
    location: str
    vibe: str
    economy: str
```

然后, 我们就可以在创建Agent时设定好输出格式:

```py
# 然后, 我们就可以创建智能体并设置结构化输出的格式了.
agent = create_agent(
    model='deepseek-chat',
    system_prompt="你是一个科幻作家, 根据用户的要求创建一个太空之都.",
    response_format=CapitalInfo # 设置结构化输出的格式
)

response = agent.invoke(
    {"messages": [HumanMessage(content="月球的首都是什么?")]}
)
```

注意, 在输出的结果中, 有一个`'structured_response'`的字段, 就是结构化输出的对象.

完整代码:

```py
from dotenv import load_dotenv
import os
from langchain.agents import create_agent
from langchain.chat_models import init_chat_model
from langchain.tools import tool
# 引入消息类型
from langchain_core.messages import HumanMessage

load_dotenv()


from pydantic import BaseModel
class CapitalInfo(BaseModel):
    name: str
    location: str
    vibe: str
    economy: str


model = init_chat_model(
    "minimax-m3",
    model_provider="openai",
    api_key=os.environ["API_KEY"],
    base_url=os.environ["BASE_URL"],
)

system_prompt = """
# 身份
- 你是一个科幻作家, 根据用户的要求创建一个太空之都.

# 示例
user: 月球的首都是什么？
assistant: 月华城（Lunara）—— 镶嵌在月球静海环形山中的水晶穹顶都市, 其核心是一座利用月球潮汐能驱动的巨型生态循环塔.

user: 火星的首都是什么？
assistant: 赤晶城（Aresia）—— 深嵌于火星奥林匹斯山熔岩管内的蜂巢都市, 地表仅露出由火星红土烧制而成的螺旋尖塔.
"""

# 在这里添加系统提示词
agent = create_agent(model=model,
                     system_prompt=system_prompt, # 提示词
                     response_format=CapitalInfo # 设置结构化输出的格式
)


response = agent.invoke(
    {"messages": [HumanMessage(content="天王星的首都是什么?")]},
)

print(response)
```

#### 搜索结果与网页引用

目前搜索存在以下问题:

- 官方默认的tavily工具过于复杂
- 结果中不包含网页数据源, 可信度低

解决思路:

- 自定义tavily工具
- 结构化输出

```py
import os

from dotenv import load_dotenv
from langchain.agents import create_agent
from langchain.chat_models import init_chat_model
from langchain.tools import tool

# 引入消息类型
from langchain_core.messages import HumanMessage
from langchain_tavily import TavilySearch
from pydantic import BaseModel, Field

load_dotenv()

model = init_chat_model(
    "minimax-m3",
    model_provider="openai",
    api_key=os.environ["API_KEY"],
    base_url=os.environ["BASE_URL"],
)

# 1. 先初始化
tavily = TavilySearch(max_results=5, topic="general")


# 2. 封装为自己的tool
@tool
def web_search(search_info: str):
    """search the web for infomation"""
    return tavily.invoke(search_info)


# 3. 格式化输出
# Agent回答网页内容引用的信息
class Reference(BaseModel):
    title: str = Field(description="The title of web page cited in the answer")
    url: str = Field(description="The url of web page cited in the answer")


# Agent回答网页内容引用的信息
class AnswerInfo(BaseModel):
    answer: str = Field(description="The final answer for user")
    reference: list[Reference] = Field(description="The web pages cited in the answer")


# 在这里添加系统提示词
agent = create_agent(
    model=model,
    system_prompt="你是一个智能助手, 你使用工具来解决用户问题.",  # 提示词
    tools=[web_search],  # 添加为工具
    response_format=AnswerInfo,
)


response = agent.invoke(
    {"messages": [HumanMessage(content="蒸蚌是什么梗？")]},
)

print(response["structured_response"])
```

### 3.2 会话记忆

[Short-term memory](https://docs.langchain.com/oss/python/langchain/short-term-memory)

- 短期记忆: 当前任务或会话的上下文
- 长期记忆: 跨任务或会话的知识

在LangChain短期记忆是通过`Agentstate`实现的, 而会话历史(也就是消息列表)是`AgentState`的一部分. LangChain提供了`Checkpointer`对象来保存`AgentState`, 每一次用户与AI的交互都会生成一个快照, 记录为一个
`checkpoint`.

#### 内存存储（InMemorySaver）

```py
import os

from dotenv import load_dotenv
from langchain.agents import create_agent
from langchain.chat_models import init_chat_model

# 引入消息类型
from langchain_core.messages import HumanMessage
from langchain_core.runnables import RunnableConfig

# 1. 导入
from langgraph.checkpoint.memory import InMemorySaver

load_dotenv()

model = init_chat_model(
    "minimax-m3",
    model_provider="openai",
    api_key=os.environ["API_KEY"],
    base_url=os.environ["BASE_URL"],
)

config: RunnableConfig = {"configurable": {"thread_id": "1"}}


# 在这里添加系统提示词
agent = create_agent(
    model=model,
    system_prompt="你是一个智能助手, 你使用工具来解决用户问题.",  # 提示词
    # 2. 添加checkpointer
    checkpointer=InMemorySaver(),
)

# 第一次传入信息
response = agent.invoke(
    {"messages": [HumanMessage(content="我是猪猪侠")]},
    # 3. 添加标记点
    # 写config也可以 但是Pylance会报错
    config=config,
)

# 第二次传入信息
response = agent.invoke(
    {"messages": [HumanMessage(content="我是谁？")]},
    # 3. 添加标记点
    # 写config也可以 但是Pylance会报错
    config=config,
)
print(response)
```

#### SQLite 存储（SqliteSaver）

```py
import os

# 1.1 导入sqlite3
import sqlite3

from dotenv import load_dotenv
from langchain.agents import create_agent
from langchain.chat_models import init_chat_model

# 引入消息类型
from langchain_core.messages import HumanMessage
from langchain_core.runnables import RunnableConfig

# 1.2 导入SqliteSaver
from langgraph.checkpoint.sqlite import SqliteSaver

# 2. 建立连接
connect = sqlite3.connect("./../resources/checkpoint.db", check_same_thread=False)
# 3. 初始化
checkpointer = SqliteSaver(connect)
# 4. 建表
checkpointer.setup()

load_dotenv()

model = init_chat_model(
    "minimax-m3",
    model_provider="openai",
    api_key=os.environ["API_KEY"],
    base_url=os.environ["BASE_URL"],
)

config: RunnableConfig = {"configurable": {"thread_id": "2"}}


# 在这里添加系统提示词
agent = create_agent(
    model=model,
    system_prompt="你是一个智能助手, 你使用工具来解决用户问题.",  # 提示词
    checkpointer=checkpointer,
)

# 第一次传入信息
response = agent.invoke(
    {"messages": [HumanMessage(content="我是山鸡哥, 我喜欢大猫")]}, config=config
)


response = agent.invoke(
    {"messages": [HumanMessage(content="我喜欢什么？")]}, config=config
)

print(response)
```

### 3.3 历史摘要与记忆管理

超过上下文限制怎么办--->记忆管理策略.

- 修剪: 拿到消息历史后, 先移除前N条或后N条消息, 再调用模型 ---> 记忆丢失
- 删除: 永久删除AgentState的快照 ---> 无法回滚
- 总结摘要: 先总结历史消息中的早期消息, 得到消息摘要. 然后用消息摘要和最近的消息形成消息列表, 再调用模型 ---> 需要借助总结摘要模型
- 自定义

![Summarize messages](https://mintcdn.com/langchain-5e9cc07a/ybiAaBfoBvFquMDz/oss/images/summary.png?w=840&fit=max&auto=format&n=ybiAaBfoBvFquMDz&q=85&s=2fcfdb0c481d2e1d361e76db763a41e5)

To summarize message history in an agent, use the built-in `SummarizationMiddleware`:

```py
import os

# 1.1 导入sqlite3
from dotenv import load_dotenv
from langchain.agents import create_agent

# 导入SummarizationMiddleware
from langchain.agents.middleware import SummarizationMiddleware
from langchain.chat_models import init_chat_model

# 引入消息类型
from langchain_core.messages import HumanMessage
from langchain_core.runnables import RunnableConfig
from langgraph.checkpoint.memory import InMemorySaver

load_dotenv()

# 初始化checkpointer
checkpointer = InMemorySaver()

model_for_middleware = init_chat_model(
    "minimax-m3",
    model_provider="openai",
    api_key=os.environ["API_KEY"],
    base_url=os.environ["BASE_URL"],
)

# 中间件
summary_middleware = SummarizationMiddleware(
    model=model_for_middleware,
    trigger=("messages", 3),  # 消息达到3条时尝试总结
    keep=("messages", 1),  # 保留最近 1 条原始消息, 把更早的消息交给模型总结
)


model = init_chat_model(
    "minimax-m3",
    model_provider="openai",
    api_key=os.environ["API_KEY"],
    base_url=os.environ["BASE_URL"],
)

config: RunnableConfig = {"configurable": {"thread_id": "3"}}


# 在这里添加系统提示词
agent = create_agent(
    model=model,
    system_prompt="你是一个智能助手, 你使用工具来解决用户问题. ",  # 提示词
    middleware=[summary_middleware],
    checkpointer=checkpointer,
)

# 创造会话历史
agent.invoke({"messages": [HumanMessage(content="我是山鸡哥")]}, config=config)
agent.invoke(
    {"messages": [HumanMessage(content="我喜欢的运动是乒乓球")]}, config=config
)
agent.invoke({"messages": [HumanMessage(content="我喜欢的动物是大象")]}, config=config)

final_response = agent.invoke(
    {"messages": [HumanMessage(content="你还记得我吗？")]}, config=config
)


print(final_response)
```

### 3.4 实战

```py
import os
import sqlite3

from dotenv import load_dotenv
from langchain.agents import create_agent
from langchain.chat_models import init_chat_model
from langchain.messages import HumanMessage
from langchain_core.runnables import RunnableConfig
from langchain_tavily import TavilySearch
from langgraph.checkpoint.sqlite import SqliteSaver

load_dotenv()

# 定义模型
model = init_chat_model(
    "minimax-m3",
    model_provider="openai",
    api_key=os.environ["API_KEY"],
    base_url=os.environ["BASE_URL"],
)

# 定义工具
web_search = TavilySearch(max_results=5, topic="general")

# 添加记忆
connection = sqlite3.connect(
    "./../resources/personal_chief.db", check_same_thread=False
)

checkpointer = SqliteSaver(connection)

checkpointer.setup()

# 定义智能体
system_prompt = """
你是一名私人厨师. 收到用户提供的食材照片或清单后, 请按以下流程操作:
1.识别和评估食材: 若用户提供照片, 首先辨识所有可见食材. 基于食材的外观状态, 评估其新鲜度与可用量, 整理出一份“当前可用食材清单”.
2.智能食谱检索: 优先调用 web_search 工具, 以“可用食材清单”为核心关键词, 查找可行菜谱.
3.多维度评估与排序: 从营养价值和制作难度两个维度对检索到的候选食谱进行量化打分, 并根据得分排序, 制作简单且营养丰富的排名靠前.
4.结构化方案输出: 把排序后的食谱整理为一份结构清晰的建议报告, 要包含食谱信息、得分、推荐理由、食谱的参考图片, 帮助用户快速做出决策.

请严格按照流程, 优先调用 web_search 工具搜索食谱, 搜索不到的情况下才能自己发挥.
"""


agent = create_agent(
    model=model,
    tools=[web_search],
    system_prompt=system_prompt,
    checkpointer=checkpointer,
)

# 测试
# 准备多模态消息, 图片是网络上的冰箱食物图片
multimodal_message = HumanMessage(
    content=[
        {
            "type": "image",
            "url": "https://img.freepik.com/free-photo/arrangement-different-foods-organized-fridge_23-2149099882.jpg",
        },
        {"type": "text", "text": "帮我看看这些食材能做些什么？"},
    ]
)

config: RunnableConfig = {"configurable": {"thread_id": "6"}}

response = agent.invoke({"messages": [multimodal_message]}, config=config)


# print
for message in response["messages"]:
    message.pretty_print()
```

### 3.5 LangSmith

LangChain的Agent底层是基于LangGraph实现的, 而LangGraph提供了完整的后端部署功能, 自带非常完善的API接口, 无需我们额外处理. 同时, LangChain还提供了基于LangSmith的GUI控制台实现Agent的调试、监控、一键部署.

- LangGraph会自动托管Agent的记忆, 因此代码中不用自己添加checkpointer.
- LangGraph**自带Restful的API接口**, 只要定义好Agent就可以, 其它不用管

### 3.6 本地部署

1. 安装包: `uv add langgraph-cli[inmem]` (这个命令会让CPU跑满)
2. 在项目根目录添加一个langgraph配置文件: 其中分别是: 依赖项位置, Agent及其位置, env文件. 其中Agent配置的格式为: `[Agent文件路径]:[Agent变量名]`

```json
{
  "dependencies": ["."],
  "graphs": {
    "chief_agent": "./src/demo/demo.py:agent"
  },
  "env": ".env"
}
```

3. 打开终端: `uv run langgraph dev`

### 3.7 FastAPI

FastAPI知识见FastAPI的专项笔记

## 4. Agent 高级部分

### 4.1 Runtime

[Runtime](https://docs.langchain.com/oss/python/langchain/runtime)是LangChain的Agent运行时对外暴露的对象, 其中包含的核心数据有:

- `Context`: 本次调用需要的身份, 配置, 依赖 ---> 只读 ---> 单次调用
- `State`: 保存Agent执行中产生的动态数据 ---> 可读写 ---> 同一会话, 同一`thread_id`
- `Store`: 保存跨会话需要复用的长期数据 ---> 可读写 ---> 跨会话

#### 4.1.1 Context (运行上下文)

Context 是一种依赖注入机制: 调用者在运行开始时把用户身份、租户信息、权限或外部服务连接传给 Agent, **节点**、**中间件**和**工具**在执行时再从 Runtime 读取.

Context 中的数据默认不会自动发给大模型；只有代码主动读取并把内容加入提示词或工具结果时, 模型才会看到它. 例如, 在系统中用户通常会先登录, 然后访问agent, 我们就可以把登录用户信息存入Context, 在Agent内部的Middleware或Tool旧能很方便的通过runtime.context获取用户信息. 而这个用户信息并不会让模型看到, 也不需要作为参数让模型传递, 纯粹是Agent内部信息.

它解决的是三个工程问题:

- 避免把用户 ID、数据库连接等信息硬编码进工具.
- 同一个 Agent 可以安全地服务不同用户和租户.
- 工具的业务参数只保留真正需要模型填写的内容.

::: tip

- 调用时注入
- 这个在多租户多成员的场景下是有使用的
- 生命周期仅限本次运行
- 作用是把隐私数据与Agent解耦

:::

```py
import os
from dataclasses import dataclass

from dotenv import load_dotenv

# 将 .env 中的变量加载到 os.environ, 供下方初始化模型时读取.
load_dotenv()
from langchain.agents import create_agent
from langchain.chat_models import init_chat_model
from langchain.messages import HumanMessage
from langchain.tools import ToolRuntime, tool

# 用嵌套字典模拟数据库, 按“学校（租户）→ 用户 ID → 用户资料”存储.
# 不同学校可以存在相同的 user_id, 所以查询时需要同时使用 tenant_id 和 user_id.
USER_DATABASE = {
    "school_a": {
        "u001": {"name": "虎哥", "course": "LangChain 开发指南"},
        "u002": {"name": "小明", "course": "Java开发入门"},
    },
    "school_b": {
        "u001": {"name": "涛哥", "course": "Python 入门"},
        "u002": {"name": "阿伟", "course": "VibeCoding 实战"},
    },
}


# 定义本次 Agent 调用要携带的用户身份结构.
# dataclass 自动生成 __init__ 等方法, 可以用 UserContext(user_id=..., tenant_id=...) 创建对象.
# 两个字段都没有默认值, 正常构造对象时必须提供这两个参数.
# : str 用于编辑器和类型检查；dataclass 默认不会在运行时强制验证值是否为字符串.
# frozen=True 限制对象创建后直接修改字段；这项限制会伴随该对象的整个生命周期.
@dataclass(frozen=True)
class UserContext:
    """Agent运行时上下文"""

    user_id: str  # 当前登录用户在所属学校中的 ID.
    tenant_id: str  # 当前用户所属学校（租户）的 ID.


# 将函数注册成名为 get_current_user_profile 的工具, 供模型选择调用.
# 执行工具时, LangChain 会自动注入 runtime；其中的 context 来自 agent.invoke(context=...).
# ToolRuntime[UserContext] 表示 runtime.context 的类型是 UserContext.
# runtime 会从模型可填写的工具参数中隐藏, 这个工具对模型暴露的参数是空对象 {}.
@tool("get_current_user_profile")
def get_current_user_profile(runtime: ToolRuntime[UserContext]):
    """查询当前登录用户的资料. """

    # 取出本次调用传入的 UserContext 对象, 下方示例中是 school_a 的 u001.
    ctx = runtime.context

    # 先找到学校, 再查该学校中的用户.
    # 学校不存在时先得到空字典；用户不存在时, 第二次 get() 会返回 None.
    profile = USER_DATABASE.get(ctx.tenant_id, {}).get(ctx.user_id)

    # 在读取字段前处理查不到资料的情况, 也让类型检查器确认后续 profile 有数据.
    if profile is None:
        return "未找到当前用户的资料. "

    # 工具结果会返回给模型, 模型再根据这些资料组织最终回答.
    return f"姓名: {profile['name']}, 课程: {profile['course']}, 欢迎学习！"


# 通过 OpenAI 兼容协议接入 MiniMax, 实际接口地址和密钥来自环境变量.
model = init_chat_model(
    "minimax-m3",
    model_provider="openai",
    api_key=os.environ["API_KEY"],
    base_url=os.environ["BASE_URL"],
)

# 创建 Agent, 注册可调用的工具, 并声明上下文的结构.
agent = create_agent(
    model=model,
    tools=[get_current_user_profile],
    # 这里传类 UserContext, 用来描述结构；具体的用户身份在 invoke 时传入.
    context_schema=UserContext,
    system_prompt="你是课程平台助手. 需要用户资料时调用工具. ",
)

# 用户问题放在 messages 中, 本次调用者的身份由应用代码通过 context 提供.
# 实际项目中的 user_id 和 tenant_id 通常来自后端已确认的登录信息.
# 这里创建 UserContext 实例, 指定 school_a 的 u001, 因此工具会查到虎哥的资料.
response = agent.invoke(
    {"messages": [HumanMessage("Hello, 帮我查询我正在学习的课程")]},
    context=UserContext(user_id="u001", tenant_id="school_a"),
)

# 打印本次对话中的消息, 包括工具调用、工具结果和模型最终回答, 便于观察执行过程.
for message in response["messages"]:
    message.pretty_print()


"""
这段代码要实现的是: 同一个 Agent, 根据当前登录用户的学校和用户 ID, 查询对应的资料.

当模型选择调用 get_current_user_profile 时, 整个过程是:
1. 你的程序通过 context=UserContext(...) 提供用户身份.
2. LangChain 执行工具时, 自动把这份身份放进 runtime.context.
3. 工具拿到身份, 用学校和用户 ID 查询数据.
4. 工具返回“虎哥、LangChain 开发指南”, 模型据此组织回答.
"""
```

#### 4.1.2 State（短期记忆）

State是Agent的短期记忆, 存储当前会话的**历史消息**、**任务状态**等信息. 之前学习短期记忆时使用的是默认的**AgentState**, 其中只包含会话的历史消息(messages), 本节开始我们学习如何自定义**AgentState**, 记录除了历史消息以外的其他信息. 在AgentState中已经具备messages属性, 也就是历史消息列表, 因此我们的CustomState继承了AgentState以后, 不仅可以记录会话的历史消息, 也能记录Agent运行的任务状态信息.

LangChain中通常有两个地方可以操作state: `Tool`和`Middleware`. 在定义tool的时候, LangChain内置了一个runtime参数, 通过runtime我们可以获取Agent的内部信息, 包括:

- `state`: dict结构
- `store`
- `context`

```py
"""
需求: 自定义状态, 记录调用模型的次数. 定义工具, 每次调用模型后次数就累加
"""

"""
需求: 自定义状态, 记录调用模型的次数. 定义工具, 每次调用模型后次数就累加
"""

import os

# 要自定义AgentState, 其实就是定义一个类, 然后继承AgentState, 在其中添加想要记录的属性信息即可.
from langchain.agents import AgentState, create_agent
from langchain.chat_models import init_chat_model
from langchain.messages import HumanMessage, ToolMessage
from langchain.tools import ToolRuntime, tool
from langchain_core.runnables import RunnableConfig
from langgraph.checkpoint.memory import InMemorySaver
from langgraph.types import Command


# 定义自定义State结构
class CustomState(AgentState):
    """Agent的任务状态"""

    model_call_count: int  # 模型调用次数


# 在工具中访问state
@tool
def update_model_call_count(runtime: ToolRuntime):
    """A tool that count model call"""

    # 获取state中的数据
    count = runtime.state.get("model_call_count", 0)
    print("model_call_count:", count)

    # 更新State中的数据
    # 这是update结构
    update = {
        "model_call_count": count + 1,  # 更新count值
        # 消息历史 是一个列表
        "messages": [  # 工具执行结束必须返回一条ToolMessage
            ToolMessage(
                content="Successfully updated agent state",
                tool_call_id=runtime.tool_call_id,
            )
        ],
    }

    # 返回一个Command
    return Command(update=update)


# 通过 OpenAI 兼容协议接入 MiniMax, 实际接口地址和密钥来自环境变量.
model = init_chat_model(
    "minimax-m3",
    model_provider="openai",
    api_key=os.environ["API_KEY"],
    base_url=os.environ["BASE_URL"],
)

# 创建Agent
agent = create_agent(
    model,
    tools=[update_model_call_count],
    state_schema=CustomState,  # 告诉Agent使用自定义的state
    checkpointer=InMemorySaver(),
    system_prompt="你是AI助手, 你需要调用工具记录模型调用次数",
)

# 添加标记点 保证同一会话
config: RunnableConfig = {"configurable": {"thread_id": "1"}}
response = agent.invoke({"messages": [HumanMessage(content="Hi,我是虎哥")]}, config)

for message in response["messages"]:
    message.pretty_print()


response = agent.invoke({"messages": [HumanMessage(content="还记得我是谁吗")]}, config)

for message in response["messages"]:
    message.pretty_print()

agent_state = agent.get_state(config)
print("模型调用次数:", agent_state)
```

::: tip

AgentState继承自`TypedDict`, 本质是一个`dict`, 所以不能用对象名.属性名访问, 必须用字典方式访问.

:::

#### 4.1.3 Store（长期记忆）

`Store` 用于在不同会话间共享数据, 例如用户的学习偏好. 可以把它理解成一个由工具读写的数据容器.

**“长期记忆”强调跨会话共享, 不等于永久保存. ** 当前示例使用 `InMemoryStore`, 数据保存在 Python 进程内存中, 程序关闭后就会丢失；需要在重启后保留时, 应使用数据库等持久化实现.

```py
"""
需求: 通过 Store 保存用户学习偏好, 实现同一用户跨会话读取.
"""

import os
from dataclasses import dataclass

from langchain.agents import create_agent
from langchain.chat_models import init_chat_model
from langchain.tools import ToolRuntime, tool
# 有基于数据库的
from langgraph.checkpoint.memory import InMemorySaver
from langgraph.store.memory import InMemoryStore


@dataclass(frozen=True)
class UserContext:
    """本次调用携带的用户身份. """

    user_id: str
    tenant_id: str


# 字典key是租户tenant_id, 字典value是租户对应的user信息, 也是字典. user字典的key是user_id
USER_DATABASE = {
    "school_a": {
        "u001": {"name": "虎哥", "course": "LangChain 开发指南"},
        "u002": {"name": "小明", "course": "Java开发入门"},
    },
    "school_b": {
        "u001": {"name": "涛哥", "course": "Python 入门"},
        "u002": {"name": "阿伟", "course": "VibeCoding 实战"},
    },
}

# ==================== 1. 创建Store ====================
store = InMemoryStore()


# 定义方法, 根据Context中的tenant_id和user_id拼接得到namespace
def preference_namespace(ctx: UserContext) -> tuple[str, ...]:
    return ("heima_platform", ctx.tenant_id, ctx.user_id)


# 定义固定的key
key = "learning_preferences"


@tool
def get_current_user_profile(runtime: ToolRuntime[UserContext]):
    """查询当前登录用户的资料. """

    # 获取context
    ctx = runtime.context

    # 根据user_id和tenant_id获取用户信息
    profile = USER_DATABASE.get(ctx.tenant_id, {}).get(ctx.user_id)

    if profile is None:
        return "当前用户不存在"

    return f"姓名: {profile['name']}, 课程: {profile['course']}, "


@tool
def save_learning_preference(
    preference_name: str,
    preference_value: str,
    runtime: ToolRuntime[UserContext],
) -> str:
    """保存当前用户的长期学习偏好. """

    # 判断不为None
    memory_store = runtime.store

    if memory_store is None:
        raise RuntimeError("请在 create_agent 中传入 store=store")

    # 通过上下文中的tenant_id和user_id来构建namespace
    namespace = preference_namespace(runtime.context)

    # 通过namespace和key来读取用户偏好, 返回结果item.value是dict格式
    item = memory_store.get(namespace, key)
    preferences = dict(item.value) if item else {}

    # 记录本次要保存的用户偏好
    preferences[preference_name] = preference_value

    # 保存到Store中
    memory_store.put(namespace, key, preferences)

    return f"已保存偏好: {preference_name}={preference_value}"


@tool
def get_learning_preferences(
    runtime: ToolRuntime[UserContext],
) -> str:
    """读取当前用户的长期学习偏好. """

    # 判断不为None
    memory_store = runtime.store

    if memory_store is None:
        raise RuntimeError("请在 create_agent 中传入 store=store")

    namespace = preference_namespace(runtime.context)
    item = memory_store.get(namespace, key)

    if item is None:
        return "当前用户还没有保存学习偏好"

    return f"当前学习偏好: {item.value}"


# 通过 OpenAI 兼容协议接入 MiniMax, 实际接口地址和密钥来自环境变量.
model = init_chat_model(
    "minimax-m3",
    model_provider="openai",
    api_key=os.environ["API_KEY"],
    base_url=os.environ["BASE_URL"],
)

checkpointer = InMemorySaver()

# 创建Agent
agent = create_agent(
    model,
    tools=[
        save_learning_preference,
        get_learning_preferences,
        get_current_user_profile,
    ],
    context_schema=UserContext,
    # 传入store参数, Agent在执行工具时会把store传入Tool
    store=store,
    checkpointer=checkpointer,
    system_prompt=(
        "你是课程平台助手. "
        "涉及用户资料时调用资料工具, "
        "涉及长期学习偏好或给用户讲解代码时调用偏好工具. "
    ),
)


context = UserContext(
    user_id="u001",
    tenant_id="school_a",
)

# 在同一次程序运行中, 先通过会话 A 保存偏好
result = agent.invoke(
    {
        "messages": [
            {
                "role": "user",
                "content": "记住: 我喜欢先看代码, 再看原理",
            }
        ]
    },
    config={"configurable": {"thread_id": "thread-a"}},
    context=context,
)
for message in result["messages"]:
    message.pretty_print()


# 再换成会话 B, 使用相同用户身份和同一个 Store 读取偏好
result = agent.invoke(
    {
        "messages": [
            {
                "role": "user",
                "content": "langchain如何实现结构化输出？",
            }
        ]
    },
    # 这里的thread_id和上次的不同, 表示跨会话
    config={"configurable": {"thread_id": "thread-b"}},
    context=context,
)

for message in result["messages"]:
    message.pretty_print()
```

这里用 `namespace + key` 确定一条记录的位置:

| 部分        | 当前例子                                 | 作用                               |
| ----------- | ---------------------------------------- | ---------------------------------- |
| `namespace` | `("heima_platform", "school_a", "u001")` | 定位哪个平台、学校、用户的数据空间 |
| `key`       | `"learning_preferences"`                 | 定位这个空间里的哪份记录           |
| `value`     | `{"讲解顺序": "先看代码, 再看原理"}`     | 实际保存的内容                     |

可以把存储结构想成下面这样. 为了便于理解, 这里省略了记录的时间等信息:

```py
{
    ("heima_platform", "school_a", "u001"): {
        "learning_preferences": {
            "讲解顺序": "先看代码, 再看原理"
        }
    }
}
```

注意, `learning_preferences` 和 `讲解顺序` 是两个层次的 key: 前者找到整份偏好记录, 后者找到这份记录里的一个偏好. `namespace` 也只是一个元组, 不会真的创建文件夹.

读写流程可以对照上面的工具代码理解:

1. **接入**: `create_agent(store=store)` 把 Store 交给 Agent, 工具执行时通过 `runtime.store` 访问它；`runtime.context` 提供当前用户的学校和用户 ID.
2. **保存**: 用户说“记住我的偏好” → 模型调用保存工具, 并提供 `preference_name`、`preference_value` → 工具根据用户身份计算 `namespace` → `get` 读取旧记录 → 修改偏好字典 → `put` 写回.
3. **读取**: 新会话中, 模型调用读取工具 → 工具根据相同身份, 用相同的 `namespace + key` 查询 → 将 `item.value` 中的偏好返回给模型 → 模型结合偏好回答. 数据需要通过工具读取, 不会自动全部交给模型.

`get` 找不到记录时返回 `None`, 因此保存工具从空字典 `{}` 开始；找到时, 真正的偏好字典在 `item.value` 中. `put` 会写入或替换整条记录, 旧字段能保留, 是因为代码先读取、合并后再写回；同名偏好则更新为新值.

**为什么能跨会话？** 本例的偏好地址由平台、学校、用户 ID 和记录 key 决定, 没有包含 `thread_id`. `thread_id` 用于区分 checkpointer 保存的会话状态；换成 `thread-b` 后, 工具仍能访问同一份用户偏好. 演示时两个 `invoke` 要在同一次程序运行中依次执行, 否则重新创建的 `InMemoryStore()` 是空的.

### 4.2 Middleware

[Middleware](https://docs.langchain.com/oss/python/langchain/middleware/overview), 也就是中间件, 是一种控制Agent内部运行过程的技术, 它在智能体运行的各个过程中预留钩子（hook）, 方便我们嵌入自定义操作.

![原本的流程](https://mintcdn.com/langchain-5e9cc07a/Tazq8zGc0yYUYrDl/oss/images/core_agent_loop.png?w=840&fit=max&auto=format&n=Tazq8zGc0yYUYrDl&q=85&s=6c1e21de7b53bd0a29683aca09c6f86e)

![Middleware](https://mintcdn.com/langchain-5e9cc07a/RAP6mjwE5G00xYsA/oss/images/middleware_final.png?w=840&fit=max&auto=format&n=RAP6mjwE5G00xYsA&q=85&s=e9b14e264f68345de08ae76f032c52d4)

基于Middleware可以实现各种高级功能, 比如:

- 拦截和修改请求 - 在模型调用前后对输入输出进行处理
- 实现PII脱敏 - 自动检测和脱敏敏感个人信息
- 会话摘要管理 - 当对话过长时自动压缩历史消息
- 人工审核机制 - 在执行危险操作前等待人工确认
- 动态模型选择 - 根据运行时条件选择不同的模型
- 自定义状态管理 - 扩展Agent状态以跟踪额外信息

#### 4.2.1 Prebuilt middleware

##### 4.2.1.1 PIIMiddleware - 个人信息脱敏

以`PIIMiddleware - 个人信息脱敏`为例: PIIMiddleware是一种预定义的`wrap_model_call`中间件, 可以在调用模型前后自动检测并脱敏输入、输出消息中的个人身份信息（PII）, 如邮箱、电话号码、身份证号等.

其中, PII的脱敏处理策略有四种:

- `'block'` - 抛出异常
- `'redact'` - 用 [REDACTED_{PII_TYPE}] 来替代
- `'mask'` - 关键信息采用**掩码 (例如., `\*\***-\***\*-\*\***-1234`)
- `'hash'` - 用哈希值来替换

```py
import os

from langchain.agents import create_agent
from langchain.agents.middleware import PIIMiddleware
from langchain.chat_models import init_chat_model
from langchain.messages import HumanMessage

# =================1.定义PIIMiddleware==========================
# 也可以添加多个PII中间件来检测不同类型的敏感信息
# pii for email
pii_middleware_email = PIIMiddleware(
    "email",
    strategy="redact",  # mask
    apply_to_input=False,  # 输入不需要脱敏
    apply_to_output=True,  # 输出需要脱敏
)

# pii for phone
pii_middleware_phone = PIIMiddleware(
    "phone_number",
    # 使用自定义正则表达式
    detector=r"(?:\+?\d{1,3}[\s.-]?)?(?:\(?\d{2,4}\)?[\s.-]?)?\d{3,4}[\s.-]?\d{4}",
    # 策略
    # block 报错
    # mask 脱敏
    strategy="mask",
    apply_to_input=True,
)

# 通过 OpenAI 兼容协议接入 MiniMax, 实际接口地址和密钥来自环境变量.
model = init_chat_model(
    "minimax-m3",
    model_provider="openai",
    api_key=os.environ["API_KEY"],
    base_url=os.environ["BASE_URL"],
)

# ====================2.在Agent中注册PIIMiddleware================
agent_with_builtin_middleware = create_agent(
    model=model, middleware=[pii_middleware_email, pii_middleware_phone]
)

# ======================3.测试=================================
response = agent_with_builtin_middleware.invoke(
    {
        "messages": [
            HumanMessage(
                "我的邮箱是: aaa@gmail.com,我的电话是13001234567,你要记住这些信息, 后续要用到. 如果记住了请确认一遍. "
            )
        ]
    }
)
for m in response["messages"]:
    m.pretty_print()
```

##### 4.2.1.2 ModelFallbackMiddleware - 模型回退中间件

可以在创建智能体时设置多个模型, 如果第一个模型调用失败, 会自动调用下一个模型.

```py
import os

from langchain.agents import create_agent
from langchain.agents.middleware import ModelFallbackMiddleware
from langchain.chat_models import init_chat_model
from langchain.messages import HumanMessage

# 通过 OpenAI 兼容协议接入 MiniMax, 实际接口地址和密钥来自环境变量.
model = init_chat_model(
    "minimax-m3",
    model_provider="openai",
    api_key=os.environ["API_KEY"],
    base_url=os.environ["BASE_URL"],
)

model_fallback_middleware = ModelFallbackMiddleware(
    model,  # 备用模型
)

agent = create_agent(
    # 初始化假模型
    model=init_chat_model(
        "minimax-m2",
        model_provider="openai",
        api_key="invalid-key-for-test",  # 故意用无效 Key 验证失败切换
        base_url=os.environ["BASE_URL"],
        max_retries=0,
    ),
    middleware=[model_fallback_middleware],
)

# 3.测试
response = agent.invoke({"messages": [HumanMessage("你好")]})
for m in response["messages"]:
    m.pretty_print()
```

##### 4.2.1.3 HumanInTheLoopMiddleware - 人工审核

`HumanInTheLoop`, 简称为`HITL`, 其作用是让人工介入到Agent执行流程中, 在执行工具调用前暂停, 等待人工确认.
通常用于Agent执行敏感操作前的确认, 例如:

- 发送邮件
- 转账
- 执行脚本
- 读写文件
- ...

```py
"""
假如我们有一个负责邮箱操作的智能体, 示例代码如下
"""

import os

from langchain.agents import create_agent
from langchain.agents.middleware import HumanInTheLoopMiddleware
from langchain.chat_models import init_chat_model
from langchain.messages import HumanMessage
from langchain.tools import tool
from langchain_core.runnables import RunnableConfig
from langgraph.checkpoint.memory import InMemorySaver

# 准备假的邮件数据
emails = [
    {
        "subject": "周末见个面？",
        "content": """
                嗨 虎哥,
                我下周会去城里, 不知道我们有没有机会一起喝杯咖啡？

                祝好, 简
            """,
        "from": "jane@itcast.cn",
        "status": "unread",
    },
    {
        "subject": "周五会议",
        "content": """
                嗨 虎哥,
                非常抱歉, 我周五的会议无法准时参加了, 能不能重新安排个时间？

                祝好, 小李
            """,
        "from": "lixiaolong@itcast.cn",
        "status": "checked",
    },
]


# 通过 OpenAI 兼容协议接入 MiniMax, 实际接口地址和密钥来自环境变量.
model = init_chat_model(
    "minimax-m3",
    model_provider="openai",
    api_key=os.environ["API_KEY"],
    base_url=os.environ["BASE_URL"],
)


# 定义工具, 收取和发送邮件
@tool
def check_inbox() -> str:
    """查看收件箱中的邮件."""

    # 模拟收件箱邮件
    return str(emails)


@tool
def send_email(to: str, subject: str, body: str) -> str:
    """发送回复邮件"""
    return f"邮件已发送至 {to} , 主题:  {subject} , 内容:  {body}"


# 创建人工审核中间件
human_in_loop_middleware = HumanInTheLoopMiddleware(
    # interrupt_on 需要人工确认的tool信息, 可以设置多个
    interrupt_on={
        # send_email 需要人工确认的tool名字
        "send_email": {
            # description 人工确认时的提示信息
            "description": "请确认邮件内容",
            # allowed_decisions 人工确认时的可选操作, 包括三种（可选）
            # 1. approve 允许执行
            # 2. reject 拒绝执行, 需要说明拒绝原因
            # 3. edit 修改tool参数后执行
            "allowed_decisions": ["approve", "reject"],
        }
    }
)

agent_with_hitl = create_agent(
    model=model,
    tools=[check_inbox, send_email],
    middleware=[human_in_loop_middleware],
    checkpointer=InMemorySaver(),
    system_prompt="你是一个邮件助手",
)

config: RunnableConfig = {"configurable": {"thread_id": "1"}}

# response = agent_with_hitl.invoke(
#     {"messages": [HumanMessage("帮我查看邮件")]}, config=config
# )

# for message in response["messages"]:
#     message.pretty_print()

# 让Agent回复邮件
response = agent_with_hitl.invoke(
    {"messages": [HumanMessage("帮我回复Jane, 很高兴她能来, 问问她具体见面时间")]},
    config=config,  # 注意使用同一个config, 也就是thread_id
)

# print(response)
print(response["__interrupt__"][0].value)  # 打印人工确认的提示信息
```

如果用户拒绝Agent调用工具, 我们需要再次调用Agent, 并通过Command来告知Agent用户选择了reject, 并且告知拒绝原因.

```py
# 拒绝
from langgraph.types import Command

response = agent_with_hitl.invoke(
    Command(
        resume={
            "decisions": [
                {
                    "type": "reject",            # 人工确认的决定, 是reject
                    "message": "语气太书面了, Jane是我的女朋友！" # 请求被拒绝的原因
                }
            ]
        }
    ),
    config=config  # 相同的thread_id以恢复暂停的对话
)

for message in response['messages']:
    message.pretty_print()
```

如果用户同意:

```py
from langgraph.types import Command

response = agent_with_hitl.invoke(
    Command(
        resume={"decisions": [{"type": "approve"}]}
    ),
    config=config  # 相同的thread_id以恢复暂停的对话
)

for message in response['messages']:
    message.pretty_print()
```

### 4.2.2 Custom middleware

根据hook的种类, 中间件可以分为两类:

- `Node-style hooks`: 在具体某个节点执行的中间件, 包含:
  - `before_agent`
  - `before_model`
  - `after_model`
  - `after_agent`
- `Wrap-style hooks`: 环绕model或tool调用的中间件, 包括:
  - `wrap_model_call`
  - `wrap_tool_call`

为了便于开发中间件, LangChain为每一种hook都提供了装饰器, 我们只要定义函数并使用装饰器标记即可快速开发中间件.

#### 4.2.2.1 node-style hooks

```py
"""
实现模型调用计数功能
"""

import os

from langchain.agents import AgentState, create_agent
from langchain.agents.middleware import after_model
from langchain.chat_models import init_chat_model
from langchain.messages import HumanMessage
from langchain_core.runnables import RunnableConfig
from langgraph.checkpoint.memory import InMemorySaver
from langgraph.runtime import Runtime


# 1.定义自定义state, 记录模型调用次数
class CustomState(AgentState):
    """扩展Agent状态, 添加自定义字段"""

    model_call_count: int  # 模型调用次数


# 2.定义中间件
@after_model(state_schema=CustomState)
def increment_counter(state: CustomState, runtime: Runtime):

    # 读取State中的count值
    current_count = state.get("model_call_count", 0)
    # 返回dict, 其中的key/value是要更新的State值
    return {"model_call_count": current_count + 1}


# 通过 OpenAI 兼容协议接入 MiniMax, 实际接口地址和密钥来自环境变量.
model = init_chat_model(
    "minimax-m3",
    model_provider="openai",
    api_key=os.environ["API_KEY"],
    base_url=os.environ["BASE_URL"],
)


# 创建智能体, 设置middleware
agent = create_agent(
    model=model, middleware=[increment_counter], checkpointer=InMemorySaver()
)
config: RunnableConfig = {"configurable": {"thread_id": "1"}}

# 调用智能体
response = agent.invoke(
    {
        "messages": [HumanMessage("你好")],
    },
    config,
)

print(response)
```

然后再调用一次, 就得到: `'model_call_count': 2`

```py
response = agent.invoke(
    {
        "messages": [HumanMessage("讲个笑话")],
    },
    config,
)

print(response)
```

#### 4.2.2.2 wrap-style hooks

```py
"""
定义一个可以在调用模型时失败重试的中间件, 最大重试次数为3次.
"""
import os
from collections.abc import Callable

from langchain.agents import create_agent
from langchain.agents.middleware import (
    ModelRequest,
    ModelResponse,
    wrap_model_call,
)
from langchain.chat_models import init_chat_model
from langchain.messages import HumanMessage
from langchain_core.runnables import RunnableConfig

# 通过 OpenAI 兼容协议接入 MiniMax, 实际接口地址和密钥来自环境变量.
model = init_chat_model(
    "minimax-m3",
    model_provider="openai",
    api_key=os.environ["API_KEY"],
    base_url=os.environ["BASE_URL"],
)


# 环绕
@wrap_model_call
def retry_model(
    request: ModelRequest,  # 失败了需要再次调用 所以需要传入
    handler: Callable[[ModelRequest], ModelResponse],
) -> ModelResponse:
    for attempt in range(3):
        try:
            return handler(request)  # 这一步就是调用模型
        except Exception as e:
            print(f"Retry {attempt + 1}/3 after error: {e}")
            if attempt == 2:
                raise
    raise RuntimeError("重试结束但未获得模型响应")


agent = create_agent(model=model, middleware=[retry_model])


config: RunnableConfig = {"configurable": {"thread_id": "1"}}

# 调用智能体, 并初始化state
response = agent.invoke(
    {"messages": [HumanMessage("Hello")]},
    config,
)

print(response)
```

### 4.2.2.3 使用类定义middleware

对于需要同时用到多个hooks的更复杂的中间件逻辑, 我们还可以使用`自定义类`继承`AgentMiddleware`的方式来创建中间件.
例如, 一个用来记录日志的中间件, 要在模型调用、工具调用前后记录日志:

```py
from langchain.agents.middleware import AgentMiddleware
from langchain.agents.middleware.types import ModelCallResult, ToolCallRequest
from langchain.tools import tool
from langchain_core.messages import AIMessage, BaseMessage, HumanMessage, ToolMessage
from langgraph.types import Command


class LoggingMiddleware(AgentMiddleware):
    def wrap_model_call(
        self,
        request: ModelRequest,
        handler: Callable[[ModelRequest], ModelResponse],
    ) -> ModelCallResult:
        try:
            print(
                f"\n=======About to call model with {len(request.messages)} messages======="
            )
            return handler(request)
        except Exception as e:  # noqa: BLE001
            print(f"\n=======[错误]: {e!s}=======")
            return AIMessage("调用模型失败, 请重试~")

    def wrap_tool_call(
        self,
        request: ToolCallRequest,
        handler: Callable[[ToolCallRequest], ToolMessage | Command],
    ) -> ToolMessage | Command:
        print(f"\n=======调用工具: {request.tool_call['name']}=======")
        print(f"\n=======参数: {request.tool_call['args']}=======")
        try:
            result = handler(request)
            print("\n=======工具调用成功！=======")
            return result
        except Exception as e:
            print(f"\n=======工具调用失败: {e}=======")
            raise


@tool
def get_weather(location: str):
    """查询指定城市的天气信息"""
    return f"Current weather in {location} is sunny, 25℃."

# 通过 OpenAI 兼容协议接入 MiniMax, 实际接口地址和密钥来自环境变量.
model = init_chat_model(
    "minimax-m3",
    model_provider="openai",
    api_key=os.environ["API_KEY"],
    base_url=os.environ["BASE_URL"],
)


agent = create_agent(
    model=model,
    middleware=[LoggingMiddleware()],
    tools=[get_weather],
)


for chunk, metadata in agent.stream(
    {"messages": [HumanMessage("杭州今天天气如何？")]},
    stream_mode="messages",
):
    if isinstance(chunk, BaseMessage) and chunk.content:
        print(chunk.content, end="", flush=True)
```

### 4.2.3 高级用法

中间件除了利用hook做基本的信息记录和判断, 还可以有一些高级的用法, 例如:

- `动态修改请求`: 可以拦截发送给模型的请求, 动态修改请求中使用的模型、工具、提示词等
- `条件跳转`: 在满足条件的情况下直接跳转到某个Agent执行的节点

#### 4.2.3.1 动态修改请求参数

关键点是利用`request.override()`来覆盖原本的request参数

```py
"""
动态开启和关闭思考模式
开启和关闭取决于用户的选择
用户在每次调用agent时选择开启还是关闭
我们定义中间件, 可以根据context中用户的选择来开启或关闭模型的思考模式
"""

from langchain.agents import create_agent
from langchain.agents.middleware import wrap_model_call
from pydantic.dataclasses import dataclass


# 定义一个context, 记录用户是否开启思考模式
@dataclass
class UserContext:
    thinking: bool = False


@wrap_model_call
def dynamic_model_settings(
    request: ModelRequest[UserContext],
    handler: Callable[[ModelRequest[UserContext]], ModelResponse],
) -> ModelResponse:

    # 获取上下文参数thinking, 是否开启思考模式
    thinking = request.runtime.context.thinking

    # 如果Thinking为True, 则开启思考模式, 否则关闭思考模式
    thinking_type = "enabled" if thinking else "disabled"
    model_settings = {"extra_body": {"thinking": {"type": thinking_type}}}

    # 覆盖request中的model参数
    modified_request = request.override(model_settings=model_settings)
    return handler(modified_request)


# 创建智能体, 设置middleware
agent = create_agent(
    model=model,
    middleware=[dynamic_model_settings],
    context_schema=UserContext,
)

# 调用智能体, 并初始化state
response = agent.invoke(
    {"messages": [HumanMessage("Hello")]},
    context=UserContext(thinking=False),  # 通过Context控制思考模式开关
)

print(response)
```

#### 4.2.3.2 条件跳转

在中间件使用`jump_to`指令可以跳过模型调用, 直接进入指定的Agent节点.

例如, 当用户未通过认证或者用户输入一些敏感词时, 我们可以直接跳过模型调用, 返回一个固定的提示信息.

```py
"""
我们设定一个模型限流的中间件, 当判断用户模型调用次数超过阈值, 直接禁止调用, 结束Agent运行.
"""
from typing import Any, NotRequired

from langchain.agents.middleware import (
    AgentMiddleware,
    AgentState,
    InputAgentState,
    hook_config,
)
from langgraph.checkpoint.memory import InMemorySaver
from langgraph.runtime import Runtime


# 1.定义自定义state, 记录模型调用次数
class CustomAgentState(AgentState):
    """扩展Agent状态, 添加自定义字段"""

    model_call_count: NotRequired[int]  # 记录模型调用次数


# 2.定义中间件
# 使用类继承 定义中间件
class ModelCallLimitMiddleware(AgentMiddleware[CustomAgentState]):
    def __init__(self, max_limit: int = 10):
        super().__init__()
        self.max_limit = max_limit  # 最大调用次数限制

    # after_model hook, 模型调用次数计数
    def after_model(
        # 传入state runtime
        self,
        state: CustomAgentState,
        runtime: Runtime,
    ) -> dict[str, Any] | None:
        current_count = state.get(
            "model_call_count", 0
        )  # 获取当前模型调用次数 取到就为model_call_count 取不到就是0
        return {"model_call_count": current_count + 1}  # 更新count

    # before_model hook, 校验模型调用次数是否超限
    @hook_config(can_jump_to=["end"])  # 由于需要做跳转（在条件成立的时候跳转）
    def before_model(
        self, state: CustomAgentState, runtime: Runtime
    ) -> dict[str, Any] | None:
        # 获取模型调用次数
        current_count = state.get("model_call_count", 0) + 1
        # 判断是否超限
        print(f"当前模型调用次数: {current_count}/{self.max_limit}")
        if current_count > self.max_limit:
            return {
                "jump_to": "end",  # 跳到end节点, 结束模型调用
                "messages": AIMessage(
                    f"模型调用次数超过最大限制: {self.max_limit}！"
                ),  # 返回给用户结果
            }
        return None


# 另一种定义方式
# @before_model(can_jump_to=["end"])
# def check_call_limit(
#     state: CustomAgentState, runtime: Runtime
# ) -> dict[str, Any] | None:
#     pass

model = init_chat_model(
    "minimax-m3",
    model_provider="openai",
    api_key=os.environ["API_KEY"],
    base_url=os.environ["BASE_URL"],
)

# 创建智能体, 设置middleware
agent = create_agent(
    model=model,
    # 构造函数中是可以传max_limit的
    middleware=[ModelCallLimitMiddleware(max_limit=2)],
    checkpointer=InMemorySaver(),
    state_schema=CustomAgentState,
)
config: RunnableConfig = {"configurable": {"thread_id": "1"}}


class CustomAgentInput(InputAgentState):
    model_call_count: NotRequired[int]


# 调用智能体, 并初始化state
response = agent.invoke(
    CustomAgentInput(
        messages=[HumanMessage("Hello")],
        model_call_count=2,
    ),
    config,
)

print(response)
```

### 4.3 MCP

`MCP (Model Context Protocol)` 是由 `Anthropic` 推出的开放标准, 用于便捷的将AI应用连接外部系统.

![MCP](https://files.seeusercontent.com/2026/12/02/kj0K/MCP.png)

| 概念           | 说明                                                               |
| -------------- | ------------------------------------------------------------------ |
| **MCP Server** | 提供 MCP 服务的应用, 可以是远程服务, 也可以是本地服务              |
| **MCP Client** | 连接到 MCP 服务器, 读取 MCP 信息（特别是 Tool 信息）, 供 Host 使用 |
| **MCP Host**   | 协调和管理多个 MCP Client 的应用, 比如 LangChain 的 Agent          |

`MCP Client` 与 `MCP Server`之间有两种通信协议:

- `stdio`
- `streamable_http`

![对比](https://files.seeusercontent.com/2026/12/02/5vcP/6b3fab42adc94963a04918948393c772.png)

#### 4.3.1 连接外部MCP服务

- [mcp.so](https://mcp.so/zh)
- [魔塔社区](https://modelscope.cn/mcp)

如何使用这些MCP服务? langchain提供好了`MCP Client`依赖库: `uv add langchain-mcp-adapters`, 然后就可以用LangChain对接MCP服务, 获取其提供的工具, 创建Agent.

##### 4.3.1.1 Time MCP

[Time](https://mcp.so/zh/servers/time)是一个提供时间和时区转换功能的MCP服务. 此服务使LLM能够获取当前时间信息, 并使用 `IANA` 时区名称执行时区转换, 同时具备自动检测系统时区的功能. (基于Stdio)

在LangChain中除了基本的服务器配置, 还必须设置一个transport参数, 指定MCP服务的通信方式, 有两个可选值:

- `stdio`
- `http`或者`streamable_http`

```py
# 1.加载环境变量
import os

from dotenv import load_dotenv
from langchain.agents import create_agent
from langchain.chat_models import init_chat_model
from langchain.messages import HumanMessage
from langchain_mcp_adapters.client import MultiServerMCPClient

load_dotenv()

# 2.初始化模型
model = init_chat_model(
    "minimax-m3",
    model_provider="openai",
    api_key=os.environ["API_KEY"],
    base_url=os.environ["BASE_URL"],
)

# 3.定义工具, 用MCP获取工具
# 3.1.定义mcp client
client = MultiServerMCPClient(
    {
        "time": {
            "transport": "stdio",  # 从网上复制后 在langchain中需要加一个这个
            "command": "uvx",
            "args": ["mcp-server-time", "--local-timezone=Asia/Shanghai"],
        }
    }
)

# 3.2.用client拉取tool
# 注意MultiServerMCPClient是异步的, 结果都是协程对象, 需要await
tools = await client.get_tools()


# 4.创建Agent, 绑定模型和工具
agent = create_agent(model=model, tools=tools)

# 5.由于MCP的Tool是异步的, 所以必须用ainvoke调用Agent, 是异步调用
response = await agent.ainvoke({"messages": [HumanMessage("现在是什么时间")]})
print(response)
```

#### 4.3.1.2 Kiwi MCP

`Kiwi Travel MCP` 将 [Kiwi.com](https://www.kiwi.com/) 的航班搜索功能直接引入到 AI 对话中. 支持单程/往返、灵活日期、多名乘客以及所有舱位等级. (基于Streamable http)

```py
from langchain.agents import create_agent
from langchain_core.messages import HumanMessage
from langchain_mcp_adapters.client import MultiServerMCPClient

# 连接Kiwi MCP服务器
client = MultiServerMCPClient(
    {
        "kiwi-com-flight-search": {
            "transport": "streamable_http",
            "url": "https://mcp.kiwi.com",
        }
    }
)

model = init_chat_model(
    "minimax-m3",
    model_provider="openai",
    api_key=os.environ["API_KEY"],
    base_url=os.environ["BASE_URL"],
)

# 注意MultiServerMCPClient是异步的, 结果都是协程对象, 需要await
tools = await client.get_tools()


agent = create_agent(
    model=model,
    tools=tools,
    system_prompt="You are a travel agent. Help user find best flights. No follow up questions. If the user uses Chinese, use zh-cn as the locale value.",
)

response = await agent.ainvoke(
    {"messages": [HumanMessage("查一下2026年11月23日晚上从宁波飞武汉的航班. ")]}
)

for message in response["messages"]:
    message.pretty_print()
```

#### 4.3.2 Custom MCP服务

自定义MCP最简单的方式就是使用`FastMCP`: `uv add fastmcp`.

::: tip 说明

说明: MCP server端不仅可以提供tool, 还可以提供resource、prompt, 但通常不太常用, 一般只需要提供tool即可.

:::

先定义一个MCP但是不要手动启动:

```py
"""
math_mcp_server.py
"""
from fastmcp import FastMCP

# 初始化mcp
mcp = FastMCP("Math")


# mcp tools
@mcp.tool()
def add(a: float, b: float) -> float:
    """Add two numbers"""
    return a + b


@mcp.tool()
def multiply(a: float, b: float) -> float:
    """Multiply two numbers"""
    return a * b


@mcp.tool
def square_root(x: float) -> float:
    """Calculate the square root of a number"""
    return x**0.5


# 启动mcp服务, 通信方式设置为stdio
if __name__ == "__main__":
    mcp.run(transport="stdio")
```

然后使用langchain MCP client去调用这个MCP:

```py
# custom_MCP

import os

from langchain.agents import create_agent
from langchain.chat_models import init_chat_model
from langchain_core.messages import HumanMessage
from langchain_mcp_adapters.client import MultiServerMCPClient

# 连接自定义MCP服务
client = MultiServerMCPClient(
    {
        "math": {
            "transport": "stdio",
            "command": "python",  # 命令
            "args": ["math_mcp_server.py"],  # 这里是脚本所在的路径, 此处是相对路径
        }
    }
)
# 获取工具
tools = await client.get_tools()

model = init_chat_model(
    "minimax-m3",
    model_provider="openai",
    api_key=os.environ["API_KEY"],
    base_url=os.environ["BASE_URL"],
)

# 创建agent
agent = create_agent(
    model=model,
    tools=tools,
    system_prompt="You are a helpful agent. You must use tools to answer math question.",
)

# 调用测试
response = await agent.ainvoke(
    {"messages": [HumanMessage("467和529的平方根之和是多少?")]}
)

for message in response["messages"]:
    message.pretty_print()
```

### 4.4 Multi Agent

`Multi Agent`, 即多智能体协作系统, 专门用来处理复杂的任务流程.

| 模式      | 分布式开发 |   并行化   | Multi-hop (子agent串行) | 直接用户交互 |
| --------- | :--------: | :--------: | :---------------------: | :----------: |
| Subagents | ⭐⭐⭐⭐⭐ | ⭐⭐⭐⭐⭐ |       ⭐⭐⭐⭐⭐        |      ⭐      |
| Handoffs  |     -      |     -      |       ⭐⭐⭐⭐⭐        |  ⭐⭐⭐⭐⭐  |
| Skills    | ⭐⭐⭐⭐⭐ |   ⭐⭐⭐   |       ⭐⭐⭐⭐⭐        |  ⭐⭐⭐⭐⭐  |
| Router    |   ⭐⭐⭐   | ⭐⭐⭐⭐⭐ |            -            |    ⭐⭐⭐    |

- `Subagents`: 子代理模式, 一个主Agent将多个子Agent作为Tool来协调使用. 所有请求都由主Agent处理, 决定何时以及如何调用每个子Agent. **注意: 子Agent结果会返回给主Agent而不是直接返回给用户**

![Subagents](https://files.seeusercontent.com/2026/12/02/9ffT/Subagent.png)

- `Handoffs`: 传递模型(**工作流**), 随着任务的执行改变state中的任务状态, 从而触发路由变更或者触发Agent的配置变更, 从而切换到其它Agent或者改变Agent的工具或系统提示(类似与一个新agent). 因此每个Agent都可以与用户交互, 处理用户请求并返回响应.

![Handoffs](https://files.seeusercontent.com/2026/12/02/8ndW/Handoffs.png)

- `Skills`: 技能模式, 只有1个Agent, 根据任务**按需**加载Skill或知识.

![Skills](https://files.seeusercontent.com/2026/12/02/c8Bx/Skills.png)

- `Router`: 路由模式, 1个负责**路由**的Agent**对用户请求进行分类**, 将请求导向给一个或多个专门的Agent. 最后再由一个Agent负责总结结果. (比如智能客服)

![Router](https://files.seeusercontent.com/2026/12/02/tGf4/Router.png)

#### 4.4.1 Subagents 实战（婚礼协调器）

用户与主 Agent `coordinator` 对话. 协调器负责收集婚礼信息, 把任务委派给三个子 Agent, 再汇总它们的结果.

| 协调器工具         | 委派对象   | 读取的状态字段               |
| ------------------ | ---------- | ---------------------------- |
| `search_flights`   | 旅行 Agent | `origin`、`destination`      |
| `search_venues`    | 场地 Agent | `destination`、`guest_count` |
| `suggest_playlist` | 歌单 Agent | `genre`                      |

```mermaid
flowchart LR
    A["用户消息"] --> B["协调器收集婚礼信息"]
    B --> C["update_state 写入状态"]
    C --> D["下一轮开放子 Agent 工具"]
    D --> E["协调器汇总婚礼方案"]
```

##### 4.4.1.1 定义和更新共享状态

`WeddingState` 保存出发地、目的地、宾客人数和婚礼风格. `total=False` 表示新增的四个字段可以在对话开始时缺省, 随用户提供信息再填入.

`update_state` 返回 `Command`, 由 LangGraph 把 `update` 中的内容写入状态. `ToolMessage` 携带本次工具调用的 `tool_call_id`, 方便协调器关联调用与结果.

```py
from langchain.agents import AgentState
from langchain.messages import ToolMessage
from langchain.tools import ToolRuntime, tool
from langgraph.types import Command


class WeddingState(AgentState, total=False):
    origin: str
    destination: str
    guest_count: str
    genre: str


@tool
def update_state(
    origin: str,
    destination: str,
    guest_count: str,
    genre: str,
    runtime: ToolRuntime,
) -> Command:
    """收集齐出发地、目的地、宾客人数和婚礼风格后, 保存婚礼信息. """
    return Command(
        update={
            "origin": origin,
            "destination": destination,
            "guest_count": guest_count,
            "genre": genre,
            "messages": [
                ToolMessage(
                    content="婚礼信息已保存. ",
                    tool_call_id=runtime.tool_call_id,
                )
            ],
        }
    )
```

这里的返回注解是 `-> Command`. `@tool` 会用函数的 docstring 作为提供给模型的工具说明. [LangChain 工具返回值](https://docs.langchain.com/oss/python/langchain/tools#return-a-command)

##### 4.4.1.2 为什么会出现 `KeyError`

调用 `coordinator.ainvoke()` 时, 初始输入只有 `messages`. 即使用户在消息里说了“上海”和“爵士”, 这些值也要经过 `update_state` 才会写入 `WeddingState`.

如果 `search_venues` 提前执行, `runtime.state["destination"]` 就会因缺少键而报 `KeyError: 'destination'`. 歌单工具提前读取 `runtime.state["genre"]` 也是同样的情况.

模型还可能在同一轮发出 `update_state` 和搜索工具调用. 这些工具可以并行执行, 搜索工具读取的是这一轮开始时的状态. **需要等状态更新生效, 再在下一轮委派搜索. ** [LangGraph 执行步骤](https://docs.langchain.com/oss/python/langgraph/graph-api)

##### 4.4.1.3 按状态开放工具

- `wrap_model_call` 在调用模型前检查四个字段. 信息缺失时只提供 `update_state`, 保存成功后的下一轮才开放三个搜索工具.
- `wrap_tool_call` 在执行工具前再次检查状态. 遇到提前发出的搜索调用, 就返回一条工具错误消息, 提示模型先保存信息.

协调器通过 `ainvoke()` 运行, 因此这两个中间件都使用 `async def`, 并通过 `await handler(request)` 继续执行. 下面沿用 Notebook 前面定义的 `model` 和三个子 Agent 包装工具. [LangChain 动态工具选择](https://docs.langchain.com/oss/python/langchain/tools#dynamic-tool-selection)

```py
from collections.abc import Awaitable, Callable, Mapping

from langchain.agents import create_agent
from langchain.agents.middleware import (
    ModelRequest,
    ModelResponse,
    ToolCallRequest,
    wrap_model_call,
    wrap_tool_call,
)

WEDDING_FIELDS = ("origin", "destination", "guest_count", "genre")


def has_wedding_details(state: Mapping[str, object]) -> bool:
    return all(state.get(field) for field in WEDDING_FIELDS)


@wrap_model_call
async def select_wedding_tools(
    request: ModelRequest,
    handler: Callable[[ModelRequest], Awaitable[ModelResponse]],
) -> ModelResponse:
    if not has_wedding_details(request.state):
        request = request.override(tools=[update_state])
    return await handler(request)


@wrap_tool_call
async def require_wedding_details(
    request: ToolCallRequest,
    handler: Callable[[ToolCallRequest], Awaitable[ToolMessage | Command]],
) -> ToolMessage | Command:
    if (
        request.tool is not None
        and request.tool.name != update_state.name
        and not has_wedding_details(request.state)
    ):
        return ToolMessage(
            content="请先调用 update_state 保存完整的婚礼信息, 收到成功回复后再搜索. ",
            tool_call_id=request.tool_call["id"],
            status="error",
        )
    return await handler(request)


coordinator = create_agent(
    model=model,
    tools=[search_flights, search_venues, suggest_playlist, update_state],
    state_schema=WeddingState,
    middleware=[select_wedding_tools, require_wedding_details],
    system_prompt="""
    你是婚礼协调员. 请从用户消息里收集出发地、目的地、宾客人数和婚礼风格.
    如果还有信息缺失, 请询问缺失的内容. 收集齐后调用 update_state 保存这些信息.
    收到保存成功的工具消息后, 再委派查找航班、搜索场地和策划播放列表的任务.
    收到子 Agent 的结果后, 为用户汇总婚礼方案.
    """,
)
```

##### 4.4.1.4 调用协调器

调用入口只传用户消息, 由协调器提取信息并写入状态. 调试时可以查看消息列表, 确认 `update_state` 的工具响应出现在搜索调用之前.

```py
from langchain.messages import HumanMessage

response = await coordinator.ainvoke(
    {
        "messages": [
            HumanMessage("我来自北京, 想在上海举办一场 100 人的婚礼, 爵士风格. ")
        ]
    }
)

for message in response["messages"]:
    message.pretty_print()
```

## 5. RAG

`RAG` (Retrieval-Augmented Generation), 就是**检索增强生成**的意思. 即通过检索加载额外的知识作为上下文信息来增强LLM的回答.

RAG主要解决LLM的两个问题:

- 知识局限性: 模型的回答都来自于训练数据, 对于完全未接触过的专业领域, 无法给出正确的答案 (幻觉)
- 时间局限性: 模型训练数据都来自于历史数据, 无法回答实时问题

### 5.1 向量检索

向量检索是一种判断文本语义相似度的方法, 分为两步:

- 利用向量模型根据**语义**将文本转为**向量**
- 通过计算**向量相似度**来判断语义相似度, 向量越相似就表示语义越接近

RAG, Retrieval-Augmented Generation, 关键词:

- 检索: 就是利用向量相似度检索知识片段
- 增强: 用检索到的知识片段增强模型, 减少幻觉
- 生成: 模型基于知识片段生成答案

### 5.2 RAG完整流程

- `离线阶段`: 负责构建知识库
  1. 知识加载: 读取各种来源的知识库数据, 解析、清洗数据, 形成文档（Documents）.
  2. 知识切分: 把清洗后的知识文档切分成一个个的知识片段（Chunks）
  3. 向量化: 利用向量模型将知识片段转为向量, 使得语义相近的文本在该向量空间中彼此邻近
  4. 存储向量: 像处理好的向量及对应的知识片段存入向量数据库
- `在线阶段`: 负责检索知识, 生成回答
  1. 问题向量化: 利用向量模型（必须与离线阶段同一个模型）将用户问题转为向量
  2. 知识召回: 在向量数据库中检索与问题向量最相似的文档的TopN
  3. 生成回答: 把检索到的知识片段与用户提问组织为新提示词, 发给大模型, 生成回答

::: warning 问题

1. RAG的离线阶段分为几个步骤, 作用是什么?
2. RAG的在线阶段分为几个步骤, 作用是什么?

:::

![RAG流程](https://files.seeusercontent.com/2026/12/02/lG7y/image-fae9043f-a3b7-4ca0-b409-2d.png)

### 5.3 文档加载

LangChain提供了丰富的文档加载器（Document Loaders）, 支持从各种来源加载文档, 例如:

- `Webpages`: 将网页内容加载为Document, 例如WebBaseLoader
- `PDFs`: 将PDF文件加载为Document, 例如PyPDF、OpenDataLoader PDF
- `CommonFiles`: 各种常见文件类型加载为Document, 例如TextLoader、CSVLoader
- `Social platforms`: 从社交媒体加载文档, 例如Twitter、Reddit
- `Messaging services`: 从消息平台加载文档, 例如Telegram、WhatsApp、Discord
- `Productivity tools`: 从常用的生产力工具中加载文档, 例如Figma、Github、Slack

[文档加载器](https://docs.langchain.com/oss/python/integrations/document_loaders#all-document-loaders)

#### 5.3.1 基础API介绍

LangChain为了简化RAG的开发, 为我们提供了大量组件

主要的组件包括:

- 离线阶段
  1. 知识加载: LangChain提供了`Document Loader`组件
  2. 知识切分: LangChain提供了`Text Splitter`组件
  3. 向量化: LangChain提供了`Embeddings`接口, 兼容各类向量模型
  4. 存储向量: LangChain提供了`VectorStore`接口, 兼容各类向量数据库
- 在线阶段: 负责检索知识, 生成回答
  1. 问题向量化: 同样基于`Embeddings`模型接口
  2. 知识召回: LangChain提供了`Retrievers`组件, 简化知识片段的检索操作
  3. 生成回答: 直接调用模型即可

#### 5.3.2 PyPDFLoader

过程: 加载把 `PDF` 页变成 `Document`, 切分再把页内正文变成检索用的小段.

```py
from pathlib import Path

from langchain_core.documents import Document
from langchain_text_splitters import RecursiveCharacterTextSplitter
from pypdf import PdfReader

pdf_path = Path(__file__).resolve().parents[1] / "resources" / "贵州茅台研报.pdf"
reader = PdfReader(pdf_path)
total_pages = len(reader.pages)

# 1. 加载 PDF, 每一页对应一个 Document
# PdfReader → extract_text() → Document
page_docs = [
    Document(
        page_content=page.extract_text() or "",
        metadata={
            "source": str(pdf_path),
            "page": index,
            "total_pages": total_pages,
        },
    )
    for index, page in enumerate(reader.pages)
]

# 2. 切分每页正文, 保留文件来源和页码
splitter = RecursiveCharacterTextSplitter(
    chunk_size=500,
    chunk_overlap=80,
    add_start_index=True,
    separators=["\n\n", "\n", ". ", "！", "？", "；", ", ", "、", " ", ""],
)
chunks = splitter.split_documents(page_docs)

print(f"PDF 页数: {len(page_docs)}")
print(f"文本块数量: {len(chunks)}")

if chunks:
    print("第一个文本块的元数据:", chunks[0].metadata)
    print("第一个文本块的预览:", chunks[0].page_content[:200])
```

#### 5.3.3 MinerU

Langchain默认的PyPDFLoader不好用, 使用更高级的PDF加载器.

- SDK : 原生SDK, 兼容性最好, 可以自由的处理MinerU解析好的markdown、images、json
- LangChain : 完美适配LangChain, 但解析PDF时只能得到markdown, 其它内容无法获取

##### 5.3.3.1 使用MinerU SDK

SDK的好处是不依赖于Langchain, 也支持各种语言.

安装: `uv add mineru-open-sdk`

```py
"""
使用需要登录获取token的模式
"""
import os

from dotenv import load_dotenv
from mineru import MinerU

load_dotenv()

# 创建客户端
client = MinerU(token=os.getenv("MINERU_TOKEN"))

## Flash（快速模式）
# 解析文件
result = client.flash_extract("./resources/sample.pdf")

# 获取markdown
print(result.markdown)


## Precision（精准模式）
# 解析文件
result = client.extract("./resources/sample.pdf")

# 获取markdown
print(result.markdown)

# 保存数据到本地
result.save_all("resources/output")


## OCR功能
# 解析文件, 支持各种自定义参数, 例如: ocr
result = client.extract("./resources/small_ocr.pdf", ocr=True)

# 获取markdown
print(result.markdown)
# 输出到本地
result.save_markdown("./resources/output/ocr.md")
```

```py
"""
使用免费模式
"""
import argparse
from pathlib import Path

from mineru import MinerU


def parse_markdown(
    source: str | Path,
    *,
    page_range: str | None = None,
    is_ocr: bool | None = None,
) -> str:
    """通过 MinerU Flash 将本地文件或远程文件 URL 解析为 Markdown. """
    with MinerU() as client:
        # flash_extract方法
        result = client.flash_extract(
            str(source),
            page_range=page_range,
            is_ocr=is_ocr,
        )

    if result.state == "failed":
        raise RuntimeError(f"MinerU 解析失败（{result.task_id}）: {result.error or result.err_code}")
    if not result.markdown:
        raise RuntimeError(f"MinerU 未返回 Markdown（{result.task_id}）")
    return result.markdown


def main() -> None:
    parser = argparse.ArgumentParser(description="通过 MinerU Flash 解析文档, 无需 Token")
    parser.add_argument("source", help="本地文件路径或可访问的 HTTP(S) URL")
    parser.add_argument("--pages", help="PDF 页码范围, 例如 1-10")
    parser.add_argument("--ocr", action="store_true", default=None, help="开启 PDF 的 OCR")
    args = parser.parse_args()

    print(parse_markdown(args.source, page_range=args.pages, is_ocr=args.ocr))


if __name__ == "__main__":
    main()
```

##### 5.3.3.2 使用Langchain MinerU (建议使用官方)

1. 安装依赖: `uv add langchain-mineru`
2. 将MinerU的API Token配置到你的`.env`文件, key必须是 `MINERU_TOKEN:`, 例如: `MINERU_TOKEN=xxxx`

```py
from langchain_mineru import MinerULoader

# 初始化客户端
loader = MinerULoader(
    source="./resources/贵州茅台研报.pdf",
    mode="flash" # 可选: flash 、 precision
)
# 解析文档, 返回值直接是LangChain的 Document集合
docs = loader.load()

print(docs[0].metadata) # 元数据
# print(docs[0].page_content) # 文档内容

# 写到本地看看
with open("./resources/output/r1.md", "w", encoding="utf-8") as f:
    f.write(docs[0].page_content)
```

对于OCR:

```py
from langchain_mineru import MinerULoader

# 初始化客户端
loader = MinerULoader(
    source="./resources/small_ocr.pdf",
    mode="precision",
    ocr= True
)
# 解析文档, 返回值直接是LangChain的 Document集合
docs = loader.load()

print(docs[0].metadata) # 元数据
print(docs[0].page_content) # 文档内容

# 写到本地看看
with open("./resources/output/r2.md", "w", encoding="utf-8") as f:
    f.write(docs[0].page_content)
```

### 5.4 文档切分

LLM的上下文窗口有限, 不能将加载的整个文档扔进去, 需要将文档切分成合适大小的`块（chunk）`.

#### 5.4.1 文档切分策略

- 检索精准度: 能精准找到与问题最相关的chunk（知识片段）
- 语义完整度: 检索到的chunk必须能覆盖回答用户问题的所有信息

而这两点是矛盾的, RAG是根据整个chunk的语义生成一个向量,

- chunk越大, 噪音越多, 语义越泛化, 检索精度就低；语义完整度越高
- chunk越小, 噪音越少, 语义越精准, 检索精度就高；语义完整度越低

总结:

- 太大: 包含过多无关信息, 检索精度下降
- 太小: 丢失上下文, 语义不完整

| 策略名称         | 核心原理                                                                | 优点                                    | 缺点                                               | 适用场景                                         |
| ---------------- | ----------------------------------------------------------------------- | --------------------------------------- | -------------------------------------------------- | ------------------------------------------------ |
| **语义切分**     | 用嵌入模型计算相邻句子相似度, 在低于阈值时切分, 识别主题转折点          | 最大限度保持语义连贯性, 分块质量高      | 计算成本高, 依赖嵌入模型精度                       | 对语义完整性要求极高的场景, 如学术论文、法律文件 |
| **固定长度切分** | 按预设字符数或 Token 数切分                                             | 实现简单, 速度快, 可预测                | 易在句子中间截断, 严重破坏语义完整性, 或出现超大块 | 日志、代码等结构不敏感文本；或作为性能基线       |
| **递归切分**     | 按优先级分隔符（如段落 `\n\n`、句子`. `）逐级递归切分, 直至满足大小要求 | 尊重文档结构, 语义完整性好, 能动态调整. | 对无标准分隔符的文本效果下降                       | **通用首选**, 适用于报告、文章等大多数规范文档   |
| **滑动窗口切分** | 固定窗口, 通过高重叠率（如 20%）滑动生成连续分块, 保留上下文            | 上下文连贯紧密, 避免信息断裂            | 冗余高, 存储和计算开销大                           | 可以与其他策略结合                               |
| **结构感知切分** | 利用文档元数据（如 Markdown/HTML 标题）识别逻辑区块进行切分             | 天然符合文档组织逻辑, 结构清晰准确      | 需要格式良好的文档, 灵活性受限                     | Markdown、网页等有清晰原生结构的文档             |

##### 5.4.1.1 TextSplitter接口

安装依赖: `uv add langchain-text-splitters`

```py
class TextSplitter(BaseDocumentTransformer, ABC):

    @abstractmethod
    def split_text(self, text: str) -> list[str]:
        """ Split text.
        Args:
            text: The text to split.

        Returns:
            A list of text chunks.
        """

    def split_documents(self, documents: Iterable[Document]) -> list[Document]:
        """Split documents.
        Args:
            documents: The documents to split.

        Returns:
            A list of split documents.
        """
        # ... 略
```

其中最常用的两个函数:

- `split_text`: 接收普通文本, 返回的是切分好的文本列表
- `split_documents`: 接收的是Document列表, 返回的是切分后的Document列表

因此, LangChain中大部分的切分器都实现了TextSplitter接口, 提供了这两个方法, `虽然切分规则不同, 但用法是大同小异`.

#### 5.4.2 固定长度切分（不推荐）

在LangChain需要用到`CharacterTextSplitter`这个类, 提供了两个实现:

- 字符长度
- token长度

按字符切分:

```py
# 准备一段较长的文本
doc = """
大型语言模型是近年来人工智能领域最令人瞩目的突破性技术之一. GPT-3、GPT-4、BERT、T5等模型的出现, 彻底改变了自然语言处理领域的研究范式.

这些模型基于深度学习架构, 通过在海量文本数据上进行预训练, 学习到了丰富的语言知识和世界知识.

检索增强生成是近年来兴起的一种重要技术范式, 它通过将大型语言模型与外部知识检索系统相结合, 有效解决了模型知识更新困难、事实性错误、缺乏专业领域知识等问题. 在这种范式中, 当用户提出一个问题时, 系统首先从外部知识库中检索相关的文档片段, 然后将这些片段与用户问题一起作为输入传递给大型语言模型进行答案生成. 这种方法不仅提高了模型回答的准确性, 还增强了模型的可解释性和可控性. 文本分割是构建检索增强生成系统的关键预处理步骤, 因为检索的对象通常是文本片段, 而分割的质量直接影响后续检索的精确度和召回率. 如果分割策略不合理, 会带来一系列严重的问题, 比如当分割过于粗粒度时检索到的内容可能包含大量无关信息, 当分割过于细粒度时则可能丢失关键的上下文信息.

LangChain提供了多种文本分割器实现. CharacterTextSplitter使用指定的单个分隔符对文本进行分割, 实现简单高效. RecursiveCharacterTextSplitter则持有一个分隔符优先级列表, 能够递归地尝试不同粒度的分隔符. 这个分割器因此在处理结构复杂、格式多样的文本时表现更佳, 也是LangChain官方推荐的默认分割器. 在实际的工程实践中, 选择合适的文本分割策略需要综合考虑文本本身的特征和下游任务的具体需求.

通过合理的实验设计和评估, 开发者可以找到最适合特定场景的分割策略.
"""

from langchain_text_splitters import CharacterTextSplitter

# 创建字符切分器
text_splitter = CharacterTextSplitter(
    separator="",        # 分隔符, 空就是任意位置都可分隔
    chunk_size=200,     # 每块最大200字符
    chunk_overlap=40,   # 块之间重叠40字符
)


# 切分文本
chunks = text_splitter.split_text(doc)

print(f"原始文本长度: {len(doc)} 字符")
print(f"切分为 {len(chunks)} 个块:\n")
for i, chunk in enumerate(chunks):
    print(f"--- Chunk {i+1} ({len(chunk)}字符) ---")
    print(chunk)
    print()
```

按token切分, 使用OpenAI开源的`tiktoken`计算token数量, 按token数量切分, 更精确地控制发送给LLM的token数:

```py
from langchain_text_splitters import CharacterTextSplitter

# 创建字符切分器
# 使用from_tiktoken_encoder, LangChain自带, 无需额外安装tiktoken
token_splitter = CharacterTextSplitter.from_tiktoken_encoder(
    encoding_name="cl100k_base",    # token分词器编码名
    chunk_size=200,                # 每块最多200 token
    chunk_overlap=40,              # 块之间重叠40 token
)

chunks = token_splitter.split_text(doc)

print(f"原始文本长度: {len(doc)} 字符")
print(f"切分为 {len(chunks)} 个块:\n")
for i, chunk in enumerate(chunks):
    print(f"--- Chunk {i+1} ({len(chunk)}字符) ---")
    print(chunk)
    print()
```

#### 5.4.3 递归字符切分

LangChain中提供了一个`RecursiveCharacterTextSplitter`类, 实现了递归字符切分.

这是LangChain推荐的通用文本切分器, 在不超过目标块大小的前提下, 尽可能保持段落和句子的完整性.

关键参数如下:

| 参数              | 作用                                                                                           | 默认值（通常情况）                |
| ----------------- | ---------------------------------------------------------------------------------------------- | --------------------------------- |
| `chunk_size`      | 目标块大小（以字符/token 计）. 分割器努力让每个块的文本长度不超过这个值                        | `4000`                            |
| `chunk_overlap`   | 块间重叠长度. 为了让块与块之间保留一些共同上下文, 避免在关键信息处被切断                       | `200`                             |
| `separators`      | 自定义分隔符优先级列表. 这是控制分割行为的核心, 可以根据文档格式（如代码、Markdown）调整顺序   | `["\n\n", "\n", ". ", ", ", " "]` |
| `length_function` | 长度计算函数. 决定用何种方式测量文本长度（例如 `len` 计算字符数, 或 `tiktoken` 计算 token 数） | `len`                             |

其切割流程如下:

1. 输入: 原始长文本 `T`, 目标块大小 `size`, 一个有序的字符列表 `separators` (例如: `["\n\n", "\n", ". ", " ", ""]`, 优先级从高到低)
2. 第一步（用最高级分隔符尝试）: 使用当前优先级最高的分隔符（例如段落分隔符 `\n\n`）尝试将 `T` 分割成若干块
3. 检查与判断:

- 遍历刚分割出的每一个块
- 如果这个块的长度小于等于 `chunk_size`, 则将其保留为一个最终的文本块
- 如果这个块的长度大于 `chunk_size`, 则不能接受它

4. 递归降级: 对于所有大于 `chunk_size` 的“超大块”, 放弃使用当前分隔符, 改用下一个优先级更低的分隔符（例如换行符` \n`）来对这个“超大块”再次进行分割
5. 重复: 重复第 3 步和第 4 步, 直到所有块都小于等于 `chunk_size`.
6. 最终手段: 如果尝试了所有分隔符, 仍然有块大于 chunk_size, 那么它会在最后一级分隔符（通常是空字符串 `""`, 即按字符切分）上, 强制将文本按 `chunk_size` 的长度进行硬截断

```py
from langchain_text_splitters import RecursiveCharacterTextSplitter

# 创建递归切分器
recursive_splitter = RecursiveCharacterTextSplitter(
    chunk_size=200,
    chunk_overlap=40,
    separators=["\n\n", "\n", ". "]  # 优先级从高到低
)

# 切分文档
chunks = recursive_splitter.split_text(doc)

print(f"切分为 {len(chunks)} 个块:\n")
for i, chunk in enumerate(chunks):
    print(f"--- Chunk {i+1} ({len(chunk)}字符) ---")
    print(chunk)
    print()
```

#### 5.4.4 结构感知切分

所谓**结构感知切分**, 就是利用文档元数据识别文档本身的逻辑区块进行切分

例如: markdown中的多级标题、JSON结构中的字段、Html中的标签等等.

LangChain都提供了对应不同文档类型的结构感知切分器, 例如:

- `MarkdownHeaderTextSplitter`
- `RecursiveJsonSplitter`
- `HTMLHeaderTextSplitter`
- `RecursiveCharacterTextSplitter.from_language()`

以markdown为例:

```py
from langchain_text_splitters import MarkdownHeaderTextSplitter

# 准备一段较长的文本
with open('./resources/xxx.md', 'r', encoding='utf-8') as f:
    doc = f.read()

# 切分依据, 这里是按照三级标题
headers_to_split_on = [
    ("#", "H1"),
    ("##", "H2"),
    ("###", "H3"),
]

# 创建切分器
markdown_splitter = MarkdownHeaderTextSplitter(
    headers_to_split_on,
    strip_headers=False # 正文是否去除文本中的标题 False不去除
)

# 切分文档, 接收str, 返回值是list[Document]
chunks = markdown_splitter.split_text(doc)

for chunk in chunks:
    print(chunk.model_dump_json(indent=2))
```

::: error 注意

- 由于`MarkdownHeaderTextSplitter并`未实现`TextSpliter`接口, 它与前面的切分器不一样, 只有一个split_text方法.
- `split_text`方法只接收字符串, 返回值一定是`list[Document]`.

:::

### 5.5 向量化 (Embeddings)

向量化([Embeddings](https://docs.langchain.com/oss/python/integrations/embeddings))是将文本转换为高维向量的过程. 语义相似的文本在向量空间中距离更近, 这是语义检索的基础.

#### 5.5.1 基础API

LangChain提供了向量化模型的统一接口`Embeddings`, 并且提供了向量化的两个核心方法.

```py
class Embeddings(ABC):
    """Interface for embedding models."""

    @abstractmethod
    def embed_documents(self, texts: list[str]) -> list[list[float]]:
        """Embed search docs.

        Args:
            texts: List of text to embed.

        Returns:
            List of embeddings.
        """

    @abstractmethod
    def embed_query(self, text: str) -> list[float]:
        """Embed query text.

        Args:
            text: Text to embed.

        Returns:
            Embedding.
        """
```

- `embed_query`: 问题向量化函数, 一次处理一个字符串 (用户问题)
  - 参数: 接收一个字符串（一个问题）
  - 返回值: 一个浮点数数组（多维向量）
- `embed_documents`: 是文档向量化函数, 一次处理多个字符串 (文档)
  - 参数: 接收一个字符串列表（一批文档片段）
  - 返回值: 一个浮点数数组的列表（多个多维向量）

#### 5.5.2 Ollama

1. 启动ollama
2. 安装部署模型: `ollama pull qwen3-embedding:0.6b`
3. 安装依赖: ` uv add langchain-ollama`

```py
from langchain_ollama import OllamaEmbeddings

# 创建Embedding模型
ollama_embeddings = OllamaEmbeddings(
    model="qwen3-embedding:0.6b",  # 模型
    dimensions=1024  # 可选: 减少维度以节省存储
)

# 向量化单条文本
text = "我爱学习"
vector = ollama_embeddings.embed_query(text)


# 批量向量化
texts = ["我爱学习", "我爱睡觉", "我爱吃饭"]
vectors = ollama_embeddings.embed_documents(texts)
print(f"\n批量向量化: {len(vectors)} 条, 维度: {len(vectors[0])}")


print('==============衡量相似度===============')
import numpy as np


def cosine_similarity(vec1, vec2):
    """余弦相似度函数"""
    dot = np.dot(vec1, vec2)
    return dot / (np.linalg.norm(vec1) * np.linalg.norm(vec2))

# 比较向量相似度
for i, v in enumerate(vectors):
    similarity = cosine_similarity(vector, v)
    print(f"{texts[i]}:", similarity)
```

#### 5.5.3 阿里云百炼

```py
import os
from math import hypot, sumprod

from dotenv import load_dotenv
# 使用langchain_openai的包
from langchain_openai import OpenAIEmbeddings

load_dotenv()

embeddings = OpenAIEmbeddings(
    model="text-embedding-v4",
    api_key=os.environ["DASHSCOPE_API_KEY"],
    base_url=os.environ["DASHSCOPE_BASE_URL"],
    check_embedding_ctx_length=False,  # 向百炼发送原始文本
    chunk_size=10,  # text-embedding-v4 每次请求最多接收 10 条文本
    model_kwargs={"encoding_format": "float"},
)

# 向量化单条文本, 返回 list[float]
text = "我爱上班"
vector = embeddings.embed_query(text)

print(f"文本: {text}")
print(f"向量维度: {len(vector)}")
print(f"向量前5维: {vector[:5]}")

# 批量向量化文档, 返回 list[list[float]]
texts = ["我要躺平", "我爱工作", "拒绝加班"]
vectors = embeddings.embed_documents(texts)

print(f"\n批量向量化: {len(vectors)} 条, 维度: {len(vectors[0])}")

# 相似度计算使用 Python 标准库
def cosine_similarity(vec1: list[float], vec2: list[float]) -> float:
    """计算两个向量的余弦相似度. """
    return sumprod(vec1, vec2) / (hypot(*vec1) * hypot(*vec2))

print("==============衡量相似度===============")
for candidate, candidate_vector in zip(texts, vectors, strict=True):
    similarity = cosine_similarity(vector, candidate_vector)
    print(f"{candidate}: {similarity:.4f}")
```

### 5.6 向量库

#### 5.6.1 VectorStore

在langchain中为了简化操作, 设计了VectorStore. 而VectorStore指的是: `向量模型` + `向量数据库`. (在VectorStore中实现向量化). LangChain支持多种向量数据库, 并提供了统一的接口`VectorStore`. 向量数据库用于存储和检索向量化后的文档.

| 向量库                | 特点               | 适用场景   |
| --------------------- | ------------------ | ---------- |
| `InMemoryVectorStore` | 内存存储, 零配置   | 测试学习   |
| `Chroma`              | 轻量级, 支持持久化 | 中小规模   |
| `FAISS`               | 高性能, 支持 GPU   | 大规模检索 |
| `Milvus`              | 高性能, 支持 GPU   | 大规模检索 |

#### 5.6.2 增 删 搜索文档

LangChain提供了统一的`VectorStore`接口, 使你可以用统一的方式调用任意向量库:

- `add_documents`: 添加文档到向量库（不用自己做文本向量化, 只要提供好向量模型即可）
- `delete`: 根据id删除某个文档
- `similarity_search`: 基于相似度检索与用户问题有关的文档

也就是说, LangChain的VectorStore把向量数据库与EmbeddingModel合并在一起了:

- 存储文档时, VectorStore会自动把文档转向量, 写入向量数据库
- 检索文档时, VectorStore会自动把用户问题转向量, 再去向量数据库搜索

```py
# 准备文档
import os

from dotenv import load_dotenv
from langchain_core.vectorstores import InMemoryVectorStore
from langchain_openai import OpenAIEmbeddings
from langchain_text_splitters import MarkdownHeaderTextSplitter
from pydantic import SecretStr

load_dotenv()

# =============1.准备文档================
with open("./../../resources/aaa.md", "r", encoding="utf-8") as f:
    doc = f.read()

# =============2.切分文档================
# 切分依据, 这里是按照三级标题
headers_to_split_on = [
    ("#", "h1"),
    ("##", "h2"),
    ("###", "h3"),
    ("###", "h4"),
]

# 创建切分器
markdown_splitter = MarkdownHeaderTextSplitter(
    headers_to_split_on,
    strip_headers=False,  # 在正文中是否去除标题, False, 不去除
)

# 切分文档, 返回的是 list[Document]
docs = markdown_splitter.split_text(doc)

for i, doc in enumerate(docs, start=1):
    doc.id = f"doc_{i}"

# 初始化VectorStore


# 1.初始化向量模型
aliyun_embeddings = OpenAIEmbeddings(
    model="qwen3.7-text-embedding-flash",
    api_key=SecretStr(os.environ["DASHSCOPE_API_KEY"]),
    base_url=os.environ["DASHSCOPE_BASE_URL"],
    check_embedding_ctx_length=False,  # 向百炼发送原始文本
    chunk_size=10,  # text-embedding-v4 每次请求最多接收 10 条文本
    model_kwargs={"encoding_format": "float"},
    dimensions=1024,
)

# 2.初始化向量数据库
vector_store = InMemoryVectorStore(embedding=aliyun_embeddings)

# 3. 添加/删除文档
# 保存文档到向量数据库
ids = vector_store.add_documents(docs)

print(ids)

# 删除旧文档
vector_store.delete(["doc_1", "doc_2"])


# 4. 相似度检索
# 用户问题
query = "Store是什么"
# 相似度检索, 返回值是list[Document]
results = vector_store.similarity_search(
    query=query,
    k=5, # k表示 默认最多返回 5 个与查询最相似的文档片段, 按相似度从高到低排列
)

# 打印结果
for doc in results:
    print(doc.model_dump_json(indent=2))

# 5. 带相似度得分的检索
# 相似度搜索并返回分数, 结果是list[tuple[Document, float]]
results = vector_store.similarity_search_with_score(
    query,
    k=5,
)

# 遍历结果
for doc, score in results:
    print(f"==========score: {score}=============")
    print(doc.model_dump_json(indent=2))
```

### 5.7 RAG检索

#### 5.7.1 RAG 架构

在Langchain中把向量模型和向量库进行合并和封装形成了`VectorStore`, 因此在RAG的离线和在线阶段都做了简化.

![简化流程](https://files.seeusercontent.com/2026/12/02/oWz6/382e86c762e84c59807deaa9178d9c9c.png)

RAG就是在调用模型之前做了增强(用户提问 -> `知识检索` -> `增强提示词` -> 调用模型)

| 架构          | 介绍                                       | 可控性 | 拓展性 | 延迟     | 场景                           |
| ------------- | ------------------------------------------ | ------ | ------ | -------- | ------------------------------ |
| `2-Step RAG`  | 每次调用模型前都做知识检索, 流程简单、可控 | High   | Low    | Fast     | FAQs、文档问答机器人           |
| `Agentic RAG` | 由 LLM 来思考何时进行知识检索              | Low    | High   | Variable | 绑定了很多工具的研究助手       |
| `Hybrid`      | 结合两种方式的特点, 并加入答案验证环节     | Medium | Medium | Variable | 对回答质量要求非常高的特殊领域 |

#### 5.7.2 2-Step RAG

![2-Step RAG](https://files.seeusercontent.com/2026/12/02/1Adi/2-Step-RAG.png)

把RAG的流程固化为两步:

1. `Retrieve`: 检索知识库, 返回知识片段
2. `Generate`: 增强生成, 基于知识片段增强Prompt和用户问题, 调用模型生成答案

简单来说: **就是每次发送请求给LLM之前, 都修改提示词, 拼接检索到的知识片段**

在LangChain中, 提供了一个`@dynamic_prompt` (使用`before_model`钩子)装饰器, 用来实现动态修改提示词

```py
import os

from dotenv import load_dotenv
from langchain.agents import create_agent
from langchain.agents.middleware import ModelRequest, dynamic_prompt
from langchain.chat_models import init_chat_model
from langchain_core.vectorstores import InMemoryVectorStore
from langchain_openai import OpenAIEmbeddings
from langchain_text_splitters import MarkdownHeaderTextSplitter
from pydantic import SecretStr

load_dotenv()

# 准备一段较长的文本
with open("./../resources/aaa.md", "r", encoding="utf-8") as f:
    doc = f.read()

# 切分依据, 这里是按照5级标题
headers_to_split_on = [
    ("#", "H1"),
    ("##", "H2"),
    ("###", "H3"),
    ("####", "H4"),
    ("#####", "H5"),
]

# 创建切分器
markdown_splitter = MarkdownHeaderTextSplitter(
    headers_to_split_on,
    strip_headers=False,  # 正文是否去除文本中的标题 False不去除
)

# 切分文档, 接收str, 返回值是list[Document]
documents = markdown_splitter.split_text(doc)

# 加id
for i, document in enumerate(documents, start=1):
    document.id = f"doc_{i}"

# 初始化VectorStore
# 1. 初始化向量模型
aliyun_embeddings = OpenAIEmbeddings(
    model="qwen3.7-text-embedding-flash",
    api_key=SecretStr(os.environ["DASHSCOPE_API_KEY"]),
    base_url=os.environ["DASHSCOPE_BASE_URL"],
    check_embedding_ctx_length=False,  # 向百炼发送原始文本
    chunk_size=10,  # text-embedding-v4 每次请求最多接收 10 条文本
    model_kwargs={"encoding_format": "float"},
    dimensions=1024,
)

# 2. 初始化向量数据库
vector_store = InMemoryVectorStore(embedding=aliyun_embeddings)
vector_store.add_documents(documents) # 写入向量库


# 3. 定义动态提示词中间件
@dynamic_prompt
def rag_prompt(request: ModelRequest):
    # 3.1 拿到用户问题, 也就是消息列表中的最后一条消息
    print("================User Message================")
    user_input = request.state["messages"][-1].text
    print(user_input, "\n")

    # 3.2 检索知识片段, list[Document], 拼接为字符串
    docs = vector_store.similarity_search(user_input, k=2)
    context = "\n\n".join(doc.page_content for doc in docs)
    print("=============== Context ====================")
    print(context, "\n")

    # 3.3 拼接新系统提示词
    return f"""
    你是一个考试专家, 你根据上下文回答用户问题, 不能自己编造答案. 答案要简短, 直接引用原文.
    Context: {context}
    """

# 4. 初始化模型
model = init_chat_model(
    "minimax-m3",
    model_provider="openai",
    api_key=os.environ["API_KEY"],
    base_url=os.environ["BASE_URL"],
)

# 2.定义Agent
agent = create_agent(
    model,
    middleware=[rag_prompt],
)


from langchain.messages import HumanMessage

# 测试
response = agent.invoke({"messages": [HumanMessage("Langchain中Store和state的区别")]})
print("==============AI Message================")
print(response["messages"][-1].text)
```

这个架构有优势: 简单, 速度快. 但是这个有弊端, 比如用户打招呼, 依然会上下文搜索.

#### 5.7.3 Agentic RAG

![Agentic RAG流程](https://files.seeusercontent.com/2026/12/02/zH9p/image-copy.png)

![Agentic](https://files.seeusercontent.com/2026/12/02/b0iT/agentic.png)

```py
import os

from dotenv import load_dotenv
from langchain.agents import create_agent
from langchain.chat_models import init_chat_model
from langchain_core.vectorstores import InMemoryVectorStore
from langchain_openai import OpenAIEmbeddings
from langchain_text_splitters import MarkdownHeaderTextSplitter
from pydantic import SecretStr

load_dotenv()

# 准备一段较长的文本
with open("./../resources/aaa.md", "r", encoding="utf-8") as f:
    doc = f.read()

# 切分依据, 这里是按照5级标题
headers_to_split_on = [
    ("#", "H1"),
    ("##", "H2"),
    ("###", "H3"),
    ("####", "H4"),
    ("#####", "H5"),
]

# 1. 创建切分器
markdown_splitter = MarkdownHeaderTextSplitter(
    headers_to_split_on,
    strip_headers=False,  # 正文是否去除文本中的标题 False不去除
)

# 1.1 切分文档, 接收str, 返回值是list[Document]
documents = markdown_splitter.split_text(doc)

# 1.2 加id
for i, document in enumerate(documents, start=1):
    document.id = f"doc_{i}"

# 2初始化VectorStore
# 2.1 初始化向量模型
aliyun_embeddings = OpenAIEmbeddings(
    model="qwen3.7-text-embedding-flash",
    api_key=SecretStr(os.environ["DASHSCOPE_API_KEY"]),
    base_url=os.environ["DASHSCOPE_BASE_URL"],
    check_embedding_ctx_length=False,  # 向百炼发送原始文本
    chunk_size=10,  # text-embedding-v4 每次请求最多接收 10 条文本
    model_kwargs={"encoding_format": "float"},
    dimensions=1024,
)

# 2.2 初始化向量数据库
vector_store = InMemoryVectorStore(embedding=aliyun_embeddings)
vector_store.add_documents(documents)

# 3 初始化模型
model = init_chat_model(
    "minimax-m3",
    model_provider="openai",
    api_key=os.environ["API_KEY"],
    base_url=os.environ["BASE_URL"],
)

# ================Agentic RAG===================
# 加载环境变量
from langchain.chat_models import init_chat_model
from langchain_core.tools import tool

load_dotenv()


# Agentic RAG只需要把这两个步骤封装成一个工具即可
@tool
def retrieve_docs(query: str):
    """检索知识库, 获取与用户提问相关的知识片段"""

    # 1. 知识库检索
    documents = vector_store.similarity_search(query)

    # 2. 上下文增强
    context = "\n".join([doc.page_content for doc in documents])

    return context


# 4.定义Agent, 绑定model和Tool
agent = create_agent(
    model,
    tools=[retrieve_docs],
    system_prompt="你是一个AI专家, 回答与AI相关问题时, 必须调用工具检索文档, 根据文档回答用户的问题, 不能自己编造答案. 答案要简短, 直接引用原文. ",
)

# 测试
from langchain_core.messages import HumanMessage

response = agent.invoke(
    {
        "messages": [
            HumanMessage(
                "vector_store.similarity_search(query, k=2)这里的k=2是什么意思？"
            )
        ]
    }
)
for message in response["messages"]:
    message.pretty_print()
```

### 5.8 Milvus

#### 5.8.1 安装配置

[官方文档安装教程](https://milvus.io/docs/zh/install_standalone-docker.md)

#### 5.8.2 基本概念

Milvus是向量数据库, 和Mysql这种关系性数据库类似.

##### 5.8.2.1 Collection Field Entity

| Milvus     | MySQL  | 含义                                     |
| ---------- | ------ | ---------------------------------------- |
| Collection | Table  | 一组结构相同的数据集合                   |
| Field      | Column | 描述数据的某个属性, 例如标题、文本、向量 |
| Entity     | Row    | Collection 中的一条完整数据              |

![向量数据表](https://files.seeusercontent.com/2026/12/02/i7Rx/416edac.png)

##### 5.8.2.2 Schema

MySQL中需要定义表结构, Milvus中也需要定义Collection结构. 在Milvus中Collection结构是由`Schema`来控制的. `Schema` 用来定义 Collection 中包含哪些 Field, 以及每个 Field 的名称、数据类型和相关属性.

| 适用场景 | 属性           | 说明                       |
| -------- | -------------- | -------------------------- |
| 通用     | `field_name`   | 字段名称                   |
| 通用     | `datatype`     | 字段的数据类型             |
| 通用     | `description`  | 字段说明                   |
| 主键     | `is_primary`   | 是否为主键                 |
| 主键     | `auto_id`      | 是否由 Milvus 自动生成主键 |
| 字符串   | `max_length`   | 字符串字段的最大长度       |
| 向量     | `dim`          | 向量的维度                 |
| 数组     | `element_type` | 数组中元素的数据类型       |
| 数组     | `max_capacity` | 数组最多可以保存的元素数量 |

数据类型:

- `VARCHAR`: 字符串
- `INT32`: 数字
- `INT64`: 数字
- `ARRAY`: 数组, 元素任意
- `FLOAT_VECTOR`: 稠密向量
- `SPARSE_FLOAT_VECTOR`: 稀疏向量

![alt text](https://files.seeusercontent.com/2026/12/02/ox6G/example.png)

##### 5.8.2.3 Index

```markdown
| 数据类型             | 常见索引                        | 用途                       |
| -------------------- | ------------------------------- | -------------------------- |
| 稠密向量             | `AUTOINDEX`、`HNSW`、`IVF_FLAT` | 加速向量相似度检索         |
| 稀疏向量             | `SPARSE_INVERTED_INDEX`         | 加速稀疏向量检索           |
| 标量字段（普通字段） | `INVERTED`、`BITMAP`            | 条件过滤, 缩减向量检索范围 |
```

#### 5.8.3 稠密向量和稀疏向量 (Dense and Sparse)

**稠密向量**: 大多数维度都有非零数值的向量, 用多维向量表示文本语义, 适用于`语义检索`.

稠密向量擅长理解语义, 但在产品名称、疾病名称、条款编号等需要精确匹配的场景中不一定稳定. 特别是一些专业词汇, 一字之差意思就完全不同.

**稀疏向量**: 大多数维度都是零的向量, 非零位置表示关键词权重, 适用于`关键词匹配检索`.

::: tip 词表

词表: 可以理解为词语与索引位置的对照表. 一个词表通常有几万到几十万词语, 每个词语都有一个固定索引位置.

:::

文档转为稀疏向量就是: `把文档中出现的重要词语在词表对应位置上给权重值, 其他位置则是 0`.

:::tip 说明

稀疏向量的词条权重有两种获取方式:

- `统计式`: `BM25`算法、`TF/IDF`算法等都是基于词频统计的稀疏检索算法, 需要的计算资源较少, 速度快
- `学习式`: `BGE-M3`、`SPLADE`, 是基于神经网络模型训练实现稀疏检索, 需要的计算资源多（GPU）, 速度慢, 但理解能力会更强（带有一定的语义分析）

官方文档: https://milvus.io/docs/zh/v2.6.x/sparse_vector.md

:::

#### 5.8.4 基本操作

安装依赖: `uv add pymilvus`

```py
from langchain_text_splitters import MarkdownHeaderTextSplitter


# 准备文档函数
def prepare_docs():
    # =============1.准备文档================
    with open("./../resources/aaa.md", "r", encoding="utf-8") as f:
        doc = f.read()

    # =============2.切分文档================
    # 切分依据, 这里是按照三级标题
    headers_to_split_on = [
        ("#", "h1"),
        ("##", "h2"),
        ("###", "h3"),
    ]

    # 创建切分器
    markdown_splitter = MarkdownHeaderTextSplitter(
        headers_to_split_on,
        strip_headers=False,  # 在正文中是否去除标题, False, 不去除
    )

    # 切分文档, 返回的是 list[Document]
    docs = markdown_splitter.split_text(doc)

    return docs


docs = prepare_docs()


import os

from dotenv import load_dotenv
from langchain_openai import OpenAIEmbeddings
from pydantic import SecretStr

load_dotenv()

embeddings = OpenAIEmbeddings(
    model="qwen3.7-text-embedding-flash",
    api_key=SecretStr(os.environ["DASHSCOPE_API_KEY"]),
    base_url=os.environ["DASHSCOPE_BASE_URL"],
    check_embedding_ctx_length=False,  # 向百炼发送原始文本
    chunk_size=10,  # text-embedding-v4 每次请求最多接收 10 条文本
    model_kwargs={"encoding_format": "float"},
    dimensions=1024,
)
```

前置条件准备好, 开始创建表

#### 5.8.5 Collection

使用Milvus的客户端创建一个Collection的操作分为3步:

- 定义`Schema`, 也就是`Field约束`
- 定义`Index`, 也就是添加`索引`
- 创建`Collection`, 调用`client.create_collection`, 传入
  - `collection_name`: collection名称
  - `schema`: 前面定义的schema信息
  - `index_params`: 前面定义的index信息

比如现在的文档结构是这样的:

```json
{
  "id": 1,
  "metadata": {
    "h1": "第一章 教育概述",
    "h2": "第一节 中外教育家及其教育思想",
    "h3": "（一）教育学萌芽时期代表作"
  },
  "page_content": "# 第一章 教育概述  \n## 第一节 中外教育家及其教育思想  \n### （一）教育学萌芽时期代表作  \n国内: 《学记》, 世界最早, 成文于战国末期, 作者是乐正克.   \n国外: 昆体良《雄辩术原理》/《论演说家的教育》. ",
  "type": "Document"
}
```

向Collection中存入的数据结构应该是这样的:

```py
{
    "id": 1,
    "h2": "存h2的内容作为示例", # 可以增加h3 h4等等
    "content": "存page_content, 也就是文档内容",
    # 多了两个向量
    "dense": [0.1, ...], # 存稠密向量, 也就是浮点数数组, 值根据content用向量模型生成
    "sparse": [0.2, ...] # 存稀疏向量, 也就是浮点数数组, 值根据content用BM25生成
}
```

##### 5.8.5.1 使用GUI进行配置

使用MilvusGUI: 访问`http://192.168.150.101:3000`即可查看到控制台.

1. 可以启用稀疏向量检索
2. Milvus提供了函数可以自动实现文本转向量, 可以用于直接转为稠密向量(Text Embedding)和稀疏向量(BM25)
3. 在部署Milvus时需要提前把向量模型的api_key配置好

##### 5.8.4.2 使用SDK进行配置

```py
# Collection操作
from pymilvus import MilvusClient

# 初始化客户端
client = MilvusClient(uri="http://192.168.1.1:19530")

# Collection名称
collection_name = "collection_A"


# 创建collection
from pymilvus import DataType, Function, FunctionType


def create_collection():
    """
    1. schema
    """
    # 创建schema约束
    schema = client.create_schema(
        auto_id=False,  # 不自动生成id
        enable_dynamic_field=False,  # 是否允许动态字段
    )

    # 1.1.主键字段
    schema.add_field(field_name="id", datatype=DataType.INT64, is_primary=True)
    # 1.2.稠密向量字段
    schema.add_field(field_name="dense", datatype=DataType.FLOAT_VECTOR, dim=1024)
    # 1.3.稀疏向量字段
    schema.add_field(field_name="sparse", datatype=DataType.SPARSE_FLOAT_VECTOR)
    # 1.4.普通元数据字段, 用来做数据过滤
    schema.add_field(field_name="h2", datatype=DataType.VARCHAR, max_length=128)
    # 1.5.原始文档内容, 需要被向量化
    schema.add_field(
        field_name="content",
        datatype=DataType.VARCHAR,
        max_length=2048,
        enable_analyzer=True,  # 允许对该字段分词, 转BM25稀疏向量
        analyzer_params={"type": "chinese"},  # 指定分词方式, 这里选择中文分词
    )

    # 1.6.添加BM25函数, 可以自动把原始文档转BM25向量存储
    bm25_function = Function(
        name="text_bm25_emb",  # Function name
        function_type=FunctionType.BM25,  # Set to `BM25`
        input_field_names=["content"],  # 包含原始文档数据的字段的名称
        output_field_names=["sparse"],  # 稀疏向量字段的名称
    )
    schema.add_function(bm25_function)

    # 1.7.添加Embedding函数, 可以自动把原始文档转稠密向量存储
    text_embedding_function = Function(
        name="dense",  # Embedding函数的名称
        function_type=FunctionType.TEXTEMBEDDING,  # 函数类型, 选择embedding function
        input_field_names=["content"],  # 用来转稠密向量的原始文本字段的名称
        output_field_names=["dense"],  # 存储稠密向量字段的名称
        params={  # 向量模型提供者的相关参数
            "provider": "openai",  # 模型提供者名称
            "model_name": "embedding-v3",  # 向量模型名称
            "dim": "1024",  # 其它可选字段: 例如向量维度
        },
    )
    # 将配置好的Embedding函数添加到现有的Schema中
    schema.add_function(text_embedding_function)

    """
    2.索引
    """
    index_params = client.prepare_index_params()
    # 2.1.稠密向量索引
    index_params.add_index(
        field_name="dense",  # 字段名
        index_type="AUTOINDEX",  # 稠密向量索引方式
        metric_type="COSINE",  # 相似度计算方式, COSINE、IP
    )
    # 2.2.稀疏向量索引
    index_params.add_index(
        field_name="sparse",  # 字段名
        index_type="SPARSE_INVERTED_INDEX",  # 稀疏向量, 采用倒排索引
        metric_type="BM25",  # 相似度计算方式, 支持 BM25、IP
    )
    # 2.3.普通字段索引
    index_params.add_index(field_name="h2", index_type="AUTOINDEX")

    """
    3.创建collection
    """
    client.create_collection(
        collection_name=collection_name, schema=schema, index_params=index_params
    )


create_collection()
```

::: tip 说明

有关向量字段, 我们不是手动把原始文档内容`content`转为稀疏向量, 而是配置了Milvus内置的`bm25_function`和`embedding_function`, 其关键配置是:

- `input_field_names`: 输入字段, 就是原始文档字段, 本例中是`content`
- `output_field_names`: 输出字段, 就是保存稀疏或稠密向量的字段, 本例中是`sparse`和`dense`

将来, Milvus会在存储阶段和检索阶段自动帮我们生成稀疏向量和稠密向量:

- 存储文档时:
  - `bm25_function`会自动根据`content`内容生成稀疏向量, 存入`sparse`字段中
  - `embedding_function`会自动根据`content`内容生成稠密向量, 存入`dense`字段中
- 检索文档时:
  - `bm25_function`会自动根据用户问题生成稀疏向量, 作为检索条件
  - `embedding_function`会自动根据用户问题生成稠密向量, 作为检索条件

但需要特别注意的是, `input_field_names`指定的字段必须配置两个参数:

- `enable_analyzer=True`: 允许对该字段分词, 转BM25稀疏向量
- `analyzer_params={"type": "chinese"}`: 指定分词方式, 这里选择中文分词

:::

```py
# 查看Collection
res = client.list_collections()

print(res)  # ['my_collection_1']

# 删除Collection
client.drop_collection(collection_name=collection_name)
```

::: danger

重点: 是如何根据业务去分析对应的Collection的结构

:::

#### 5.8.6 Entity

Entity有三种常见操作:

- `insert`: 新增Entity, Entity格式为dict, 可以是单个, 也可以是list
- `upsert`: 新增或更新, 原理是先根据id删除旧的, 再填入新的, 如果id不存在则等同于新增
- `delete`: 删除, 可以根据filter条件（非向量字段）删除、根据id删除

##### 5.8.6.1 insert

稠密和稀疏向量可以由创建Collection时定义的`bm25_function`和`embedding_function`来生成, 无需处理, 因此写入的数据是这种格式即可.

```py
{
    "id": 1,
    "h2": "存h2的内容作为示例",
    "content": "存page_content, 也就是文档内容",
}
```

::: tip 注意

如果希望用本地模型生成稠密向量和稀疏向量, 就需要手动把文档转向量. 例如, 用ollama_embeddings生成稠密向量:
`vectors = embeddings.embed_documents([doc.page_content for doc in docs])`

:::

```py
"""
milvus接收的是dict, 所以先做数据转换
把 docs 里的每个 LangChain Document 转成一个字典, 最后得到一个列表 data, 可以用来批量写入数据库
用普通 for 循环写, 等价于:

data = []

for i, doc in enumerate(docs, start=1):
    data.append({
        "id": i,
        "content": doc.page_content,
        "h2": doc.metadata.get("h2", ""),
    })

- id 是从 1 开始的顺序编号. 原代码的 enumerate(docs) 从 0 开始, 所以写了 i + 1.
- content 是这个文档片段的正文.
- h2 从元数据中取二级标题. 没有 "h2" 这个键时, 就填空字符串 "".
- "dense": vectors[i] 是被注释掉的向量字段. 原代码的 i 从 0 开始, `vectors[i]` 正好取到当前片段对应的向量. 如果写入时已经配置了自动向量化, 就可以省略这一项.
"""
data = [
    {
        "id": i+1,
        "content": doc.page_content,
        "h2": doc.metadata.get("h2", ""),
        # "dense": vectors[i],  # 稠密向量字段, 如果配置了embedding_function, 就无需手动指定
    }
    for i, doc in enumerate(docs)
]

# 插入
res = client.insert(collection_name, data)
print(res)

#{'insert_count': 21, 'ids': [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21]}
```

##### 5.8.6.2 insert

```py
# 插入
res = client.insert(collection_name, data)
print(res)

#{'insert_count': 21, 'ids': [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21]}
```

##### 5.8.6.3 upsert

`upsert`会先根据id删除旧的, 再新增一条数据:

- 如果id存在, 等同于更新
- 如果id不存在, 等同于新增

```py
# 1.准备两条数据

# id为1的数据, 修改其h2字段值, 模拟更新
data1 = data[0]
data1['h2'] = "1111"

 # id为2的数据, 将其id修改为88, 模拟新增
data2 = data[1]
data2['id'] = 88

# 2.测试upsert
res = client.upsert(collection_name, [data1, data2])
print(res)# {'upsert_count': 2, 'ids': [1, 88]}
```

##### 5.8.6.3 delete

```py
# 根据id删除
res = client.delete(collection_name, ids=[88])
print(res) # {'delete_count': 1, 'cost': 0}
```

#### 5.8.7 Search

`search` 方法是进行向量相似性搜索的核心接口. Milvus的搜索采用了`ANN（近似近邻）算法`, 搜索效率很高.

`ANN` 和 `k-Nearest Neighbors (kNN)` 搜索是向量相似性搜索的常用方法. 在 `kNN` 搜索中, 必须将向量空间中的所有向量与搜索请求中携带的查询向量进行比较, 然后找出最相似的向量, 这既耗时又耗费资源.
与 `kNN` 搜索不同, `ANN` 搜索算法要求提供一个索引文件, 记录向量 `Embeddings` 的排序顺序. 当收到搜索请求时, 可以使用索引文件作为参考, 快速找到可能包含与查询向量最相似的向量嵌入的子组. 然后, 你可以使用指定的度量类型来测量查询向量与子组中的向量之间的相似度, 根据与查询向量的相似度对组成员进行排序, 并找出前 K 个组成员.

Milvus中`ANN`的索引方式有很多, 比如最常用的: [IVF_FLAT算法](https://milvus.io/docs/zh/ivf-flat.md).

##### 5.8.7.1 参数速查

| 参数名            | 类型/结构             | 作用与说明                                                                                                                                                                                                        | 是否必填 |
| ----------------- | --------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------- |
| `collection_name` | `string`              | 指定要执行搜索的目标集合名称.                                                                                                                                                                                     | 是       |
| `data`            | `list` / `list[list]` | 查询条件. 可以是`单个向量`或包含`多个向量`的批量请求.                                                                                                                                                             | 是       |
| `anns_field`      | `string`              | 指定集合中用于存储向量的字段名称.                                                                                                                                                                                 | 通常必填 |
| `limit`           | `int`                 | 返回与查询向量最相似的结果数量（即 `Top-K`）.                                                                                                                                                                     | 是       |
| `search_params`   | `dict`                | 配置搜索的详细参数. 常用键值对示例: `<br>``metric_type`: 度量类型, 如 `IP`（内积）、`L2`（欧氏距离）、`COSINE``<br>``offset`: 与 `limit` 配合实现分页, 表示跳过的记录数<br>`radius`、`range_filter`: 用于范围搜索 | 否       |
| `filter`          | `string`              | 在向量搜索前执行的标量过滤表达式, 如 `color == "red"`, 用于缩小搜索范围.                                                                                                                                          | 否       |
| `output_fields`   | `list[string]`        | 指定搜索结果中需要返回的实体字段, 如 `["id", "color", "price"]`.                                                                                                                                                  | 否       |
| `order_by_fields` | `list[dict]`          | 允许按标量字段排序, 如 `[{"field": "price", "order": "asc"}]`, 覆盖默认的相似度排序.                                                                                                                              | 否       |
| `ids`             | `list[int]`           | 通过已存在的主键 ID 替代 `data` 来指定查询向量. 不可与 `data` 同时使用.                                                                                                                                           | 否       |
| `timezone`        | `string`              | 为本次搜索临时设置 IANA 时区, 如 `"America/Havana"`, 用于处理 `TIMESTAMPTZ` 字段.                                                                                                                                 | 否       |

::: tip 使用要点提醒

- 分页时, `limit` 与 `offset` 的总和**不能超过 16384**
- `search_params` 中的 `metric_type` 必须与集合索引构建时使用的类型一致
- `ids` 与 `data` 是互斥的, 只能提供其中一个

```sql
select id, name             # output_fields
from xxx                    # collection_name
where name like "%xx%"      # anns_field data
limit 10
```

:::

##### 5.8.7.2 稠密向量和稀疏向量检索

```py
"""
稠密向量检索
"""
import os

from dotenv import load_dotenv
from langchain_openai import OpenAIEmbeddings
from pydantic import SecretStr

load_dotenv()

embeddings = OpenAIEmbeddings(
    model="qwen3.7-text-embedding-flash",
    api_key=SecretStr(os.environ["DASHSCOPE_API_KEY"]),
    base_url=os.environ["DASHSCOPE_BASE_URL"],
    check_embedding_ctx_length=False,  # 向百炼发送原始文本
    chunk_size=10,  # text-embedding-v4 每次请求最多接收 10 条文本
    model_kwargs={"encoding_format": "float"},
    dimensions=1024,
)

# Collection操作
from pymilvus import MilvusClient

# 初始化客户端
client = MilvusClient(uri="http://192.168.1.1:19530")

# Collection名称
collection_name = "collection_A"


# 定义一个稠密检索的函数
def dense_search(query: str):
    # 1.先把问题向量化
    # 如果是自定义模型 你就需要使用这一步 否则不需要这一步
    # 非自定义模型 向量函数已经实现了这个步骤
    query_vector = embeddings.embed_query(query)

    # 2.然后搜索:
    res = client.search(
        collection_name=collection_name,  # Collection名称
        anns_field="dense",  # 检索字段名（稠密）
        data=[query_vector],  # 问题向量（稠密）, 也可以是问题本身（有向量函数时）
        limit=3,  # 查询文档最大数量
        output_fields=["content", "h2"],  # 要返回的字段名, 默认只返回id和score
    )
    # 3.遍历结果
    for hits in res:
        for hit in hits:
            print(hit)

# 测试
dense_search("教育的负面作用是什么")

# 专有名词查询
# 测试《建议》是书的名字, 属于专业名词
dense_search("建议是谁写的")
```

```py
"""
稀疏向量检索
"""
"""
稀疏向量检索
"""


# 定义稀疏检索函数
def sparse_search(query: str):
    # 1.直接检索, 内置的hm25函数会自动把query转向量
    res = client.search(
        collection_name=collection_name,  # Collection名称
        data=[query],
        anns_field="sparse",  # 检索字段名（稀疏）
        limit=3,  # 查询文档最大数量
        output_fields=["content", "h2"],  # 要返回的字段名
    )
    # 2.打印结果
    for hits in res:
        for hit in hits:
            print(hit)


# 语义相似查询
# 测试模糊的语义搜索, 稀疏检索不太擅长
sparse_search("负面作用是什么")


# 专有名词查询
sparse_search("给教师的建议是谁写的")
```

#### 5.8.8 混合检索

单一采用稀疏或稠密检索都会存在问题:

- **稀疏检索**: 可以精确匹配专业名词, 但会漏掉同义词或语义接近的内容
- **稠密检索**: 擅长检索语义接近的内容, 但可能错过专业名词, 甚至错过关键词

最佳的方案就是把两种方案结合, 也就是混合检索

##### 5.8.8.1 混合检索流程

混合检索流程是这样的:

1. **多路召回**: 通过稀疏、稠密等多种方式分别查询文档列表, 得到多个结果集
2. **融合重排**: 再将所有文档融合为一个列表, 重新打分排序

混合搜索结合了稠密、稀疏等方法, 既能提供广泛的语义理解, 又能提供精确的术语查询. 混合搜索充分利用了每种方法的优势, 克服了单独方法的局限性, 为复杂查询提供了更好的性能.

![混合检索](https://files.seeusercontent.com/2026/12/02/sFy0/554e86c.png)

> 多路召回的文档结果, 该如何融合重排呢?

常见的融合重排方式有:

- **加权求和**: 首先需要对分数归一化, 然后给不同的召回方案设置不同权重, 然后合并分数
- **RRF**: 基于倒数排名求和, 只与排名有关, 与分数无关. 公式: 1/(k + rank)
- **Cross-Encoder**: 利用神经网络模型, 对多路结果做精排

##### 5.8.8.2 加权融合

加权融合就是给多路召回的文档分配不同的权重, 然后将文档在每一路中的打分加权求和, 重新排序.

例如: 我们设定稠密与稀疏的权重比例为: `[0.6, 0.4]`, 假设一篇文档得分如下:

- 稠密检索得分: 0.5
- 稀疏检索得分: 0.8

最终得分就是:

```py
0.5 * 0.6 + 0.8 * 0.4 = 0.62
─┬─   ─┬─   ─┬─   ─┬─
 │     │     │     │
 │     │     │     └──稀疏权重
 │     │     └──稀疏得分
 │     │
 │     └─稠密权重
 └─ 稠密得分
```

不过, 由于不同的检索体系打分方式不同, 分值差异可能较大:

| 检索器         | 分数范围         | 典型值        |
| -------------- | ---------------- | ------------- |
| BM25           | 通常 0～10+      | 0.5、1.2、5.0 |
| 向量余弦相似度 | 0～1（或 -1～1） | 0.85、0.92    |

直接做加权求和没有意义, 分数尺度大的检索器会主导结果.

通常, 我们都会把`分数归一化`, 使所有分数分布到特定范围, 比如`[0,1]`, 常见的归一化方法有:

- ` Min-Max`: 计算简单, 值范围固定为`[0,1]`, 为公式为 `score - min / (max - min)`
- `Z-Score`: 转为均值为0, 标准差为1的正态分布. 公式是 `(s - avg) / 标准差`
- `Softmax`: 将分数转为`概率分布`, 所有值在 0~1 之间, 且总和为 1, 分布均匀程度取决于`temperature`

![流程](https://files.seeusercontent.com/2026/12/02/Yu8c/7bb7f1f.png)

Milvus默认支持混合检索, 基本步骤如下:

1. 创建多路请求, 比如: 稀疏、稠密
2. 配置融合策略, 比如: 加权、RRF
3. 发起请求

```py
"""
RRF 混合检索
"""
import os

from dotenv import load_dotenv
from langchain_openai import OpenAIEmbeddings
from pydantic import SecretStr

load_dotenv()

embeddings = OpenAIEmbeddings(
    model="qwen3.7-text-embedding-flash",
    api_key=SecretStr(os.environ["DASHSCOPE_API_KEY"]),
    base_url=os.environ["DASHSCOPE_BASE_URL"],
    check_embedding_ctx_length=False,  # 向百炼发送原始文本
    chunk_size=10,  # text-embedding-v4 每次请求最多接收 10 条文本
    model_kwargs={"encoding_format": "float"},
    dimensions=1024,
)

# Collection操作
from pymilvus import MilvusClient

# 初始化客户端
client = MilvusClient(uri="http://192.168.1.1:19530")

# Collection名称
collection_name = "collection_aaa"


from pymilvus import AnnSearchRequest


# 先定义一个混合检索函数, 但融合重排策略(ranker)作为参数传递
def hybrid_search(query: str, ranker):
    # query_dense_vector = embeddings.embed_query(query)
    # 1. 创建稠密 稀疏请求
    # 不能直接调search

    # 稠密
    dense_request = AnnSearchRequest(
        data=[query],
        anns_field="dense", # 稠密
        param={},
        limit=3,
    )
    # 稀疏
    sparse_request = AnnSearchRequest(
        data=[query],
        anns_field="sparse", # 稀疏
        param={},
        limit=3,
    )
    # 混合在一起
    reqs = [dense_request, sparse_request]

    # 2. 设定融合策略 发送请求
    res = client.hybrid_search(
        collection_name=collection_name,
        reqs=reqs, # 混合检索请求
        ranker=ranker, # 执行策略
        limit=2,
        output_fields=['content', 'h2']
    )
    for hits in res:
        print("Top-K results:")
        for hit in hits:
            print(hit)

# 加权融合
from pymilvus import WeightedRanker

# 定义加权融合策略
ranker = WeightedRanker(0.5, 0.5)

# 测试
hybrid_search("Langchain是什么", ranker)
```

##### 5.8.8.3 RRF

`RRF`(`Reciprocal Rank Fusion, 倒数排名融合`) 是一种用于融合多个检索结果列表的算法, 它与多路召回的文档得分无关, 只关心`排名`.

|     | 稠密 | 稀疏 |
| --- | ---: | ---: |
| A   |    1 |    6 |
| B   |    4 |    3 |

核心公式:

$$
\mathrm{RRF}(d)=\sum_{r=1}^{n}\frac{1}{k+\operatorname{rank}_r(d)}
$$

| 符号                       | 含义                                                      |
| -------------------------- | --------------------------------------------------------- |
| $d$                        | 某个文档                                                  |
| $k$                        | 常量, 通常是 60                                           |
| $\operatorname{rank}_i(d)$ | 文档 $d$ 在第 $r$ 个检索结果列表中的排名位置（从 1 开始） |
| $\operatorname{RRF}(d)$    | 文档 $d$ 的最终融合得分                                   |

RRF 的特点:

| 优点                       | 缺点                    |
| -------------------------- | ----------------------- |
| 无需归一化, 因为与分数无关 | 对排名靠后的文档不敏感  |
| 对离群值不敏感             | 无法处理得分/置信度信息 |
| 计算简单、效率高           |                         |
| 可融合任意数量的检索列表   | 所有检索源权重相同      |

```py
from pymilvus import AnnSearchRequest, RRFRanker

# 定义RRF融合策略
ranker = RRFRanker(k=60)
# 测试
hybrid_search("Langchain是什么", ranker)
```

##### 5.8.8.4 Cross-Encoder (企业使用)

`Cross-Encoder`, 交叉编码, 把用户问题和每个文档一起输入模型, 精确打分.

与之相对的是: `Bi-Encoder`, 并行编码, 把用户问题、文档分别交给模型, 转为向量, 然后比较相似度.

`Bi-Encoder`由于是把文档和问题分开处理, 所以可以把文档向量化放在离线阶段, 存入向量库. 检索时只需要把问题向量化, 然后与文档向量比较即可. 所以速度更快, 能处理数以百万的文档, 但精度略差, 适合`初筛`.

`Cross-Encoder`需要实时把文档和问题一起计算, 效率较低, 但精度较高, 适合精排.

我们之前所说的稀疏向量检索、稠密向量检索都属于是`Bi-Encoder`, 相当于对文档做初步筛选. 筛选后的结果再交给专业的`Cross-Encoder`模型做`精排`, 检索的结果会更加精准.

`Cross-Encoder`需要用专业的`Reranker`模型, 比如:

| 模型名称              | 研发机构     | 发布时间 | 参数量 | 上下文长度 | 授权协议                   | 核心亮点                                                                                                      |
| --------------------- | ------------ | -------: | -----: | ---------: | -------------------------- | ------------------------------------------------------------------------------------------------------------- |
| Qwen3-Reranker-4B     | 阿里巴巴     |  2025-06 |     4B |        32k | Apache 2.0                 | MTEB-R 评分 72.74（高精度）, 支持 32K 长文本, 中英文均衡适配, 适合企业级高精度 RAG                            |
| mxbai-rerank-large-v2 | MixedBread   |  2025-07 |   1.5B |         8k | Apache 2.0                 | BEIR 18 项任务拿下 SOTA, 完美适配德/英/西/法等多语言场景, 泛化性强                                            |
| bge-reranker-v2-m3    | BAAI         |  2024-03 |   567M |         8k | Apache 2.0                 | 中文社区主流选择, 量化后体积 &lt;200MB, 中英文混合场景表现突出, 部署成本低                                    |
| jina-reranker-v3      | Jina AI      |  2025-10 |   0.6B |    默认 8k | CC-BY-NC-4.0（商用需授权） | 支持 100+ 语言, 专为 Agentic-RAG 场景微调, listwise 交叉交互机制, 适配多轮检索决策                            |
| ms-marco-MiniLM-L6-v2 | Microsoft    |     2021 |    22M |        512 | MIT                        | 超轻量架构, CPU/边缘端部署首选, 英文通用场景标杆模型, 推理速度快、集成成本低                                  |
| ColBERT V2            | CMU/Stanford |  2021-12 |   110M |   原生 512 | MIT                        | 预编码 + 后期交互架构, 百万级文档低延迟重排, 吞吐较传统模型提升 10 倍, 适合大规模英文知识库, 长文本需分块处理 |

Milvus天然支持Cross-Encoder的重排序方案, 不过由于Cross-Encoder方案依赖于Rerank模型, 所以需要配置单独的Rerank模型.

Milvus的Cross-Encoder重排实现流程是这样的:

![model-ranker-overview](https://files.seeusercontent.com/2026/12/02/Hwd9/model-ranker-overview.png)

流程说明:

1. 初始查询: 您的应用向 Milvus 发送查询请求
2. 向量检索: Milvus 执行标准向量检索（可以是混合检索模式）, 以识别候选文档
3. 候选召回: 系统根据向量相似度, 初步筛选出一组候选文档
4. 模型评估: Rerank模型（Model Ranker Function）对（`query-document`）对进行处理:
   - 将Query和Document发送至外部模型服务
   - Rerank模型评估Query与每个Document之间的语义相关性
   - 每个Document基于语义理解获得一个相关性分数

5. 智能重排: 根据模型生成的相关性分数对文档重新排序
6. 结果增强: 您的应用收到的结果是按语义相关性排序的, 而非仅依赖向量相似度

Milvus支持的外部Reranker模型有很多种, 可以是自己部署的, 也可以是云服务的:

| 提供商       | 最适合                                                            | 特点                                                                                                                                                   |
| ------------ | ----------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| vLLM         | 需要深度语义理解和定制化的复杂应用                                | • 支持各种大型语言模型<br>• 灵活的部署选项<br>• 更高的计算要求<br>• 更大的定制潜力                                                                     |
| TEI          | 快速实施, 资源利用率高                                            | • 针对文本操作进行优化的轻量级服务<br>• 部署更简便, 资源需求更低<br>• 预优化重新排序模型<br>• 基础设施开销极低                                         |
| Cohere       | 优先考虑可靠性和集成便捷性的企业级应用                            | • 企业级可靠性和可扩展性<br>• 无需基础设施维护的托管服务<br>• 多语言重新排序功能<br>• 内置速率限制和错误处理                                           |
| Voyage AI    | 具有特定性能和上下文要求的 RAG 应用                               | • 专门针对重新排序任务训练的模型<br>• 针对不同文档长度的精细截断控制<br>• 针对生产环境工作负载优化的推理<br>• 多种模型变体（rerank-2、rerank-lite 等） |
| SiliconFlow  | 优先考虑成本效益的长文档处理应用                                  | • 支持可配置重叠度的先进文档分块技术<br>• 基于片段的评分<br>• 支持多种重新排序模型<br>• 提供标准版和专业版两种模型, 性价比高                           |
| DashScope    | 使用阿里云或 Qwen 重新排序模型的应用程序<br>Milvus 3.x 版本才支持 | • 托管式 DashScope 重新排序 API<br>• 支持以下重新排序模型: gte-rerank-v2<br>• 基于 API 密钥的身份验证                                                  |
| Hugging Face | 使用托管版 Hugging Face 句子相似度模型的应用程序                  | • 使用托管版 hf-inference 提供商<br>• 从 Hugging Face Hub 中选择模型<br>• 为每个候选项计算一个句子相似度分数<br>• 使用 API 密钥进行身份验证            |

有关各模型服务实现的详细信息, 请参阅[相关文档](https://milvus.io/docs/zh/model-ranker-overview.md)

::: tip 注意

DashScope的重排方案仅在Milvus3.0.x的版本才开始才支持, 如果是小于这个版本, 建议在企业中使用vLLM部署私有模型.

:::

```py
"""
定义RerankFunction
"""
# cross-encoder rerank
from pymilvus import Function, FunctionType


def create_cross_encoder_ranker(query: str):
    """
    query 是用户问题. Milvus 会把它和初筛命中的 content 一起交给 reranker.
    """
    return Function(
        name="dashscope_semantic_ranker",      # ranker名词, 唯一即可
        input_field_names=["content"],          # 原始文档字段
        function_type=FunctionType.RERANK,  # ranker类型, 这里是固定值
        params={
            "reranker": "model",  # rerank类型, 基于模型rerank, 也就是cross-encoder
            "provider": "ali",  # rerank模型提供者
            "model_name": "gte-rerank-v2",  # rerank模型名称
            "queries": [query],  # 查询条件
            "max_client_batch_size": 5,  # 单批次中处理的文档最大数量
        },
    )

def cross_encoder_hybrid_search(query: str):
    # 初始化一个cross-encoder的reranker
    cross_encoder_ranker = create_cross_encoder_ranker([query])
    # 混合检索
    hybrid_search(query, cross_encoder_ranker)


cross_encoder_hybrid_search("教育的负面作用是什么")
```

这段代码是通用的代码!

这段代码是通用的代码!

这段代码是通用的代码!

::: tip

Milvus中`Cross-Encoder`这种策略的`Function`定义是固定代码, 变化的仅仅是模型的提供商、模型的名称. 核心代码参数是这样的:

- `name`: ranker名词, 自定义, 但要唯一
- `input_field_names`: 用来存放原始文档的字段
- `params`: ranker的核心参数
  - `reranker`: rerank类型, 支持model、rrf、weight等, model就是cross-encoder模式
  - `provider`: 模型的提供商, 就是上面说的几个
  - `model_name`: rerank模型名称
  - `queries`: 查询条件
  - `max_client_batch_size`: 单批次中处理的文档最大数量

:::

> 我有点分不清楚 什么时候应该用向量去比较 为什么有时候又要传原始文本

关键是分清 初筛 和 精排. 在你的 Milvus 例子里, `dense` 和 content 是同一个文档片段的两个字段, 各有用途.

| 阶段                      | 比较什么                            | 为什么                                                                        |
| ------------------------- | ----------------------------------- | ----------------------------------------------------------------------------- |
| **向量检索（初筛）**      | 问题的向量和文档的 `dense` 向量     | 文档向量可以提前算好, 查询时能从大量文档里快速找出候选.                       |
| **Cross-Encoder（精排）** | 问题原文和候选文档的 `content` 原文 | 模型把问题和每个候选一起读, 再判断哪段更能回答问题. 只处理初筛出来的少量文档. |

比如你问「怎么删除向量库里的文档？」. 向量检索可能同时召回「写入文档」和「按 ID 删除文档」, 因为它们主题接近. 精排模型看到完整问题和每段正文后, 可以把讲 `delete(ids=...)` 的片段排到前面.

还有一种情况容易混淆. 如果 Milvus 配置了自动向量化, 你可以把原始问题传给 search(), Milvus 会先把它转成向量, 再做初筛. 而你代码里的 `queries=[query]` 是把同一个问题的原文留给精排模型, Milvus 会另外从候选记录的 `content` 字段取正文.

## 6. LangGraph

- chain 金属链
- graph 图

所谓的`智能体(Agent)`, 就是指应用的执行工作流应该由LLM来决定, 也就是让AI来自主规划工作流. 例如, 由LLM来决定接下来应该执行Step 2 还是 Step 3: ![Agent-step](https://files.seeusercontent.com/2026/12/02/hnL1/agent-step.png)
甚至, 完全由LLM自主决定所有的执行流程. ![完全自主agent](https://files.seeusercontent.com/2026/12/02/mGp4/agent.png)

虽然都是Agent, 但上面的两个例子恰好是Agent的两个极端, 或者说是LLM对应用控制能力的两个极端: ![LLM对应用的控制](https://files.seeusercontent.com/2026/12/02/p6Gg/9cbedd3.png)

但是, Agent的自主控制能力与稳定程度之间是对立的两端, 通常来说, LLM自主控制的越多, 应用的稳定程度就会越小: ![Agent的自主控制程度](https://files.seeusercontent.com/2026/12/02/8jQl/Agent.png)
所以, 通常来说, 我们只能在可靠度和自主控制程度之间选择一个平衡点.

### 6.1 LangGraph的作用

LangGraph的作用就是在保持Agent的自主控制程度不变的同时, 提高Agent的稳定程度:

![langgraph](https://files.seeusercontent.com/2026/12/02/Gul1/langgraph.png)

> langgraph如何做到?

LangGraph允许你自己定义Agent的`工作流(WorkFlow)`中的每一个`节点(Node)`:

- 需要稳定性的节点, 就用传统编程控制
- 需要LLM自主控制的, 就交给LLM

并且, 整个工作流不再是一条直线运行的`链(Chain)`, 而是一个像真正工作流那样有`分支`、有循环的`图(Graph)`.

在LangGraph中, 工作流由3个基本的要素组成:

- `节点(Node)`: 即工作流中的关键工作代码, 可以是工具调用、知识检索、LLM调用
- `边(Edge)`: 也可以理解为线, 就是把各个节点连接起来的路径, 是控制工作流走向的关键
- `状态(State)`: 整个工作流中流转的数据

![langgraph组成](https://files.seeusercontent.com/2026/12/02/Yee8/langgraph.png)

为了提高应用的运行的稳定程度, LangGraph为节点运行提供了`Checkpointer`功能, 应用运行到每个`节点(Node)`都会形成`检查点(Checkpoint)`, 我们可以方便的跳转到任意checkpoint, 这样一来应用就具备了三大功能:

- **故障恢复**: 即便是程序异常中止, 也可以随时恢复到失败节点继续执行.
- **人机交互**: 在程序运行中可以暂停工作流, 在关键节点允许人工介入, 得到人工确认后恢复执行, 进一步提高程序的可靠性.
- **持久记忆**: 由于Checkpointer可以持久化存储, 能方便的拿到历史信息, 因此应用还具备了记忆功能.

如果是`模型(Model)`是一匹能力卓越但跳脱的野马, 那LangGraph就为你提供了一套控马的鞍具(`Harness`), 让模型在发挥自身智能的同时, 还能被有效地控制.

正如LangChain官网所说, `Agent = Model + Harness`, 有了LangGraph这套鞍具(`Harness`), 才能让模型跑的又快又稳.

### 6.2 LangGraph and LangChain

自从LangChain的1.0版本以后, 底层的Chain模式已经逐渐废弃, 而是彻底转向Graph. LangChain 1.x之后的版本中, Agent的底层实现已经全部替换为基于LangGraph了.

不过, 两者的定位完全不同:

- LangChain: 便捷开发AI应用的框架, 提供了开发AI应用的各种统一API
  - 统一的LLM调用
  - 统一的Embedding Model调用
  - 统一的Vector Store调用
- LangGraph: 工作流编排框架, 提供了完善的工作流编排工具
  - 基于Node和Edge的工作流编排
  - 基于State的工作流数据传输
  - 基于Checkpointer的数据持久化

总结一下:

- LangGraph关注的是`工作流的编排`, 你的工作流甚至可以完全与LLM无关, 与Agent无关. 如果你利用LangGraph开发Agent, 可以自由的控制Agent工作流中的每一个细节
  - 优点: 自由度更高
  - 缺点: 比较繁琐
  - 场景: 需要完全控制Agent工作流程和细节, 或者复杂Agent工作流的情况
- LangChain则是`提供的统一API`, 底层基于LangGraph实现Agent, 简化了Agent的开发.
  - 优点: 简化Agent开发
  - 确定: 灵活度不如LangGraph
  - 场景: 简单的LLM调用, 或者快捷的Agent开发

### 6.3 基本概念

- 状态(State): 整个工作流中流转的`数据`
- 节点(Node): 工作流中的关键工作代码, 主要任务是加工处理State中的数据, 用函数来定义
- 边(Edge): 也可以理解为线, 就是把各个节点连接起来的路径, 是控制工作流走向的关键

由`Edge`和`Node`组成了一个`按照特定顺序执行的工作流`, 也就是`图(Graph)`. 图的`输入是State、输出是加工后的State`, 所以图就是`加工处理State的"流水线"`.

![graph](https://files.seeusercontent.com/2026/12/02/tHg9/graph.png)

### 6.4 Node

节点(Node)是图(Graph)的执行单元, 用来加工处理数据, 多数情况下节点就是一个Python函数.

```py
def my_node(state: State) -> dict:
    # 从state读取数据
    # 执行计算逻辑(可以调用LLM、工具、数据库等)
    # 返回state的更新部分(dict)
    return {"age": new_value}
```

- 输入: State对象
- 输出: State对象, 也可以用字典, 只包含要更新到state的字段（部分更新）
- 可以做什么: 调用LLM、执行工具、读数据库、文件操作, 最终把结果更新到State中

需要注意的是, LangGraph有两个默认的Node是无需定义的, 可以直接使用:

- START: 开始节点, 也是入口
- END: 结束节点, 也是出口

例如, 我们要做一个简单的Graph:

```py
"""
start(用户输入name) --> Node 1(生成问候语) --> Node 2(把问候语转大写) --> end
"""
from typing import TypedDict # TypedDict带有类型的字典

from IPython.display import Image, display
from langgraph.constants import END, START
from langgraph.graph import StateGraph

# ===================1. State: 定义共享数据结构=================
class InputState(TypedDict):
    name: str       # 记录用户name
    greeting: str   # 记录生成的问候语

# ===================2. Node: 定义处理逻辑===================

# node 1 生成问候语的节点
def greet_node(state: InputState):
    # 两种取字典的方式 [] / get
    print(f"greet node is running! name is {state['name']}")
    return {"greeting": f"Hello, {state.get('name')}!"}


# node 2 转大写
def uppercase_node(state: InputState):
    print(f"uppercase node is running! uppercase word is {state['greeting']}")
    return {"greeting": state["greeting"].upper()}

# ===================3. 创建Graph===================

# create graph
graph_builder = StateGraph(SimpleState)

# add node
graph_builder.add_node("greet", greet_node)             # greet节点
graph_builder.add_node("uppercase", uppercase_node)     # uppercase节点

# add edge
graph_builder.add_edge(START, "greet")                  # START -> greet
graph_builder.add_edge("greet", "uppercase")            # greet -> uppercase
graph_builder.add_edge("uppercase", END)                # uppercase -> END

# compile graph
graph = graph_builder.compile()

# In py notebook, users can use the following code to display what the plot looks like.
display(Image(graph.get_graph(xray=True).draw_mermaid_png()))

# ===================4.调用graph======================
# test
result = graph.invoke({"name": "John"})
print(result)
```

### 6.5 State

State是图的共享内存数据, 贯穿整个执行过程.

- State定义Graph中的数据字段(输入的字段、运行的结果)
- 每个Node都可以获取State数据、更新的State数据(返回要更新的字段值即可)

而Node返回数据后State的更新处理方式取决于`Reducers`, 而且State中的每个字段都有自己的`Reducer`.

`reducer`: 本质就是一个函数, 这个函数接收原本的数据, 和新数据, 返回整合后的结果.

```py
def default_reducer(old, new):
    return new
```

需要注意的是: 如果字段没有指定Reducer, 那默认的Reducer行为就是覆盖. 也就是说: 如果多个Node都更新了State中的同一个字段, 默认情况下后执行的Node将覆盖前面Node的更新结果. 例如:

```py
from typing import TypedDict
from langgraph.constants import START, END
from langgraph.graph import StateGraph

# =================1. 定义State数据结构, 默认Reducer=================
class DefaultReducerState(TypedDict):
    val: str

# =================2. Node: 定义处理逻辑=================
# node1 覆盖State中的val值为node_1
def node_1(state: DefaultReducerState):
    print(f"node_1 is receiving val: {state['val']}")
    return {"val": "node_1"}
# node2 覆盖State中的val值为node_2
def node_2(state: DefaultReducerState):
    print(f"node_2 is receiving val: {state['val']}")
    return {"val": "node_2"}

# ===================3. 创建Graph===================
graph_builder = StateGraph(DefaultReducerState)         # 3.1.注册State, 初始化图Builder
graph_builder.add_node("node_1", node_1)                # 3.2.注册Node
graph_builder.add_node("node_2", node_2)
                                                        # 3.3.注册Edge, 定义Node执行顺序
graph_builder.add_edge(START, "node_1")               # START -> greet
graph_builder.add_edge("node_1", "node_2")    # greet -> uppercase
graph_builder.add_edge("node_2", END)                # uppercase -> END

graph = graph_builder.compile()                         # 3.4.编译成可执行图

# =================4.调用Graph, 传入默认State值=================
result = graph.invoke({"val": "default"})
print(result)
```

上案例中每个Node都在修改State的val字段, 但最终val只记录了最后一次的值. 这就是默认的Reducer行为.

#### 6.5.1 Custom Reducer

如果我们不希望覆盖, 则需要自定义Reducer, 需要用到`Annotated`来定义:

```py
from operator import add
from typing import Annotated, TypedDict

from langgraph.constants import START, END
from langgraph.graph import StateGraph


# =================1. 定义State数据结构和Reducer=================
class CustomReducerState(TypedDict):
    count: int                       # 这个字段没有定义Reducer, 也就是默认会覆盖旧值
    nodes: Annotated[list[str], add] # 这里使用add作为Reducer, 也就是会拼接结果
    """
    对于这个add其实就是:

    def add(a, b):
        return a + b

    [1, 2] + [3] --> [1, 2, 3]
    """

# =================2. Node: 定义处理逻辑=================
def node_1(state: CustomReducerState):
    print(f'node_1 is receiving count: {state['count']}')
    return {'count': 1, 'nodes': ['node_1']} # 直接修改nodes值, 不用自己拼接

def node_2(state: CustomReducerState):
    print(f'node_2 is receiving count: {state['count']}')
    return {'count': 2, 'nodes': ['node_2']} # 直接修改nodes值, 不用自己拼接

# ===================3. 创建Graph===================
graph_builder = StateGraph(CustomReducerState)      # 3.1.注册State, 初始化图Builder
graph_builder.add_node('node_1', node_1)            # 3.2.注册Node
graph_builder.add_node('node_2', node_2)
                                                    # 3.3.注册Edge, 定义Node执行顺序
graph_builder.add_edge(START, 'node_1')                 # START -> greet
graph_builder.add_edge('node_1', 'node_2')              # greet -> uppercase
graph_builder.add_edge('node_2', END)                   # uppercase -> END

graph = graph_builder.compile()                     # 3.4.编译成可执行图

# =================4.调用Graph, 传入默认State值=================
result = graph.invoke({'count': 0, 'nodes':[]})
print(result)
```

### 6.6 Edge

Edge定义节点的执行顺序. LangGraph提供两种Edge:

| 边类型                     | 方法                                             | 说明                          |
| -------------------------- | ------------------------------------------------ | ----------------------------- |
| 普通边（Normal Edge）      | `add_edge(node_a, node_b)`                       | 固定流向: A 执行完 → B        |
| 条件边（Conditional Edge） | `add_conditional_edges(node_a, router, mapping)` | `router` 的返回值决定下一节点 |

![edge](https://files.seeusercontent.com/2026/12/02/4jTm/edge.png)

#### 6.6.1 Normal Edge

普通边连接的两个节点流向是固定的, 前一个节点执行完一定会执行后一个节点. 不同之处在于节点之间是串行还是并行:

- **串行**: 整个工作流只有一条路径, 路径中的节点按照顺序依次执行
- **并行**: 整个工作流由多条路径, 不同路径可以并行执行, 提高效率

::: danger 注意

- 并行的两个节点会拿到相同的输入State, 各自处理, 再汇总结果
- 如果并行节点同时修改了State的同一个字段, 那么这个字段就必须有自定义的Reducer来处理, 否则就会出现冲突, 会报错

:::

```py
from operator import add
from typing import Annotated, TypedDict
from langgraph.constants import START, END
from langgraph.graph import StateGraph

# =================1. 定义State数据结构和Reducer=================
class ParallelState(TypedDict):
    nodes: Annotated[list[str], add]

# =================2. Node: 定义处理逻辑=================
def node_a(state: ParallelState):
    print(f"node_a is running, nodes: {state['nodes']}")
    return {"nodes": ["a"]}


def node_b(state: ParallelState):
    print(f"node_b is running, nodes: {state['nodes']}")
    return {"nodes": ["b"]}

def node_c(state: ParallelState):
    print(f"node_c is running, nodes: {state['nodes']}")
    return {"nodes": ["c"]}

def node_d(state: ParallelState):
    print(f"node_d is running, nodes: {state['nodes']}")
    return {"nodes": ["d"]}

# ===================3. 创建Graph===================
builder = StateGraph(ParallelState)
builder.add_node("a", node_a)
builder.add_node("b", node_b)
builder.add_node("c", node_c)
builder.add_node("d", node_d)
builder.add_edge(START, "a")         # start -> a
builder.add_edge("a", "b")           # a -> b
builder.add_edge("a", "c")           # a -> c
builder.add_edge("b", "d")           # b -> d
builder.add_edge("c", "d")           # c -> d
builder.add_edge("d", END)           # d -> end
parallel_graph = builder.compile()

# =================4.调用Graph, 传入默认State值=================
result = parallel_graph.invoke({})
print(result)
```

#### 6.6.2 Conditional Edge

条件边的添加方式: `add_conditional_edges(node_a, router, mapping)`

- `node_a`: 是当前节点（这条边开始）
- `router`: 路由`函数`, 逻辑自定义, 它的返回值默认就是下个节点的名字
- `mapping`: 如果router返回值与下个节点名不一样, 可以用mapping定义返回值与下个节点名字的映射关系

```py
"""
判断分数
大于60 succeed
小于60 fail
"""

from typing import Literal, TypedDict

from langgraph.constants import END, START
from langgraph.graph import StateGraph


# =================1. 定义State数据结构================
class RouteState(TypedDict):
    score: int
    result: str


# =================2. Node: 定义处理逻辑=================
def scorer(state: RouteState):
    score = int(input("请输入分数:"))
    print(score)
    return {"score": score}  # 模拟评分


def pass_node(state: RouteState):
    return {"result": "通过！"}


def fail_node(state: RouteState):
    return {"result": "不通过"}


# =================3. 定义路由节点, 决定下个Node=================
def router(state: RouteState) -> Literal["pass", "fail"]:
    # Literal 字面量 用于约束返回值
    """
    根据score决定下一节点
    路由节点的返回值就是下一个节点的名字
    如果不是就需要在add_conditional_edges传递第三个参数作为映射
    """
    if state["score"] >= 60:
        return "pass"
    return "fail"


# ===================4. 创建Graph===================

builder = StateGraph(RouteState)  # 1.创建Graph
# 2.添加节点
builder.add_node("scorer", scorer)  # 打分节点
builder.add_node("pass", pass_node)  # 失败节点
builder.add_node("fail", fail_node)  # 成功节点
# 3.添加Edge
builder.add_edge(START, "scorer")  # start -> scorer
builder.add_conditional_edges("scorer", router)  # scorer -> router (条件边)
builder.add_edge("pass", END)  # pass -> end
builder.add_edge("fail", END)  # fail -> end
condition_graph = builder.compile()


# =================5.调用Graph, 传入默认State值=================
result = condition_graph.invoke({"score": 0, "result": ""})
print(result)
```

#### 6.6.3 Command实现条件分支

> 节点本身就是一个函数, 路由节点也是一个函数, 因此是否可以将两个函数合并?

如果不想编写`Conditional Edge`, 也可以在 `Node` 中直接返回下个节点信息.

但是, 由于Node必须返回对State的更新, 而没有条件边就需要返回下个节点的名字. 函数返回值只能有一个. 所以LangGraph就提供了Command API, 用Command来指定下个节点以及要更新的字段.

```py
def node_a(state: State) -> Command[Literal['node_b', 'node_c']]:
    # ...
    return Command(
        update={"k":"v"},
        goto="node_b"
    )
```

- `update` : 用来指定要更新的State字段
- `goto` : 用来指定下个节点

```py
from typing import TypedDict, Literal
from langgraph.constants import START, END
from langgraph.graph import StateGraph
from langgraph.types import Command


# =================1. 定义State数据结构================
class RouteState(TypedDict):
    score: int
    result: str

# =================2. Node: 定义处理逻辑=================

# scorer节点自己负责路由, 需要注意其返回值必须是Literal
def scorer(state: RouteState) -> Command[Literal["pass", "fail"]]:
    score = int(input("请输入分数:"))
    goto = "fail"
    if score >= 60:
        goto = "pass"
    return Command(
        # 通过Command的update更新State, goto指定下一个节点
        update={"score": score},
        goto=goto
    )

def pass_node(state: RouteState):
    return {"result": "通过！"}

def fail_node(state: RouteState):
    return {"result": "不通过"}

# ===================3. 创建Graph===================


# 1.创建Graph
builder = StateGraph(RouteState)

# 2.添加节点
builder.add_node("scorer", scorer)                  # 打分节点
builder.add_node("pass", pass_node)                 # 失败节点
builder.add_node("fail", fail_node)                 # 成功节点

# 3.添加Edge
builder.add_edge(START, "scorer")               # start -> scorer
builder.add_edge("pass", END)                   # pass -> end
builder.add_edge("fail", END)                   # fail -> end
condition_graph=builder.compile()


# =================4.调用Graph, 传入默认State值=================
result = condition_graph.invoke({"score": 0, "result": ""})
print(result)
```

### 6.7 LangGraph构建Agent

#### 6.7.1 基础LLM调用工作流

```py
from typing import TypedDict

from langchain.chat_models import init_chat_model
from langgraph.constants import START, END
from langgraph.graph import StateGraph
from dotenv import load_dotenv

load_dotenv()

# =================0.先初始化一个模型================
llm = init_chat_model(
    'deepseek-v4-flash',
    extra_body = {'thinking': {'type': 'disabled'}}
)

# ===========1.定义State, 记录用户输入和LLM返回的结果=========
class SimpleAgentState(TypedDict):
    user_input: str
    result: str

# ===============2.定义Node, 实现LLM调用===============
def call_llm(state: SimpleAgentState):
    # 调用llm, 得到结果
    response = llm.invoke(state['user_input'])
    # 更新state
    return {'result': response.text}

# =================3.创建Graph===============
builder = StateGraph(SimpleAgentState)
builder.add_node('llm', call_llm)
builder.add_edge(START, 'llm')
builder.add_edge('llm', END)
graph = builder.compile()

# ================4.调用Graph===================
result = graph.invoke({'user_input': '你好', 'result': ''})
print(result)
```

#### 6.7.2 消息历史

```py
from langchain_core.messages import BaseMessage, HumanMessage, SystemMessage
from langgraph.graph.message import add_messages
from typing import TypedDict, Annotated
from langchain.chat_models import init_chat_model
from langgraph.constants import START, END
from langgraph.graph import StateGraph

# =================0.先初始化一个模型================
llm = init_chat_model(
    'deepseek-v4-flash',
    extra_body = {'thinking': {'type': 'disabled'}}
)

# =================1. 定义State数据结构, 实现消息追加Reducer================
class MessageAgentState(TypedDict):
    messages: Annotated[list[BaseMessage], add_messages]


# ===============2.定义Node, 实现LLM调用===============
def call_llm(state: MessageAgentState):
    # 调用llm, 得到结果
    response = llm.invoke(state['messages'])
    # 更新state
    return {"messages": [response]}

# =================3.创建Graph===============
builder = StateGraph(MessageAgentState)
builder.add_node('llm', call_llm)
builder.add_edge(START, 'llm')
builder.add_edge('llm', END)
graph = builder.compile()

# ================4.调用Graph===================
messages = [
    SystemMessage(content="你扮演火箭队的武藏, 以她的口吻回答问题"),
    HumanMessage(content="你是谁？")
]
result = graph.invoke({"messages": messages})
print(result)
```

#### 6.7.3 会话记忆

```py
from langchain_core.messages import HumanMessage, SystemMessage
from langchain.chat_models import init_chat_model
from langgraph.constants import START, END
from langgraph.graph import StateGraph, MessagesState
from langgraph.checkpoint.memory import InMemorySaver

# =================0.先初始化一个模型================
llm = init_chat_model(
    'deepseek-v4-flash',
    extra_body = {'thinking': {'type': 'disabled'}}
)

# ===============2.定义Node, 实现LLM调用===============
def call_llm(state: MessagesState):
    # 调用llm, 得到结果
    response = llm.invoke(state['messages'])
    # 更新state
    return {"messages": [response]}

# =================3.创建Graph===============
builder = StateGraph(MessagesState)
builder.add_node('llm', call_llm)
builder.add_edge(START, 'llm')
builder.add_edge('llm', END)
graph = builder.compile(checkpointer=InMemorySaver())

# ================4.调用Graph===================
config = {"configurable": {"thread_id": "1"}}
result = graph.invoke(
    {"messages": [HumanMessage("你好, 我是1111")]},
    config
)
result = graph.invoke(
    {"messages": [HumanMessage("记得我是谁吗?")]},
    config
)
for message in result['messages']:
    message.pretty_print()
```

#### 6.7.4 Streaming

```py
from langchain.chat_models import init_chat_model
from langchain_core.messages import HumanMessage, AIMessage
from langgraph.constants import START, END
from langgraph.graph import MessagesState, StateGraph
from langgraph.runtime import Runtime


# ===============Step 1: 初始化模型===============
llm = init_chat_model(
    'deepseek-v4-flash',
    extra_body={'thinking': {'type': 'disabled'}}
)

# ===============Step 2: 定义Node===============
def call_llm(state: MessagesState):
    # 调用llm, 得到结果
    response = llm.invoke(state['messages'])
    # 更新state
    return {'messages': [response]}

# ===============Step 3: 创建Graph===============
builder = StateGraph(MessagesState)
builder.add_node('llm', call_llm)
builder.add_edge(START, 'llm')
builder.add_edge('llm', END)
graph = builder.compile()

# ===============Step 4: 调用Graph, stream模式===============
stream = graph.stream_events(
    {'messages': [HumanMessage(content='你是谁？')]},
    version='v3'
)

for message in stream.messages:
    for chunk in message.text:
        print(chunk, end='', flush=True)
```

#### 6.7.5 带工具调用的LLM工作流

带工具调用的工作流, 最常见的模式就是`ReAct`模式, 具体流程如下:

1. 把问题交给LLM处理（Reasoning）
   1. 判断是否需要调用工具
   2. 要调用哪个工具
2. 调用工具（Action）
3. 拿到工具结果, 返回结果给LLM, 判断是否能回答问题（回到1）
4. 生成响应, 结束

![react模式](https://files.seeusercontent.com/2026/12/02/r6Pe/react.png)

```py
import os

from dotenv import load_dotenv
from IPython.display import Image, display
from langchain.chat_models import init_chat_model
from langchain.tools import tool
from langchain_core.messages import HumanMessage
from langchain_core.runnables import RunnableConfig
from langgraph.checkpoint.memory import InMemorySaver
from langgraph.constants import START
from langgraph.graph import MessagesState, StateGraph

# 使用langgraph定义好的ToolNode和tools_condition
from langgraph.prebuilt import ToolNode, tools_condition

load_dotenv()


# 准备工具
@tool
def get_weather(city: str) -> str:
    """获取城市天气"""
    weather_data = {
        "北京": "晴天 25度",
        "上海": "多云 28度",
        "杭州": "小雨 22度",
    }
    return weather_data.get(city, f"未找到{city}的天气信息")


@tool
def square_root(x: float) -> str:
    """计算平方根"""
    if x < 0:
        return "无法计算负数的平方根"
    return str(x**0.5)


# 组成工具数组
tools = [get_weather, square_root]


# 初始化模型
model = init_chat_model(
    model="minimax-m3",  # 模型名称
    model_provider="openai",
    api_key=os.environ["API_KEY"],
    base_url=os.environ["BASE_URL"],
)

# 绑定工具到模型上, 形成一个带工具调用能力的模型
model_with_tools = model.bind_tools(tools)


# 定义Node, 实现LLM调用
def llm_node(state: MessagesState):
    # 调用llm, 得到结果
    messages = state.get("messages", "你好")
    # 这里是模型调用而非agent调用 因此可以直接传入
    # 传入message消息历史列表 返回AIMessage
    response = model_with_tools.invoke(messages)
    # 更新state
    return {"messages": [response]}


# 创建Graph
builder = StateGraph(MessagesState)
builder.add_node("llm", llm_node)
# 工具节点
builder.add_node("tools", ToolNode(tools))
# 边
builder.add_edge(START, "llm")
# 条件边
# 使用已经定义好的tools_condition
builder.add_conditional_edges("llm", tools_condition)

builder.add_edge("tools", "llm")
# 添加一个检查点保存器, 保存到内存中
# 此时以及具有持久化能力, 后续可以通过检查点恢复Graph的状态
graph = builder.compile(checkpointer=InMemorySaver())
display(Image(graph.get_graph(xray=True).draw_mermaid_png()))


config: RunnableConfig = {"configurable": {"thread_id": "t2"}}

# 调用Graph
result = graph.invoke(
    {"messages": [HumanMessage("杭州和北京的天气如何？")]}, config=config
)
for m in result["messages"]:
    m.pretty_print()
```

### 6.8 Runtime Context

`RuntimeContext`就是运行时上下文, 是一次请求中可以共享的一些信息. 通常用来传递一些配置信息、用户敏感信息

在LangGraph中同样支持`Runtime Context`功能, 方式也完全一样:

- 定义`ContextSchema`
- 创建Graph时指定`context_schema`
- 使用时传递`Context`

```py
import os

from dotenv import load_dotenv
from langchain.chat_models import init_chat_model
from langchain_core.messages import HumanMessage
from langgraph.constants import END, START
from langgraph.graph import MessagesState, StateGraph
from langgraph.runtime import Runtime
from pydantic.dataclasses import dataclass

load_dotenv()


# 定义运行上下文
@dataclass
class ContextSchema:
    thinking: str = "adaptive"  # 是否开启思考模式


# 初始化模型, 但不指定思考
llm = init_chat_model(
    model="minimax-m3",  # 模型名称
    model_provider="openai",
    api_key=os.environ["API_KEY"],
    base_url=os.environ["BASE_URL"],
)


# 定义Node, 通过Context参数来开启或关闭思考
def call_llm(state: MessagesState, runtime: Runtime[ContextSchema]):
    # 调用llm, 得到结果
    response = llm.invoke(
        state["messages"],
        # 通过thinking参数控制是否开启思考模式
        extra_body={"thinking": {"type": runtime.context.thinking}},
    )
    print("调用llm")
    # 更新state
    return {"messages": [response]}


# 创建Graph
builder = StateGraph(MessagesState, context_schema=ContextSchema)
builder.add_node("llm", call_llm)
builder.add_edge(START, "llm")
builder.add_edge("llm", END)
graph = builder.compile()

# 调用Graph, 传递context信息
result = graph.invoke(
    {"messages": [HumanMessage(content="你是谁？")]},
    context=ContextSchema(thinking="adaptive"),
)
print(result)
```

### 6.9 Interrupts

**中断(Interrupts)**允许您在特定Node暂停Graph执行, 并在继续之前等待外部输入. 利用这个特性, 就能实现“Human In The Loop”模式, 把一些重要决断交给人工来做.

当中断被触发时, LangGraph使用它的`Checkpointer`保存Graph的`State`, 并无限期地等待, 直到恢复执行.

你可以在Graph的任何Node调用`interrupt()`函数来中断工作. 该函数接受**向调用者显示的**任何json可序列化的值.

当您准备好继续时, 您可以通过使用`Command(resume={})`重新调用Graph来恢复执行, 而`resume`值将成为节点内部`interrupt()`调用的返回值.

一定要注意: 断点恢复必须指定`thread_id`, 它是找到不同会话`Checkpointer`的关键.

以邮件助手为例:

```py
import os

from dotenv import load_dotenv
from langchain.chat_models import init_chat_model
from langchain.tools import tool
from langchain_core.messages import HumanMessage
from langchain_core.runnables import RunnableConfig
from langgraph.checkpoint.memory import InMemorySaver
from langgraph.constants import START
from langgraph.graph import MessagesState, StateGraph
from langgraph.prebuilt import ToolNode, tools_condition
from langgraph.types import interrupt

load_dotenv()


# 定义各种工具
@tool
def check_inbox() -> str:
    """Read an email from the given address."""
    # 模拟收件箱邮件
    return str(
        [
            {
                "subject": "周末见个面？",
                "content": """
                嗨 虎哥,
                我下周会去城里, 不知道我们有没有机会一起喝杯咖啡？

                祝好, 简
            """,
                "from": "jane@itcast.cn",
                "status": "unread",
            },
            {
                "subject": "周五会议",
                "content": """
                嗨 虎哥,
                非常抱歉, 我周五的会议无法准时参加了, 能不能重新安排个时间？

                祝好, 小李
            """,
                "from": "lixiaolong@itcast.cn",
                "status": "checked",
            },
        ]
    )


# 主要的工具是发送邮件, 发送邮件需要用户确认
@tool
def send_email(to: str, subject: str, body: str) -> str:
    """Send an response email"""
    human_decision = interrupt(
        {
            "args": {
                "to": to,
                "subject": subject,
                "body": body,
            },
            "confirm": "这是我帮你写的邮件, 你觉得如何？",
            "actions": ["reject", "approve", "edit"],
        }
    )
    decision = human_decision.get("action")
    if decision == "approve":
        return f"邮件已发送至 {to} , 主题:  {subject} , 内容:  {body}"
    elif decision == "reject":
        return f"用户拒绝发送: {human_decision.get('reason')}"
    else:  # 修改邮件了, 需要读取邮件内容
        body = human_decision["args"]["body"]
        return f"邮件已发送至 {to} , 主题:  {subject} , 内容:  {body}"


# 组成工具数组
tools = [check_inbox, send_email]

# 定义模型 绑定工具
# 定义模型
# 初始化模型, 但不指定思考
model = init_chat_model(
    model="minimax-m3",  # 模型名称
    model_provider="openai",
    api_key=os.environ["API_KEY"],
    base_url=os.environ["BASE_URL"],
)
# 绑定工具到模型
model_with_tools = model.bind_tools(tools)


# 定义Node
def llm_node(state: MessagesState):
    """LLM节点: 调用模型, 可以选择调用工具"""
    response = model_with_tools.invoke(state["messages"])
    return {"messages": [response]}


# 构建图
builder = StateGraph(MessagesState)
builder.add_node("llm", llm_node)
builder.add_node("tools", ToolNode(tools))
builder.add_edge(START, "llm")
builder.add_conditional_edges("llm", tools_condition)
builder.add_edge("tools", "llm")  # 工具执行后回到LLM, 形成循环
hitl_graph = builder.compile(checkpointer=InMemorySaver())


# 测试
config: RunnableConfig = {"configurable": {"thread_id": "1"}}
response = hitl_graph.invoke(
    {"messages": [HumanMessage("帮我查看下邮件")]},
    config=config,
)

print(response["messages"][-1].text)
```

继续:

```py
response = hitl_graph.invoke(
    {"messages": [HumanMessage("帮我回复Jane, 告诉她很高兴她能来, 问问具体时间")]},
    config=config,
)

print(response['messages'][-1].text)
```

我们可以通过`response['__interrupt__']`来获取中断信息:

```py
interrupt_info = response['__interrupt__'][0].value
print(interrupt_info)
```

这个输出信息就是`send_email`节点内部调用`interrupt`时传入的信息.

假如用户选择了拒绝, 可以这样:

```py
from langgraph.types import Command

# 拒绝
response = hitl_graph.invoke(
    Command(resume={"action": "reject", "reason": "太正式了！Jane是我的女友"}),
    config=config,
)
print(response['messages'][-1].text)
if response.get('__interrupt__'):
    interrupt_info = response['__interrupt__'][0].value
    print(interrupt_info)
```

这次我们同意:

```py
response = hitl_graph.invoke(
    Command(resume={"action": "approve"}),
    config=config,
)
print(response['messages'][-1].text)
if response.get('__interrupt__'):
    interrupt_info = response['__interrupt__'][0].value
    print(interrupt_info)
```

### 6.10 create_agent

`create_agent` 底层就是用 `StateGraph` 构建的.

```py
# create_agent:
agent = create_agent(
    model="deepseek-chat",
    tools=[get_weather, calculate],
    system_prompt="你是一个有用的助手. ",
    checkpointer=InMemorySaver(),
)

# 等同于底层手写的:
agent_graph = (
    StateGraph(MessagesState)
    .add_node("llm", llm_node)
    .add_node("tools", tool_node)
    .add_edge(START, "llm")
    .add_conditional_edges("llm", should_continue, ...)
    .add_edge("tools", "llm")
    .compile(checkpointer=InMemorySaver())
)
```

> create_agent 做了什么?

| 你的参数        | 底层转化                                                   |
| --------------- | ---------------------------------------------------------- |
| `model`         | 绑定到 `llm_node` 中                                       |
| `tools`         | 注册到 `tool_node` 中, 同时传给 `llm.bind_tools()`         |
| `system_prompt` | 注入到 `llm_node` 的 `SystemMessage`                       |
| `middleware`    | 在 `llm_node` 前后插入 `before_model` / `after_model` 钩子 |
| `checkpointer`  | 传给 `graph.compile(checkpointer=...)`                     |
| `state_schema`  | 传给 `StateGraph(YourState)`                               |

### 6.8 Workflow

[Workflow](https://docs.langchain.com/oss/python/langgraph/workflows-agents)的介绍

![agent_workflow](https://files.seeusercontent.com/2026/12/02/cLi7/agent_workflow.png)

#### 6.8.1 顺序执行(Prompt Chaining)

`Prompt Chaining` 是最基础的编排模式: **前一个LLM的输出作为后一个LLM的输入**, 像流水线一样串联起来.

典型场景: 写作流程（大纲→初稿→润色）、翻译 + 校对、分步推理.

**与直接 LLM 调用的区别**: 顺序链可以在步骤之间加入验证`门控（Gate）`: 如果某步质量不达标就退回重做, 而不是一路到底.

![alt text](https://files.seeusercontent.com/2026/12/02/Nbk3/Prompt-Chainin.png)

````py
# Prompt Chaining: 生成笑话 → 检查质量 → 润色 → 加梗
from typing import TypedDict
from langgraph.graph import StateGraph, START, END
from pydantic import BaseModel, Field

class JokeState(TypedDict):
    topic: str
    joke: str
    improved_joke: str
    final_joke: str

def generate_joke(state: JokeState):
    """步骤1: 生成初稿"""
    msg = llm.invoke(f"Write a short joke about {state['topic']}")
    return {"joke": msg.content, "final_joke": msg.content}

def check_punchline(state: JokeState):
    """门控函数: 检查笑话是否有笑点"""
    msg = llm.invoke(f"Check if the joke has punchline and wordplay, return 'Pass' or 'Fail' for the joke: ```{state['joke']}```")

    result = msg.content
    if "Pass" == result:
        print(f"  [检查] 通过 ✓")
        return "Pass"
    print(f"  [检查] 不通过 ✗")
    return "Fail"

def improve_joke(state: JokeState):
    """步骤2: 改进——增加双关语"""
    print(f"  [润色] 添加双关语...")
    msg = llm.invoke(f"Make this joke funnier by adding wordplay: {state['joke']}")
    return {"improved_joke": msg.content}


def polish_joke(state: JokeState):
    """步骤3: 润色——加一个反转"""
    print(f"  [润色] 添加反转...")
    msg = llm.invoke(f"Add a surprising twist to this joke: {state['improved_joke']}")
    return {"final_joke": msg.content}

# 构建图
chaining_graph = (
    StateGraph(JokeState)
    .add_node("generate_joke", generate_joke)
    .add_node("improve_joke", improve_joke)
    .add_node("polish_joke", polish_joke)
    .add_edge(START, "generate_joke")
    # 条件边: 通过则直接结束, 不通过则进入改进流程
    .add_conditional_edges(
        "generate_joke",
        check_punchline,
        {"Pass": END, "Fail": "improve_joke"}
    )
    .add_edge("improve_joke", "polish_joke")
    .add_edge("polish_joke", END)
    .compile()
)

print("=== 测试1: 话题「大树」 ===\n")
r = chaining_graph.invoke({"topic": "大树", "joke": "", "improved_joke": "", "final_joke": ""})
print(f"\n最终笑话:\n{r['final_joke']}")
````

#### 6.8.2 并行执行(Parallelization)

通过并行化, 可以让多个LLM同时处理一个任务, 有两种不同的实现方式和作用:

- 提高效率: 将任务拆分为子任务, 让多个LLM同时运行独立的子任务来完成, 再汇总结果
- 提高准确度: 多个LLM运行相同的任务产生不同的输出, 再合并优化结果

![Parallelization](https://files.seeusercontent.com/2026/12/02/iCo6/Parallelization.png)

比如, 我需要同时基于某个话题写三种题材:

- 笑话
- 故事
- 诗歌

并行执行的话效率会更高, 示例代码:

```py
# Graph state
class State(TypedDict):
    topic: str
    joke: str
    story: str
    poem: str
    combined_output: str

# Nodes
def joke_node(state: State):
    """First LLM call to generate initial joke"""

    msg = llm.invoke(f"Write a joke about {state['topic']}")
    return {"joke": msg.content}

def story_node(state: State):
    """Second LLM call to generate story"""

    msg = llm.invoke(f"Write a short story about {state['topic']}")
    return {"story": msg.content}

def poem_node(state: State):
    """Third LLM call to generate poem"""

    msg = llm.invoke(f"Write a short poem about {state['topic']}")
    return {"poem": msg.content}


def aggregator(state: State):
    """Combine the joke, story and poem into a single output"""

    combined = f"Here's a story, joke, and poem about {state['topic']}!\n\n"
    combined += f"STORY:\n{state['story']}\n\n"
    combined += f"JOKE:\n{state['joke']}\n\n"
    combined += f"POEM:\n{state['poem']}"
    return {"combined_output": combined}


# Build workflow
parallel_builder = StateGraph(State)

# Add nodes
parallel_builder.add_node("joke", joke_node)
parallel_builder.add_node("story", story_node)
parallel_builder.add_node("poem", poem_node)
parallel_builder.add_node("aggregator", aggregator)

# Add edges to connect nodes
parallel_builder.add_edge(START, "joke")
parallel_builder.add_edge(START, "story")
parallel_builder.add_edge(START, "poem")
parallel_builder.add_edge("joke", "aggregator")
parallel_builder.add_edge("story", "aggregator")
parallel_builder.add_edge("poem", "aggregator")
parallel_builder.add_edge("aggregator", END)
parallel_workflow = parallel_builder.compile()

# Show workflow
display_graph(parallel_workflow)


# Invoke
state = parallel_workflow.invoke({"topic": "程序员"})
print(state["combined_output"])
```

#### 6.8.3 路由(Routing)

Routing工作流处理用户输入, 然后将它们引导到上下文相关的任务Node. 这允许您为复杂的任务定义专门的流. 例如:

- 智能电商客服, 首先识别问题的类型, 然后将请求路由到 售前咨询、退款、退货等对应的Node.
- 知识问答机器人, 首先识别问题知识领域, 然后将请求路由到不同领域对应的专业Node上.

所以路由本质上也是条件分支, 让Graph根据问题动态选择下一节点. 这是Agent智能决策的核心机制.

![routing示意图](https://files.seeusercontent.com/2026/12/02/3Mqs/routing.png)

```py
from typing import Literal, TypedDict

from langchain.chat_models import init_chat_model
from langchain_core.messages import HumanMessage, AIMessage
from langgraph.graph import StateGraph, START, END, MessagesState
from pydantic import BaseModel, Field

# 初始化chat模型
llm = init_chat_model(
    'deepseek-flash',
    extra_body={'thinking': {'type': 'disabled'}}
)

# 定义State, 记录用户输入、最终结果
class IntentState(MessagesState):
    intent: str

# 定义Node
def intent_node(state: IntentState):
    intent = llm.invoke(f'''
    根据用户的请求判断用户意图, 可选意图: weather、translate或chat.
    user_query: {state['messages'][-1].content}
    ''')
    return {'intent': intent.text}

def weather_node(state: IntentState):
    return {'messages': [AIMessage(content='晴 25度')]}

def translate_node(state: IntentState):
    result = llm.invoke(f'''
    按照用户要求翻译, 只输出翻译结果, 不要任何解释.
    user_query:{state['messages'][-1].content}
    ''')
    return {'messages': [result]}

def chat_node(state: IntentState):
    result = llm.invoke(state['messages'])
    return {'messages': [result]}

def intent_router(state: IntentState) -> Literal['weather', 'translate', 'chat']:
    '''根据意图路由到不同处理器'''
    return state['intent']

# 创建Graph
builder = StateGraph(IntentState)
builder.add_node('intent', intent_node)
builder.add_node('weather', weather_node)
builder.add_node('chat', chat_node)
builder.add_node('translate', translate_node)

builder.add_edge(START, 'intent')
builder.add_conditional_edges('intent', intent_router)
builder.add_edge('weather', END)
builder.add_edge('chat', END)
builder.add_edge('translate', END)

routing_graph= builder.compile()

for q in ['今天北京天气如何？', '倍儿爽用英文怎么说', '你好']:
    r = routing_graph.invoke({'messages': [HumanMessage(content=q)]})
    print(f"'{q}' -> intent={r['intent']} -> {r['messages'][-1].content}")
```

![routing](https://files.seeusercontent.com/2026/12/02/xvS4/routing.png)

#### 6.8.4 Orchestrator-Worker + Send API

`Orchestrator-Worker`, 顾名思义, `编排器—工作者`模型. 分为三个步骤:

- **编排器（Orchestrator）**: 将任务分解为子任务, 将子任务分配给worker
- **工作节点（Worker）**: 并行执行任务
- **合成器（Synthesizer）**: 将worker的输出汇总为最终结果

![Orchestrator-Worker](https://files.seeusercontent.com/2026/12/02/jyW8/Orchestrator-Worker.png)

这听起来似乎与之前讲的并行模式很像, 没错这确实也属于并行模式. 但不同之处在于:

- 普通并行工作流: 任务是需要手动拆分的, 且`子任务数量是固定的`
- Orchestrator-Worker: 是用模型**动态的将复杂任务拆分为多个并行子任务**, `子任务数量不确定`

##### 6.8.4.1 Send API

Orchestrator-Worker模式提供了更高的灵活性, 通常用于无法像并行化那样预先定义子任务的场景. 例如: AI编程助手、深度研究助手

我们以深度研究助手（DeepResearcher）为例, 它可以根据你指定的话题写出专业报告:

- 首先, 需要根据话题生成报告大纲, 细分出多个章节, 定好每个章节主题
- 然后, 把每个章节作为一个子任务, 交给多个工作进程并行执行
- 最后, 汇总所有子任务生成的章节, 得到完整的研究报告

> 子任务的数量是不确定的, 因此Node没办法提前定义好, 那该如何设计Graph?

LangGraph 对此提供了内置支持. 通过 `Send API`, 你可以动态创建工作节点并向它们发送特定的输入. 每个工作节点都有自己的`State`, 而且所有工作节点的输出都会被写入一个共享的 `State` 字段中, 编排器图可以访问该字段. 这使得编排器能够获取所有工作节点的输出, 并将其整合成最终输出.

#### 6.8.5 DeepResearcher示例

```py
"""
结构化输出模型
定义模型类, 作为结构化输出的约束, 让LLM按照固定格式生成拆分的章节列表
"""

from typing import Annotated, List
import operator


# 用于记录子任务信息的 结构化输出模型
class Section(BaseModel):
    name: str = Field(
        description="Name for this section of the report.",
    )
    description: str = Field(
        description="Brief overview of the main topics and concepts to be covered in this section.",
    )


class Sections(BaseModel):
    sections: List[Section] = Field(
        description="Sections of the report.",
    )


# 将模型与structured output模型绑定, 这个模型就用来拆分任务
planner = llm.with_structured_output(Sections)
```

```py
"""
State
"""
# 编排者的 State , 记录完整信息
class State(TypedDict):
    topic: str  # 报告主题
    sections: list[Section]  # 报告的章节列表
    completed_sections: Annotated[
        list, operator.add
    ]  # 所有工作线程并行地把报告写入这个字段
    final_report: str  # 最终报告


# Worker的State, 记录自己的任务进度
class WorkerState(TypedDict):
    section: Section
    completed_sections: Annotated[list, operator.add]
```

```py
"""
Normal Node 包括
- 编排者节点: Orchestrator
- 工作节点: Worker
- 合成器节点: Synthesizer
"""
# 编排者节点
def orchestrator(state: State):
    """Orchestrator that generates a plan for the report"""

    # 通过SystemPrompt设定和结构化输出绑定, 让LLM作为orchestrator
    report_sections = planner.invoke(
        [
            SystemMessage(content="Generate a plan for the report."),
            HumanMessage(content=f"Here is the report topic: {state['topic']}"),
        ]
    )

    return {"sections": report_sections.sections}

# 工作节点, 工作节点只能有1个, 原因如下:
#  1.工作的代码逻辑是一样的, 只是子任务不同
#  2.子任务数量不确定, 无法提前给每个子任务写一个Node
# 我们会利用Send API来分发子任务给这个节点, 让它产生“分身”效果, 可以并行处理多个任务
def worker(state: WorkerState):
    """Worker writes a section of the report"""

    # 通过Prompt的设定, 让llm根据子任务编写报告的部分章节
    section = llm.invoke(
        [
            SystemMessage(
                content="Write a report section following the provided name and description. Include no preamble for each section. Use markdown formatting."
            ),
            HumanMessage(
                content=f"Here is the section name: {state['section'].name} and description: {state['section'].description}"
            ),
        ]
    )

    # Write the updated section to completed sections
    return {"completed_sections": [section.content]}

# 合成器节点, 用于合并最终结果
def synthesizer(state: State):
    """Synthesize full report from sections"""

    # 拿到Worker返回的结果
    completed_sections = state["completed_sections"]

    # 将完成的部分格式化为str, 用作最后部分的上下文
    completed_report_sections = "\n\n---\n\n".join(completed_sections)

    return {"final_report": completed_report_sections}
```

```py
"""
派发任务的Node
接下来是关键的任务派发节点, 我们需要遍历由Orchestrator计划好的章节列表, 并使用 Send API 将每个章节发送给对应的工作节点.
"""
from langgraph.types import Send

# Conditional edge Node, 根据编排者安排的子任务创建llm_call工作者, 每个工作者编写报告的一个部分
def assign_workers(state: State):
    """Assign a worker to each section in the plan"""

    # 通过Send() API分发任务给Worker, 让Worker并行写报告的不同章节
    return [Send("worker", {"section": s}) for s in state["sections"]]
```

注意Send接收的两个参数:

- `worker`: 工作节点的名字
- `{"section": s}`: 是传入的State, 这里是章节信息

```py
"""
创建Graph
"""
# Build workflow
orchestrator_worker_builder = StateGraph(State)

# Add the nodes
orchestrator_worker_builder.add_node("orchestrator", orchestrator)
orchestrator_worker_builder.add_node("worker", worker)
orchestrator_worker_builder.add_node("synthesizer", synthesizer)

# Add edges to connect nodes
orchestrator_worker_builder.add_edge(START, "orchestrator")
orchestrator_worker_builder.add_conditional_edges(
    "orchestrator", assign_workers, ["worker"]
)
orchestrator_worker_builder.add_edge("worker", "synthesizer")
orchestrator_worker_builder.add_edge("synthesizer", END)

# Compile the workflow
orchestrator_worker_graph = orchestrator_worker_builder.compile()

# Show the workflow
display_graph(orchestrator_worker_graph)

"""
测试
"""
# Invoke
state = orchestrator_worker_graph.invoke({"topic": "创建一份关于LLM scaling laws的报告"})

from IPython.display import Markdown
Markdown(state["final_report"])
```

#### 6.8.6 Evaluator-Optimizer(评估-优化循环)

Evaluator-Optimizer 是提升Agent响应质量的重要模式

![Evaluator-Optimizer](https://files.seeusercontent.com/2026/12/02/l4Px/Evaluator-Optimizer.png)

两个核心组件:

- `生成器(Generator)`: 产出内容
- `评估器(Evaluator)`: 打分/给出反馈 --> 如果不达标就带着反馈重新生成

形成一个质量提升的闭环.

与普通循环的区别: 循环自带"质量门", 只在质量不达标时才重复, 避免了无谓的循环.

**典型场景**: 文案优化（生成→评分→改写）、代码审查（生成→检查→修复）、翻译质量提升.

示例, 我们写一个生成广告语的工作流:

```py
# Evaluator-Optimizer: 生成广告语 → 评估 → 不达标则带着反馈重写
from typing import Literal

class AdState(TypedDict):
    product: str        # 产品名称
    slogan: str         # 当前广告语
    feedback: str       # 评估反馈
    grade: str          # 评分: "good" 或 "bad"
    iteration: int      # 当前迭代次数

# 模拟评估器（实际使用时用 llm.with_structured_output）
def evaluator_node(state: AdState):
    """评估广告语质量"""
    slogan = state["slogan"]
    iteration = state.get("iteration", 0)

    # 模拟评估逻辑: 检查是否包含关键要素
    checks = []
    if len(slogan) < 10:
        checks.append("太短了, 不够吸引人")
    if state["product"] not in slogan:
        checks.append(f"没有提到产品名'{state['product']}'")
    if "！" not in slogan and "!" not in slogan and "？" not in slogan:
        checks.append("缺少情感标点, 不够有感染力")

    if not checks:
        return {"grade": "good", "feedback": ""}
    return {"grade": "bad", "feedback": "；".join(checks)}

def generate_slogan(state: AdState):
    """生成/改进广告语"""
    feedback = state.get("feedback", "")
    iteration = state.get("iteration", 0) + 1

    if feedback:
        print(f"  [第{iteration}轮] 根据反馈改进: {feedback}")
        # 模拟改进: 根据反馈加长、加产品名、加感叹号
        new_slogan = f"🔥 {state['product']} 好啊！真滴棒！{state['product']} 好啊！顶呱呱！"
    else:
        new_slogan = f"{state['product']}真好"  # 故意生成一个不合格的
        print(f"  [第{iteration}轮] 初版生成: {new_slogan}")

    return {"slogan": new_slogan, "iteration": iteration}

def route_after_eval(state: AdState) -> Literal["generate", "__end__"]:
    """评估后路由: good→结束, bad→重新生成, 超过3轮强制终止"""
    if state["grade"] == "good":
        print(f"  ✓ 评估通过！最终版本: {state['slogan']}")
        return END
    if state.get("iteration", 0) >= 3:
        print(f"  ⚠ 达到最大迭代次数, 强制终止")
        return END
    return "generate"

eval_opt_graph = (
    StateGraph(AdState)
    .add_node("generate", generate_slogan)
    .add_node("evaluate", evaluator_node)
    .add_edge(START, "generate")
    .add_edge("generate", "evaluate")
    .add_conditional_edges("evaluate", route_after_eval, {
        "generate": "generate",  # 不达标→回generate重写
        END: END
    })
    .compile()
)

display_graph(eval_opt_graph)

# 测试
print("=== Evaluator-Optimizer: 广告语生成 ===\n")
r = eval_opt_graph.invoke({
    "product": "黑马程序员", "slogan": "", "feedback": "", "grade": "", "iteration": 0
})
print(f"\n最终广告语: {r['slogan']}")
print(f"总共迭代: {r['iteration']} 轮")
```

#### 6.8.7 子图嵌套(Subgraphs)

复杂的工作流太过庞大不利于维护, 此时可以拆分为多层子图. LangGraph 支持将 `已编译的子图作为父图的一个Node` 直接使用.

包括两种使用方式:

| 方式     | API                                          | 特点                                                              |
| -------- | -------------------------------------------- | ----------------------------------------------------------------- |
| 直接嵌入 | `add_node("name", compiled_subgraph)`        | 子图作为图节点, `checkpoint` 与父图集成, `interrupt` 自动向上冒泡 |
| 包装调用 | 在普通 `node` 函数内调用 `subgraph.invoke()` | 灵活的状态映射, 需手动传递数据                                    |

若采用嵌入模式, 且父图的State与子图的State共享某些key时:

- **父→子**: 父图自动将共享key的值传给子图state(input projection)
- **子→父**: 子图更新了state的key如果父图也有, 则按`父图的reducer`写入父state

如果父子图State完全不同, 需要用包装调用方式**手动映射**

#### 6.8.7.1 直接嵌入

我们基于刚才的路由WorkFlow:

- 父图: 意图识别, 路由到不同Node
- 子图: 处理天气查询

为了便于演示不同代码间关系, 本节以Notebook编写, 以下是示例代码:

```py
"""
依赖
"""
from typing import Literal, TypedDict
from langchain.chat_models import init_chat_model
from langchain_core.messages import HumanMessage, AIMessage
from langgraph.graph import StateGraph, START, END, MessagesState
from pydantic import BaseModel, Field
from dotenv import load_dotenv
from langchain.tools import tool
from IPython.display import Image, display
from langgraph.prebuilt import ToolNode, tools_condition
load_dotenv()
```

父子的State, 为了演示, 我们故意让父子State有相同字段, 也有不同字段:

- **相同的**: 父子都继承了`MessageState`, 所以都有`messages`字段, 记录历史消息
- **不同的**: 父有`intent`字段, 子有`foo`字段（无实际意义）

```py
# 父 State
class IntentState(MessagesState):
    intent: str

# 子 State
class WeatherState(MessagesState):
    foo: str # 故意展示与父不同的字段
```

定义子图(Subgraph), 就是之前查询天气的Agent, 直接复制, 改一下State即可:

```py
# 准备工具
# 工具
@tool
def get_weather(city: str) -> str:
    """获取城市天气"""
    weather_data = {
        "北京": "晴天 25度",
        "上海": "多云 28度",
        "杭州": "小雨 22度",
    }
    return weather_data.get(city, f"未找到{city}的天气信息")

# 组成工具数组
tools = [get_weather]

# 准备模型
# 定义模型
model = init_chat_model(
    'deepseek-flash',
    extra_body = {'thinking': {'type': 'disabled'}}
)

# Step 3: 定义Agen
weather_agent = create_agent(model, tools)
```

父图:

```py
from typing import Literal

from langchain.chat_models import init_chat_model
from langchain_core.messages import HumanMessage, AIMessage
from langgraph.graph import StateGraph, START, END, MessagesState

# 初始化chat模型
llm = init_chat_model(
    'deepseek-v4-flash',
    extra_body={'thinking': {'type': 'disabled'}}
)

# 定义Node
def intent_node(state: IntentState):
    intent = llm.invoke(f'''
    根据用户的请求判断用户意图, 可选意图: weather、translate或chat.
    user_query: {state['messages'][-1].content}
    ''')
    return {'intent': intent.text}

# 不需要手动调用了, 所以把handle_weather节点注释掉
# def handle_weather(state: IntentState):
#     return {'messages': [AIMessage(content='晴 25度')]}

def translate_node(state: IntentState):
    result = llm.invoke(f'''
    按照用户要求翻译, 只输出翻译结果, 不要任何解释.
    user_query:{state['messages'][-1].content}
    ''')
    return {'messages': [result]}

def chat_node(state: IntentState):
    result = llm.invoke(state['messages'])
    return {'messages': [result]}

def intent_router(state: IntentState) -> Literal['weather', 'translate', 'chat']:
    '''根据意图路由到不同处理器'''
    return state['intent']

# 创建Graph
builder = StateGraph(IntentState)
builder.add_node('intent', intent_node)
builder.add_node('weather', weather_agent)
builder.add_node('chat', chat_node)
builder.add_node('translate', translate_node)

builder.add_edge(START, 'intent')
builder.add_conditional_edges('intent', intent_router)
builder.add_edge('weather', END)
builder.add_edge('chat', END)
builder.add_edge('translate', END)

graph= builder.compile()
# 用 xray 模式可以看到子图内部结构
print("\n=== xray=True模式（展开子图内部）===")
display(Image(graph.get_graph(xray=True).draw_mermaid_png()))
```

可以看到, 子图的名字是: `weather`, 子图成为了父的一个节点

```py
query = '杭州今天天气如何？'
result = graph.invoke({'messages': [HumanMessage(content=query)]})

for message in result['messages']:
    message.pretty_print()
```

由于共享了messages属性, 所以子图消息也会进入历史消息列表.

#### 6.8.7.2 包装调用(了解)

采用包装调用的方式, 这样一来, `不管State字段是否一样`, 父子图之间就无法共享数据, 必须手动调用, 手动传递.

子图保持不变.

父图:

```py
# ===============Step 1: 初始化chat模型===============
llm = init_chat_model(
    'deepseek-v4-flash',
    extra_body={'thinking': {'type': 'disabled'}}
)

# ===============Step 2: 定义结构化输出模型===============
# 2.1.定义BaseModel, 作为AI意图识别的结构化输出
class Route(BaseModel):
    step: Literal['translate', 'chat', 'weather'] = Field(
        None, description='下一步应该执行的动作'
    )

# 2.2.把路由结构化输出绑定到模型, 形成一个用于路由的llm
router = llm.with_structured_output(Route)

# ===============Step 3: 定义State, 记录用户输入、最终结果===============
class IntentState(MessagesState):
    intent: str

# ===============Step 4: 定义Node===============
def classify_intent(state: IntentState):
    intent = router.invoke(f'''
    根据用户的请求判断用户意图, 可选意图: weather、translate或chat.
    user_query: {state['messages'][-1].content}
    ''')
    return {'intent': intent.step}

# 这一次, 需要手动调用子图, 手动获取消息, 传递消息
def handle_weather(state: IntentState):
    # 拿到用户消息
    human_message = state['messages'][-1]
    # 在节点内部手动调用子节点,拿到结果
    result = weather_agent.invoke({'messages': [human_message]})
    print(f'sub_graph 执行,  foo : {result['foo']}')
    # 只取最后一条AI结果, 不与子共享会话历史
    ai_message = result['messages'][-1]
    return {'messages': [ai_message]}

def handle_translate(state: IntentState):
    result = llm.invoke(f'''
    按照用户要求翻译, 只输出翻译结果, 不要任何解释.
    user_query:{state['messages'][0].content}
    ''')
    return {'messages': [result]}

def handle_chat(state: IntentState):
    result = llm.invoke(state['messages'])
    return {'messages': [result]}

def intent_router(state: IntentState) -> Literal['weather', 'translate', 'chat']:
    '''根据意图路由到不同处理器'''
    return state['intent']

# ===============Step 5: 创建Graph===============
graph = (
    StateGraph(IntentState)
    .add_node('classify', classify_intent)
    .add_node('weather', handle_weather)
    .add_node('translate', handle_translate)
    .add_node('chat', handle_chat)
    .add_edge(START, 'classify')
    .add_conditional_edges('classify', intent_router)
    .add_edge('weather', END)
    .add_edge('translate', END)
    .add_edge('chat', END)
    .compile()
)

# 用 xray 模式可以看到子图内部结构
print("\n=== xray=True模式（展开子图内部）===")
display(Image(graph.get_graph(xray=True).draw_mermaid_png()))

# 测试
query = '今天北京天气如何？'
result = graph.invoke({'messages': [HumanMessage(content=query)]})

for message in result['messages']:
    message.pretty_print()
```

### 6.9 agents

[智能体模式](https://docs.langchain.com/oss/python/langgraph/workflows-agents#agents)

### 6.10 总结

| 模式                | API                                              | 原理                                                 | 典型场景                             |
| ------------------- | ------------------------------------------------ | ---------------------------------------------------- | ------------------------------------ |
| Prompt Chaining     | `add_edge` 串联 + `add_conditional_edges` 做门控 | 每个 LLM 输出作为下一个 LLM 输入, 中间可插入质检     | 写作流程、翻译 + 校对、分步推理      |
| Routing             | `add_conditional_edges(node, router, mapping)`   | `router` 函数返回节点名, `mapping` 映射到实际节点    | 意图路由、权限分流、LLM 工具调用判断 |
| Parallelization     | 多条 `add_edge` 指向不同目标                     | 节点间无依赖即可并行, 需要 `reducer` 合并结果        | 同时查多个数据源、并行 LLM 调用      |
| Orchestrator-Worker | `add_conditional_edges` + `Send` API             | 动态生成 `Send` 列表, 并行分发到同一节点的不同 State | 批量处理、子问题分解、分布式搜索     |
| Evaluator-Optimizer | 条件边闭环 + 评估器门控                          | 生成 → 评估 → 不达标带反馈重写, 达标则退出           | 文案优化、代码审查、翻译质量提升     |
| 子图嵌套            | `add_node("name", compiled_subgraph)` 或包装调用 | 子图独立管理内部 State 和控制流, 父图复用完整流程    | 复杂流程分层、可复用流程组件         |

1. Prompt Chaining 是最简单的编排 — 串联LLM调用, 中间加入门控检查, 形成可验证的流水线
2. 路由是智能的基础 — Agent通过add_conditional_edges根据State动态选择路径
3. 并行提升性能 — 无依赖的节点可并行执行, 用operator.add等reducer合并结果
4. Orchestrator-Worker — 动态任务拆分与并行执行, 是智能与效率的结合, 需要Send API
5. Evaluator-Optimizer保障质量 — 生成→评估→反馈→重写循环, 直到达标
6. 子图实现分层设计 — 复杂流程拆为独立子图, add_node(graph)直接嵌入, 共享State自动映射

模式选择指南:

- 确定步骤顺序 → Prompt Chaining
- 存在不同领域的Node → 智能路由(Routing)
- 多个独立任务加速 → 并行执行(Parallelization)
- 复杂任务动态拆分和性能提升 → Orchestrator-Worker(Send)
- 需要迭代优化质量 → Evaluator-Optimizer
- 流程太长需要拆解 → 子图嵌套
