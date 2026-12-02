<script setup lang="ts">
import DefaultTheme from "vitepress/theme";
import { computed, nextTick, onMounted, provide, ref, watch } from "vue";
import { dataSymbol, getScrollOffset, useData, useRouter } from "vitepress";
import KnowledgeHome from "./components/KnowledgeHome.vue";
import ChapterBookmarkControls from "./components/ChapterBookmarkControls.vue";
import ThemeSettings from "./components/ThemeSettings.vue";
import DocReadingTools from "./components/DocReadingTools.vue";
import ReadingProgress from "./components/ReadingProgress.vue";
import RelatedArticles from "./components/RelatedArticles.vue";
import WorkspaceLayout from "./WorkspaceLayout.vue";
import { data as knowledge } from "./knowledge.data";
import { createKnowledgeNavigation } from "./navigation";
import { useThemePreferences, type ThemePreferences } from "./preferences";

const siteData = useData();
const { frontmatter } = siteData;
const navigation = createKnowledgeNavigation(knowledge);
provide(dataSymbol, {
  ...siteData,
  theme: computed(() => ({ ...siteData.theme.value, ...navigation })),
});
const { preferences } = useThemePreferences();
const router = useRouter();
const initialComponent = router.route.component;
const activeStyle = ref<ThemePreferences["visualStyle"]>("current");
let mounted = false;
let switchSequence = 0;
let fullPageLoad: Promise<void> | undefined;

function scrollToFragment(hash: string) {
  if (!hash) return false;
  let destination: HTMLElement | null = null;
  try { destination = document.getElementById(decodeURIComponent(hash.slice(1))); } catch { /* Invalid fragment. */ }
  if (!destination) return false;
  const padding = Number.parseFloat(getComputedStyle(destination).paddingTop) || 0;
  const top = window.scrollY + destination.getBoundingClientRect().top - getScrollOffset() + padding;
  window.scrollTo({ top: Math.max(0, top), behavior: "instant" });
  return true;
}

async function switchLayout(style: ThemePreferences["visualStyle"], initial = false) {
  const sequence = ++switchSequence;
  const originalUrl = location.href;
  if (style === activeStyle.value) {
    if (initial && location.hash) {
      await nextTick();
      await new Promise<void>(resolve => requestAnimationFrame(() => resolve()));
      if (sequence === switchSequence && originalUrl === location.href) scrollToFragment(location.hash);
    }
    return;
  }
  const oldContent = document.querySelector<HTMLElement>(".VPDoc .vp-doc");
  const headings = Array.from(oldContent?.querySelectorAll<HTMLElement>("h1[id],h2[id],h3[id]") ?? []);
  const anchor = headings.filter(element => element.getBoundingClientRect().top <= 112).at(-1);
  const previousPosition = window.scrollY;
  const saved = anchor ? { id: anchor.id, top: anchor.getBoundingClientRect().top } : undefined;
  const originalPath = router.route.path;

  if (import.meta.env.PROD && initialComponent && router.route.component === initialComponent && !frontmatter.value.knowledgeHome) {
    // VitePress hydrates the first page with static markup from the HTML. Load
    // the full module before the other layout needs to mount that markup anew.
    fullPageLoad ??= router.go(window.location.href).finally(() => { fullPageLoad = undefined; });
    await fullPageLoad;
    await new Promise<void>(resolve => requestAnimationFrame(() => resolve()));
    if (sequence !== switchSequence) return;
  }

  activeStyle.value = style;
  await nextTick();
  await new Promise<void>(resolve => requestAnimationFrame(() => resolve()));
  if (sequence !== switchSequence || originalPath !== router.route.path || originalUrl !== location.href) return;
  if (initial && scrollToFragment(location.hash)) return;

  const target = saved ? document.getElementById(saved.id) : null;
  const top = target && saved ? target.getBoundingClientRect().top + window.scrollY - saved.top : previousPosition;
  window.scrollTo({ top: Math.max(0, top), behavior: "instant" });
  if (!initial) document.querySelector<HTMLButtonElement>(".kb-settings-trigger")?.focus({ preventScroll: true });
}

onMounted(() => {
  mounted = true;
  void switchLayout(preferences.visualStyle, true);
});
watch(() => preferences.visualStyle, (style) => {
  if (mounted) void switchLayout(style);
}, { flush: "sync" });
</script>

<template>
  <WorkspaceLayout v-if="activeStyle === 'workspace'" />
  <div v-else class="kb-classic-layout"><DefaultTheme.Layout>
    <template #nav-bar-content-after><ThemeSettings /></template>
    <template #home-hero-before><KnowledgeHome v-if="frontmatter.knowledgeHome" /></template>
    <template #doc-before><DocReadingTools /><ReadingProgress /></template>
    <template #doc-footer-before><RelatedArticles /></template>
  </DefaultTheme.Layout></div>
  <ChapterBookmarkControls />
</template>
