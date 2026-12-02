import type { DefaultTheme } from "vitepress/theme";
import type { KnowledgeData } from "./knowledge.data";

const topicLabels = new Map([
  ["frontend", "前端"], ["backend", "后端"], ["AI", "AI"],
  ["demo", "项目总结"], ["web", "小知识"], ["other", "随便记录"],
]);

const shortcuts = [
  { link: "/src/frontend/base/html.html", text: "前端基础" },
  { link: "/src/frontend/framework/vue3.html", text: "前端框架" },
  { link: "/src/frontend/ESLint OXC Prettier.html", text: "前端工具" },
  { link: "/src/backend/TS后端/NestJS.html", text: "NestJS" },
  { link: "/src/backend/Go/go基础.html", text: "Go" },
  { link: "/src/backend/中间件/docker.html", text: "Docker" },
  { link: "/src/backend/中间件/Mysql从入门到进阶.html", text: "MySQL" },
  { link: "/src/web/git.html", text: "Git" },
  { link: "/src/other/2026年的碎碎念.html", text: "学习日志" },
  { link: "/src/other/装机注意事项.html", text: "装机流程" },
  { link: "/src/other/jianji/达芬奇.html", text: "剪辑技巧" },
];

function encodePath(path: string): string {
  return encodeURI(path).replace(/#/g, "%23").replace(/\?/g, "%3F");
}

export function createKnowledgeNavigation({ articles, topics }: KnowledgeData) {
  const nav: DefaultTheme.NavItem[] = [
    { text: "主页", link: "/" },
    { text: "命令速查", link: "/commands.html" },
  ];
  const sidebar: DefaultTheme.SidebarMulti = {};
  const articlesByUrl = new Map(articles.map((article) => [article.url, article]));

  for (const topic of topics) {
    const label = topicLabels.get(topic.id) ?? topic.label;
    const entries = articles.filter((article) => article.category === topic.id);
    const sections = topic.groups.map((group) => ({
      text: group.label,
      items: entries.filter((article) => article.groupId === group.id)
        .map((article) => ({ text: article.title, link: encodePath(article.url) })),
    }));
    const items = sections.length === 1 ? sections[0].items : sections;
    sidebar[`/src/${topic.id}/`] = [{ text: label, items }];

    const topicShortcuts = shortcuts.filter((shortcut) => articlesByUrl.get(shortcut.link)?.category === topic.id);
    if (topic.id === "web") {
      nav.push({ text: label, link: encodePath(topicShortcuts[0]?.link ?? topic.url) });
      continue;
    }

    const links = topicShortcuts.map(({ text, link }) => ({ text, link: encodePath(link) }));
    const groupsWithShortcuts = new Set(topicShortcuts.map(({ link }) => articlesByUrl.get(link)?.groupId));
    for (const [index, group] of topic.groups.entries()) {
      if (groupsWithShortcuts.has(group.id)) continue;
      const section = sections[index];
      if (topic.id === "AI" || section.items.length === 1) links.push(...section.items);
      else links.push({ text: section.text, link: section.items[0].link });
    }
    nav.push({ text: label, items: links });
  }

  if (articles.some(({ url }) => /^\/src\/[^/]*$/.test(url))) {
    sidebar["/src/"] = sidebar["/src/other/"];
  }
  return { nav, sidebar };
}
