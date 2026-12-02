import { onMounted, onUnmounted, readonly, shallowRef } from "vue";
import { normalizeArticlePath } from "./reading-history";

export interface ChapterBookmark {
  url: string;
  anchor: string;
  title: string;
  articleTitle: string;
}

const storageKey = "knowledge-chapter-bookmarks";
const bookmarks = shallowRef<ChapterBookmark[]>([]);
let unsavedChanges = false;

export function chapterBookmarkKey({ url, anchor }: Pick<ChapterBookmark, "url" | "anchor">) {
  return JSON.stringify([normalizeArticlePath(url), anchor]);
}

function isBookmark(value: unknown): value is ChapterBookmark {
  if (!value || typeof value !== "object") return false;
  const bookmark = value as Partial<ChapterBookmark>;
  return typeof bookmark.url === "string" && bookmark.url.startsWith("/src/")
    && typeof bookmark.anchor === "string" && bookmark.anchor.length > 0
    && typeof bookmark.title === "string" && typeof bookmark.articleTitle === "string";
}

function loadBookmarks() {
  if (unsavedChanges) return;
  try {
    const value: unknown = JSON.parse(window.localStorage.getItem(storageKey) ?? "[]");
    const unique = new Map<string, ChapterBookmark>();
    if (Array.isArray(value)) {
      for (const entry of value) {
        if (isBookmark(entry)) unique.set(chapterBookmarkKey(entry), entry);
      }
    }
    bookmarks.value = [...unique.values()];
  } catch {
    // Keep the session's bookmarks if storage is unavailable or cannot be read.
  }
}

function saveBookmarks(next: ChapterBookmark[]) {
  bookmarks.value = next;
  try {
    window.localStorage.setItem(storageKey, JSON.stringify(next));
    unsavedChanges = false;
  } catch {
    unsavedChanges = true;
  }
}

export function toggleChapterBookmark(bookmark: ChapterBookmark) {
  if (typeof window === "undefined") return;
  loadBookmarks();
  const key = chapterBookmarkKey(bookmark);
  const remaining = bookmarks.value.filter((entry) => chapterBookmarkKey(entry) !== key);
  saveBookmarks(remaining.length < bookmarks.value.length ? remaining : [bookmark, ...remaining]);
}

export function removeChapterBookmark(bookmark: ChapterBookmark) {
  if (typeof window === "undefined") return;
  loadBookmarks();
  const key = chapterBookmarkKey(bookmark);
  saveBookmarks(bookmarks.value.filter((entry) => chapterBookmarkKey(entry) !== key));
}

export function useChapterBookmarks() {
  function sync(event: StorageEvent) {
    if (event.key === storageKey || event.key === null) loadBookmarks();
  }

  onMounted(() => {
    loadBookmarks();
    window.addEventListener("storage", sync);
  });
  onUnmounted(() => window.removeEventListener("storage", sync));

  return readonly(bookmarks);
}
