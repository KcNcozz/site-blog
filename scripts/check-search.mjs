import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { createRequire } from "node:module";
import { runInNewContext } from "node:vm";

const docs = new URL("../docs/", import.meta.url);
const home = readFileSync(new URL("index.html", docs), "utf8");
const siteDataScript = Array.from(home.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/g), ([, body]) => body)
  .find(body => body.includes("window.__VP_SITE_DATA__="));
assert.ok(siteDataScript, "VitePress site data script is missing from the built homepage");

// Execute the same site data initialization as the browser, including tokenizer deserialization.
const window = {};
runInNewContext(siteDataScript, { window }, { timeout: 1000 });
const miniSearch = window.__VP_SITE_DATA__?.themeConfig?.search?.options?.miniSearch;
assert.equal(typeof miniSearch?.options?.tokenize, "function", "The client tokenizer is missing");

const chunks = new URL("assets/chunks/", docs);
const indexFiles = readdirSync(chunks).filter(name => /^@localSearchIndexroot\..+\.js$/.test(name));
assert.equal(indexFiles.length, 1, "Expected one root search index in the production build");
const { default: searchIndex } = await import(new URL(indexFiles[0], chunks));

const require = createRequire(import.meta.url);
const requireFromVitePress = createRequire(require.resolve("vitepress/package.json"));
const MiniSearch = requireFromVitePress("minisearch");
const search = MiniSearch.loadJSON(searchIndex, {
  fields: ["title", "titles", "text"],
  storeFields: ["title", "titles"],
  // Match the options used by VitePress's local search dialog.
  searchOptions: { fuzzy: 0.2, prefix: true, boost: { title: 4, text: 2, titles: 1 }, ...miniSearch.searchOptions },
  ...miniSearch.options,
});

const queries = [
  ["容器日志", "/docker.html#容器基本命令", 3],
  ["docker logs", "/docker.html"],
  ["JWT 鉴权", "/JWT.html"],
  ["路径别名", "/Vite 项目配置 @ 路径别名.html"],
  ["事件循环", "/EventLoop.html"],
  ["微任务队列", "/EventLoop.html"],
  ["Gin 文件上传", "/Gin框架.html"],
  ["联合类型", "/typescript.html"],
  ["PostForm", "/Gin框架.html"],
  ["useEffect", "/react.html"],
  ["nextTick", "/vue3-review.html"],
  ["ShouldBindJSON", "/Gin框架.html"],
];

for (const [query, page, limit = 16] of queries) {
  const results = search.search(query).slice(0, limit);
  const result = results.find(({ id }) => {
    const target = page.includes("#") ? id : id.split("#")[0];
    return decodeURIComponent(target).endsWith(page);
  });
  assert.ok(result, `Expected ${page} in the first ${limit} results for ${JSON.stringify(query)}`);
}

console.log(`Production search passed ${queries.length} queries`);
