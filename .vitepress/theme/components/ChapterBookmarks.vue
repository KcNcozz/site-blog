<script setup lang="ts">
import { computed, nextTick, ref } from "vue";
import { withBase } from "vitepress";
import { data } from "../knowledge.data";
import { normalizeArticlePath } from "../reading-history";
import { chapterBookmarkKey, removeChapterBookmark, useChapterBookmarks, type ChapterBookmark } from "../chapter-bookmarks";

const bookmarks = useChapterBookmarks();
const panel = ref<HTMLDetailsElement>();
const articles = new Map(data.articles.map((article) => [normalizeArticlePath(article.url), article]));
const entries = computed(() => bookmarks.value.map((bookmark) => {
  const article = articles.get(normalizeArticlePath(bookmark.url));
  return {
    bookmark,
    key: chapterBookmarkKey(bookmark),
    title: article?.title ?? bookmark.articleTitle,
    href: article ? withBase(article.url) + "#" + encodeURIComponent(bookmark.anchor) : undefined,
  };
}));

async function remove(bookmark: ChapterBookmark, index: number, event: MouseEvent) {
  const restoreFocus = event.currentTarget === document.activeElement;
  removeChapterBookmark(bookmark);
  if (!restoreFocus) return;
  await nextTick();
  const buttons = panel.value?.querySelectorAll<HTMLButtonElement>("button");
  const target = buttons?.[index] ?? buttons?.[index - 1] ?? panel.value?.querySelector("summary");
  target?.focus();
}
</script>

<template>
  <details ref="panel" class="kb-chapter-bookmarks">
    <summary>章节收藏 <span>{{ entries.length }} 项</span></summary>
    <ul v-if="entries.length">
      <li v-for="({ bookmark, key, title, href }, index) in entries" :key="key">
        <div>
          <a v-if="href" :href="href">{{ bookmark.title }}</a>
          <span v-else>{{ bookmark.title }}</span>
          <span class="kb-chapter-bookmark-source">{{ title }}<template v-if="!href"> · 文章已移除</template></span>
        </div>
        <button type="button" :aria-label="`移除收藏：${bookmark.title}`" @click="remove(bookmark, index, $event)">移除</button>
      </li>
    </ul>
    <p v-else>点击笔记章节标题旁的书签图标，即可在这里找到该章节。</p>
  </details>
</template>
