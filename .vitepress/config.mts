import { defineConfig } from "vitepress";
import { visualizer } from "rollup-plugin-visualizer";
import { knowledgeConfig } from "./theme/knowledge.config";
import { preferenceRestoreScript } from "./theme/preferences";
import { tokenizeSearchText } from "./theme/search-tokenizer";

// https://vitepress.dev/reference/site-config
export default defineConfig({
  lang: "zh-CN",
  vite: {
    plugins: [
      visualizer({
        // open: true, // 构建完自动打开浏览器
        // gzipSize: true, // 显示 gzip 后的体积
        // brotliSize: true, // 显示 brotli 压缩后的体积
        // filename: "stats.html", // 报告文件保存位置
      }),
    ], // 打包分析
  },
  title: knowledgeConfig.site.title,
  transformPageData(pageData) {
    if (pageData.frontmatter.knowledgeHome) {
      pageData.title = knowledgeConfig.site.title;
      pageData.description = knowledgeConfig.site.description;
    }
  },
  lastUpdated: true, // 显示最后更新时间
  head: [
    // Restore visual preferences before first paint; storage may be unavailable.
    ["script", {}, preferenceRestoreScript],
    // SEO优化
    ["link", { rel: "icon", href: "/site-blog/favicon.ico" }], // 修改图标
    ["meta", { name: "theme-color", content: "#3eaf7c" }],
    ["meta", { name: "apple-mobile-web-app-capable", content: "yes" }],
    [
      "meta",
      { name: "apple-mobile-web-app-status-bar-style", content: "black" },
    ],
    ["meta", { property: "og:type", content: "website" }],
    ["meta", { property: "og:title", content: knowledgeConfig.site.title }],
    [
      "meta",
      { property: "og:description", content: knowledgeConfig.site.description },
    ],
  ],
  // 站点地图 SEO
  sitemap: {
    hostname: "https://kcncozz.github.io/site-blog/",
  },

  markdown: {
    lineNumbers: true, // 显示代码行号
    image: {
      lazyLoading: true, // 默认禁用；设置为 true 可为所有图片启用懒加载。
    },
    // 代码块主题
    theme: {
      light: "github-light",
      dark: "github-dark",
    },
  },

  description: knowledgeConfig.site.description,
  base: "/site-blog/",
  outDir: "docs", // 修改构建输出目录
  themeConfig: {
    logo: "/logo.png",
    search: {
      provider: "local",
      options: {
        miniSearch: { options: { tokenize: tokenizeSearchText } },
        _render(source, env, markdown) {
          const html = markdown.render(source, env);
          if (env.frontmatter?.search === false) return "";

          // Keep searchable code while dropping the generated line numbers.
          return html.replace(/<div class="line-numbers-wrapper"[^>]*>[\s\S]*?<\/div>/g, " ");
        },
      },
    },
    siteTitle: knowledgeConfig.site.name,
    // https://vitepress.dev/reference/default-theme-config

    // // 改进的导航
    outline: {
      level: [2, 3],
      label: "目录",
    },

    // 显示最后更新时间格式
    lastUpdated: {
      text: "最后更新于",
      formatOptions: {
        dateStyle: "short",
        timeStyle: "short",
      },
    },

    // 深色模式切换
    darkModeSwitchLabel: "主题",
    lightModeSwitchTitle: "切换到浅色模式",
    darkModeSwitchTitle: "切换到深色模式",

    // // 返回顶部 当前版本不生效
    // returnToTopLabel: "返回顶部",

    // 上下页导航标签 改为中文
    docFooter: {
      prev: "上一页",
      next: "下一页",
    },

    footer: {
      message: "Released under the MIT License.",
      copyright: "Copyright © 2026-present Xiaoai Student",
    },
    socialLinks: [{ icon: "github", link: "https://github.com/KcNcozz" }],
  },
  ignoreDeadLinks: "localhostLinks", // 教程中的本地接口示例由读者自行启动。
});
