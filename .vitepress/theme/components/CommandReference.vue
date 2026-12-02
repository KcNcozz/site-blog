<script setup lang="ts">
import { computed, ref } from "vue";
import { withBase } from "vitepress";
import { data as commands } from "../commands.data";

const tools = ["全部", "Git", "Docker"] as const;
const selected = ref<(typeof tools)[number]>("全部");
const query = ref("");
const feedback = ref("");
const visible = computed(() => {
  const terms = query.value.trim().toLowerCase().split(/\s+/);
  return commands.filter(({ tool, task, command }) =>
    (selected.value === "全部" || selected.value === tool)
    && terms.every(term => `${tool} ${task} ${command}`.toLowerCase().includes(term)),
  );
});

async function copyCommand(command: string) {
  try {
    await navigator.clipboard.writeText(command);
    feedback.value = `已复制：${command}`;
  } catch {
    feedback.value = "浏览器未允许复制，请选中命令手动复制。";
  }
}
</script>

<template>
  <div class="cmd-reference">
    <div class="cmd-toolbar">
      <input v-model="query" type="search" aria-label="搜索任务或命令" placeholder="搜索任务或命令" @input="feedback = ''">
      <div class="cmd-filters" role="group" aria-label="筛选工具">
        <button v-for="tool in tools" :key="tool" type="button" :aria-pressed="selected === tool" @click="selected = tool; feedback = ''">{{ tool }}</button>
      </div>
    </div>
    <p role="status" class="cmd-status">{{ feedback }}</p>
    <ul v-if="visible.length" class="cmd-list">
      <li v-for="item in visible" :key="item.href">
        <div class="cmd-title"><strong>{{ item.task }}</strong><a :href="withBase(item.href)" :aria-label="`查看原文：${item.task}`">{{ item.tool }} 原文 ↗</a></div>
        <div class="cmd-example"><code>{{ item.command }}</code><button type="button" :aria-label="`复制命令：${item.command}`" @click="copyCommand(item.command)">复制</button></div>
      </li>
    </ul>
    <p v-else>没有匹配的命令。<button type="button" @click="query = ''; selected = '全部'; feedback = ''">重置筛选</button></p>
  </div>
</template>

<style scoped>
.cmd-reference { margin-block: 1.5rem; }
.cmd-toolbar, .cmd-filters, .cmd-title, .cmd-example { display: flex; align-items: center; gap: .65rem; }
.cmd-toolbar { flex-wrap: wrap; }
.cmd-toolbar input { flex: 1 1 12rem; min-width: 0; padding: .45rem .8rem; border: 1px solid var(--vp-c-divider); border-radius: 6px; }
.cmd-reference button { color: var(--vp-c-brand-1); font: inherit; cursor: pointer; }
.cmd-filters { gap: .15rem; }
.cmd-filters button, .cmd-example button { padding: .3rem .65rem; border-radius: 5px; font-size: .85rem; }
.cmd-filters button[aria-pressed="true"] { background: var(--vp-c-brand-soft); font-weight: 600; }
.cmd-status { margin: .5rem 0; font-size: .85rem; color: var(--vp-c-text-2); overflow-wrap: anywhere; }
.cmd-list { list-style: none; padding: 0; }
.cmd-list li { padding: .9rem 0; border-bottom: 1px solid var(--vp-c-divider); }
.cmd-title, .cmd-example { justify-content: space-between; }
.cmd-title a, .cmd-example button { flex: none; font-size: .85rem; }
.cmd-example { margin-top: .4rem; padding: .35rem .45rem .35rem .8rem; background: var(--vp-c-bg-soft); border-radius: 6px; }
.cmd-example code { padding: 0; background: transparent; white-space: pre-wrap; overflow-wrap: anywhere; user-select: all; }
</style>
