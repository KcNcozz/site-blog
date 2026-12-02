<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, shallowRef, watch } from "vue";
import { onContentUpdated, useData } from "vitepress";
import { data } from "../knowledge.data";
import { normalizeArticlePath } from "../reading-history";
import { chapterBookmarkKey, toggleChapterBookmark, useChapterBookmarks, type ChapterBookmark } from "../chapter-bookmarks";
import "../styles/chapter-bookmarks.css";

interface ChapterControl {
  heading: HTMLElement;
  key: string;
  bookmark: ChapterBookmark;
}

const { page } = useData();
const bookmarks = useChapterBookmarks();
const controls = shallowRef<ChapterControl[]>([]);
const saved = computed(() => new Set(bookmarks.value.map(chapterBookmarkKey)));
let mounted = false;

function updateHeadings() {
  void nextTick(() => {
    if (!mounted) return;
    const path = normalizeArticlePath(page.value.relativePath);
    const article = data.articles.find((entry) => normalizeArticlePath(entry.url) === path);
    if (!article) {
      controls.value = [];
      return;
    }

    const headings = document.querySelectorAll<HTMLElement>(".VPDoc .vp-doc :is(h2, h3, h4)[id]");
    controls.value = Array.from(headings).flatMap((heading) => {
      const title = Array.from(heading.childNodes)
        .filter((node) => !(node instanceof Element && node.matches(".header-anchor, .kb-chapter-bookmark-toggle")))
        .map((node) => node.textContent ?? "").join("").trim();
      if (!title) return [];
      const bookmark = { url: article.url, anchor: heading.id, title, articleTitle: article.title };
      return [{ heading, key: chapterBookmarkKey(bookmark), bookmark }];
    });
  });
}

onContentUpdated(updateHeadings);
watch(() => page.value.relativePath, updateHeadings);
onMounted(() => {
  mounted = true;
  updateHeadings();
});
onBeforeUnmount(() => { mounted = false; });
</script>

<template>
  <Teleport v-for="{ heading, key, bookmark } in controls" :key="key" :to="heading">
    <button
      type="button"
      class="kb-chapter-bookmark-toggle"
      :aria-label="`收藏章节：${bookmark.title}`"
      :aria-pressed="saved.has(key)"
      :title="saved.has(key) ? '取消收藏本节' : '收藏本节'"
      @click="toggleChapterBookmark(bookmark)"
    >
      <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
        <path d="M6 4h12v16l-6-4-6 4z" />
      </svg>
    </button>
  </Teleport>
</template>
