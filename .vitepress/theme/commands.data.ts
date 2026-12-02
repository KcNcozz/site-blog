import { createContentLoader } from "vitepress";

interface QuickCommand {
  tool: "Git" | "Docker";
  task: string;
  command: string;
  href: string;
}

export declare const data: QuickCommand[];

export default createContentLoader<QuickCommand[]>(
  ["src/web/git.md", "src/backend/中间件/docker.md"],
  {
    includeSrc: true,
    transform(pages) {
      const commands: QuickCommand[] = [];
      for (const page of pages) {
        const tool = page.url.endsWith("/git.html") ? "Git" : "Docker";
        const anchors = new Set<string>();
        for (const line of (page.src ?? "").split(/\r?\n/)) {
          const marker = line.indexOf('<span id="cmd-');
          if (marker < 0) continue;
          const match = line.slice(marker).match(/^<span id="(cmd-[\w-]+)">([^<]+)<\/span>[^`]*`([^`]+)`/);
          if (!match || anchors.has(match[1])) {
            throw new Error(`命令速查条目缺少任务、命令或包含重复锚点：${page.url}\n${line}`);
          }
          const [, anchor, task, command] = match;
          anchors.add(anchor);
          commands.push({ tool, task, command: command.trim(), href: `${page.url}#${anchor}` });
        }
      }
      return commands;
    },
  },
);
