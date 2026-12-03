import assert from "node:assert/strict";
import { once } from "node:events";
import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { extname, join, resolve, sep } from "node:path";
import { chromium } from "playwright";

const build = resolve(process.argv[2] ?? "docs");
const base = "/site-blog/";
const note = "src/web/git.html";
const section = "根据目标选择撤销命令";
const viewport = { width: 1440, height: 900 };
const contentTypes = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript",
  ".css": "text/css",
  ".json": "application/json",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".woff2": "font/woff2",
};

await readFile(join(build, "index.html"));
const preview = createServer(async (request, response) => {
  try {
    const path = decodeURIComponent(new URL(request.url, "http://127.0.0.1").pathname);
    if (!path.startsWith(base)) throw new Error("Outside the Pages base");
    const relative = path.slice(base.length) + (path.endsWith("/") ? "index.html" : "");
    const file = resolve(build, relative);
    if (!file.startsWith(build + sep)) throw new Error("Outside the build directory");
    const content = await readFile(file);
    response.writeHead(200, { "Content-Type": contentTypes[extname(file)] ?? "application/octet-stream" });
    response.end(content);
  } catch {
    response.writeHead(404).end();
  }
});

let browser;
let phase = "启动浏览器";
try {
  preview.listen(0, "127.0.0.1");
  await once(preview, "listening");
  const origin = "http://127.0.0.1:" + preview.address().port;
  const home = new URL(base, origin);
  const article = new URL(note, home);

  browser = await chromium.launch({ executablePath: process.env.CHROME_BIN });
  const page = await browser.newPage({ viewport });
  page.setDefaultTimeout(10000);
  await page.route("**/*", (route) => (
    new URL(route.request().url()).origin === origin ? route.continue() : route.abort()
  ));

  const errors = [];
  phase = "打开 Git 笔记";
  page.on("pageerror", (error) => errors.push(phase + "\n" + (error.stack ?? error.message)));

  await page.goto(article.href);
  const heading = page.locator(".vp-doc h2[id]").filter({ hasText: section });
  await heading.locator(".kb-chapter-bookmark-toggle").waitFor();
  const id = await heading.getAttribute("id");
  assert(id, "Git 笔记需要有用于回归的章节锚点");
  article.hash = id;

  async function checkOutline(style) {
    const layout = style === "workspace" ? ".workspace-layout" : ".kb-classic-layout";
    await page.locator(layout).waitFor();
    await page.waitForFunction((anchor) => {
      const target = document.getElementById(anchor);
      if (!target) return false;
      const top = target.getBoundingClientRect().top;
      return window.scrollY > 500 && top >= 50 && top < innerHeight / 2;
    }, id);
    const active = page.locator(layout + " .VPDocAsideOutline .outline-link.active").filter({ hasText: section });
    await active.waitFor();
    assert.equal(new URL(await active.getAttribute("href"), article).hash, article.hash);
    assert.equal(page.url(), article.href);
  }

  async function switchLayout(style) {
    const before = await page.evaluate(() => history.length);
    await page.getByRole("button", { name: "主题与阅读设置" }).click();
    await page.locator(".kb-settings-visual-" + style).click();
    await checkOutline(style);
    assert.equal(await page.evaluate(() => history.length), before, "切换布局不应增加历史记录");
  }

  async function scrollAndLeave(style) {
    const homeLink = style === "workspace" ? ".ws-brand" : ".VPNavBarTitle a.title";
    const homeTitle = style === "workspace" ? "#ws-browser-title" : "#kb-home-title";
    // Load the home page through the SPA router once, so the tested navigation
    // can finish while the delayed scroll listener on the article is pending.
    await page.locator(homeLink).click();
    await page.locator(homeTitle).waitFor();
    await page.goBack();
    await checkOutline(style);

    phase = style + " 快速滚动后返回首页";
    await page.evaluate((selector) => {
      const start = window.scrollY;
      const link = document.querySelector(selector);
      // Put consecutive scroll events and the navigation in the same task.
      // Real scroll position changes are made in addition to dispatching the
      // events explicitly so timing remains repeatable on slower CI machines.
      for (const delta of [12, 24]) {
        window.scrollTo({ top: start + delta, behavior: "instant" });
        window.dispatchEvent(new Event("scroll"));
      }
      link.click();
    }, homeLink);
    await page.locator(homeTitle).waitFor();
    assert.equal(page.url(), home.href);

    // The VitePress outline debounces scrolling by 100 ms. Let a queued
    // callback finish after removal of the article, and record any pageerror.
    await page.waitForTimeout(150);
  }

  phase = "默认布局深链接冷启动与刷新";
  await page.goto(article.href);
  await page.reload();
  await checkOutline("current");
  phase = "长文章切换到工作台";
  await switchLayout("workspace");
  phase = "工作台深链接刷新";
  await page.reload();
  await checkOutline("workspace");
  await scrollAndLeave("workspace");

  phase = "工作台从首页返回长文章并切回默认布局";
  await page.goBack();
  await page.reload();
  await checkOutline("workspace");
  await switchLayout("current");
  await scrollAndLeave("current");

  assert.equal(errors.length, 0, errors.join("\n\n"));
  console.log("已验证两种布局的目录高亮、深链接刷新、长文章布局切换与滚动后返回首页。");
} catch (error) {
  console.error("目录回归失败于" + phase);
  throw error;
} finally {
  await browser?.close();
  preview.closeAllConnections();
  preview.close();
}

