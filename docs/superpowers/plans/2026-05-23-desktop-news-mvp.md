# Desktop News MVP Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a Windows Electron + React desktop floating-card app that refreshes selected hot-news tags daily and opens clicked items in the system browser.

**Architecture:** Electron main process owns desktop capabilities, scheduling, settings, data fetching, cache, tray, and browser opening. React renderer owns the compact floating UI and talks to main through a typed preload API. Core business logic lives in small shared modules with Vitest coverage before implementation.

**Tech Stack:** Electron, React, TypeScript, Vite, Vitest, RSS parsing through `fast-xml-parser`, local JSON settings, Electron IPC.

---

## File Structure

- `package.json`: scripts and dependencies.
- `tsconfig.json`: shared TypeScript base config.
- `tsconfig.node.json`: Electron main/preload config.
- `tsconfig.web.json`: React renderer config.
- `vite.config.ts`: renderer Vite config with Vitest.
- `index.html`: renderer HTML entry.
- `src/shared/types.ts`: exported app types and constants.
- `src/shared/settings.ts`: default settings and settings merge rules.
- `src/shared/news.ts`: news normalization, date filtering, dedupe, sorting, and limiting.
- `src/shared/news.test.ts`: tests for news logic.
- `src/shared/settings.test.ts`: tests for settings logic.
- `src/main/index.ts`: Electron app lifecycle, window, tray, scheduler, IPC.
- `src/main/settingsStore.ts`: JSON settings persistence.
- `src/main/newsSources.ts`: public source definitions and fetch implementation.
- `src/main/newsService.ts`: tag aggregation and cache handling.
- `src/main/scheduler.ts`: next-run calculation and timer registration.
- `src/preload/index.ts`: safe renderer API exposure.
- `src/renderer/App.tsx`: compact floating window UI.
- `src/renderer/main.tsx`: React entry.
- `src/renderer/styles.css`: technology-style compact UI.
- `docs/软件操作说明书.md`: update after MVP behavior is runnable.
- `docs/软件版本说明书.md`: add MVP version notes.
- `docs/排故记录.md`: add build/test notes when needed.

Current folder is not a Git repository, so this plan does not include commit commands. If the repository is initialized later, use Conventional Commits.

## Success Criteria

- `npm test` passes.
- `npm run typecheck` passes.
- `npm run build` passes.
- `npm run dev` starts the Electron app.
- App shows a compact draggable/resizable floating window.
- App refreshes on startup and schedules the next daily refresh at `09:00`.
- Clicking a card opens the item URL through the default browser.
- Closing the window hides to tray; tray can show, refresh, and exit.
- Startup launch setting exists and defaults to off.

### Task 1: Project Scaffold

**Files:**
- Create: `package.json`
- Create: `tsconfig.json`
- Create: `tsconfig.node.json`
- Create: `tsconfig.web.json`
- Create: `vite.config.ts`
- Create: `index.html`
- Create: `.gitignore`

- [ ] **Step 1: Create package metadata and scripts**

Create `package.json`:

```json
{
    "name": "desktop-news",
    "version": "0.1.0",
    "private": true,
    "type": "module",
    "main": "dist/main/index.js",
    "scripts": {
        "dev": "concurrently -k \"vite --host 127.0.0.1\" \"wait-on tcp:5173 && cross-env VITE_DEV_SERVER_URL=http://127.0.0.1:5173 electron .\"",
        "build": "npm run clean && tsc -p tsconfig.node.json && vite build",
        "clean": "rimraf dist dist-renderer",
        "test": "vitest run",
        "typecheck": "tsc -p tsconfig.node.json --noEmit && tsc -p tsconfig.web.json --noEmit"
    },
    "dependencies": {
        "@vitejs/plugin-react": "^5.0.0",
        "electron": "^33.0.0",
        "fast-xml-parser": "^4.5.0",
        "react": "^18.3.1",
        "react-dom": "^18.3.1"
    },
    "devDependencies": {
        "@types/node": "^22.0.0",
        "@types/react": "^18.3.0",
        "@types/react-dom": "^18.3.0",
        "concurrently": "^9.0.0",
        "cross-env": "^7.0.3",
        "rimraf": "^6.0.0",
        "typescript": "^5.6.0",
        "vite": "^6.0.0",
        "vitest": "^2.1.0",
        "wait-on": "^8.0.0"
    }
}
```

- [ ] **Step 2: Create TypeScript and Vite configs**

Create `tsconfig.json`:

```json
{
    "compilerOptions": {
        "target": "ES2022",
        "useDefineForClassFields": true,
        "module": "ESNext",
        "moduleResolution": "Bundler",
        "strict": true,
        "esModuleInterop": true,
        "forceConsistentCasingInFileNames": true,
        "skipLibCheck": true,
        "resolveJsonModule": true,
        "isolatedModules": true,
        "jsx": "react-jsx"
    }
}
```

Create `tsconfig.node.json`:

```json
{
    "extends": "./tsconfig.json",
    "compilerOptions": {
        "module": "NodeNext",
        "moduleResolution": "NodeNext",
        "outDir": "dist",
        "types": ["node", "electron"]
    },
    "include": ["src/main/**/*.ts", "src/preload/**/*.ts", "src/shared/**/*.ts"]
}
```

Create `tsconfig.web.json`:

```json
{
    "extends": "./tsconfig.json",
    "compilerOptions": {
        "types": ["vite/client"],
        "noEmit": true
    },
    "include": ["src/renderer/**/*.ts", "src/renderer/**/*.tsx", "src/shared/**/*.ts"]
}
```

Create `vite.config.ts`:

```ts
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
    plugins: [react()],
    build: {
        outDir: "dist-renderer",
        emptyOutDir: true
    },
    test: {
        environment: "node",
        include: ["src/**/*.test.ts"]
    }
});
```

Create `index.html`:

```html
<!doctype html>
<html lang="zh-CN">
    <head>
        <meta charset="UTF-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1.0" />
        <title>Desktop News</title>
    </head>
    <body>
        <div id="root"></div>
        <script type="module" src="/src/renderer/main.tsx"></script>
    </body>
</html>
```

Create `.gitignore`:

```gitignore
node_modules/
dist/
dist-renderer/
.superpowers/
*.log
```

- [ ] **Step 3: Install dependencies**

Run:

```powershell
npm install
```

Expected: dependencies install without errors and `package-lock.json` is created.

### Task 2: Shared Types and Settings Logic

**Files:**
- Create: `src/shared/types.ts`
- Create: `src/shared/settings.test.ts`
- Create: `src/shared/settings.ts`

- [ ] **Step 1: Create shared types**

Create `src/shared/types.ts`:

```ts
export const NEWS_TAGS = [
    "github热点项目",
    "AI新闻",
    "足球",
    "篮球",
    "羽毛球",
    "财经",
    "科技"
] as const;

export type NewsTag = (typeof NEWS_TAGS)[number];

export interface WindowBounds {
    x: number;
    y: number;
    width: number;
    height: number;
}

export interface AppSettings {
    selectedTags: NewsTag[];
    itemCount: number;
    refreshTime: string;
    launchAtStartup: boolean;
    windowBounds?: WindowBounds;
}

export interface NewsItem {
    id: string;
    title: string;
    url: string;
    source: string;
    tag: NewsTag;
    publishedAt: string;
    summary?: string;
}

export interface NewsState {
    items: NewsItem[];
    lastUpdatedAt?: string;
    error?: string;
    loading: boolean;
}
```

- [ ] **Step 2: Write failing settings tests**

Create `src/shared/settings.test.ts`:

```ts
import { describe, expect, it } from "vitest";
import { DEFAULT_SETTINGS, mergeSettings } from "./settings";

describe("mergeSettings", () => {
    it("returns defaults when saved settings are missing", () => {
        expect(mergeSettings(undefined)).toEqual(DEFAULT_SETTINGS);
    });

    it("keeps valid saved values and fills missing defaults", () => {
        const settings = mergeSettings({
            selectedTags: ["财经"],
            itemCount: 6
        });

        expect(settings.selectedTags).toEqual(["财经"]);
        expect(settings.itemCount).toBe(6);
        expect(settings.refreshTime).toBe("09:00");
        expect(settings.launchAtStartup).toBe(false);
    });

    it("rejects invalid item counts and unknown tags", () => {
        const settings = mergeSettings({
            selectedTags: ["未知标签"],
            itemCount: 0
        });

        expect(settings.selectedTags).toEqual(DEFAULT_SETTINGS.selectedTags);
        expect(settings.itemCount).toBe(10);
    });
});
```

- [ ] **Step 3: Run tests and verify failure**

Run:

```powershell
npm test -- src/shared/settings.test.ts
```

Expected: FAIL because `src/shared/settings.ts` does not exist.

- [ ] **Step 4: Implement minimal settings logic**

Create `src/shared/settings.ts`:

```ts
import { AppSettings, NEWS_TAGS, NewsTag } from "./types";

const DEFAULT_SELECTED_TAGS: NewsTag[] = ["AI新闻", "github热点项目", "科技"];

export const DEFAULT_SETTINGS: AppSettings = {
    selectedTags: DEFAULT_SELECTED_TAGS,
    itemCount: 10,
    refreshTime: "09:00",
    launchAtStartup: false
};

function isNewsTag(value: unknown): value is NewsTag {
    return typeof value === "string" && NEWS_TAGS.includes(value as NewsTag);
}

function normalizeItemCount(value: unknown): number {
    if (typeof value !== "number" || !Number.isInteger(value)) {
        return DEFAULT_SETTINGS.itemCount;
    }

    if (value < 1 || value > 50) {
        return DEFAULT_SETTINGS.itemCount;
    }

    return value;
}

function normalizeRefreshTime(value: unknown): string {
    if (typeof value !== "string") {
        return DEFAULT_SETTINGS.refreshTime;
    }

    return /^([01]\d|2[0-3]):[0-5]\d$/.test(value) ? value : DEFAULT_SETTINGS.refreshTime;
}

/**
 * 合并用户配置和默认配置，并过滤无效值。
 */
export function mergeSettings(saved: Partial<AppSettings> | undefined): AppSettings {
    if (!saved) {
        return DEFAULT_SETTINGS;
    }

    const selectedTags = Array.isArray(saved.selectedTags)
        ? saved.selectedTags.filter(isNewsTag)
        : DEFAULT_SETTINGS.selectedTags;

    return {
        selectedTags: selectedTags.length > 0 ? selectedTags : DEFAULT_SETTINGS.selectedTags,
        itemCount: normalizeItemCount(saved.itemCount),
        refreshTime: normalizeRefreshTime(saved.refreshTime),
        launchAtStartup:
            typeof saved.launchAtStartup === "boolean"
                ? saved.launchAtStartup
                : DEFAULT_SETTINGS.launchAtStartup,
        windowBounds: saved.windowBounds
    };
}
```

- [ ] **Step 5: Run tests and verify pass**

Run:

```powershell
npm test -- src/shared/settings.test.ts
```

Expected: PASS.

### Task 3: News Normalization Logic

**Files:**
- Create: `src/shared/news.test.ts`
- Create: `src/shared/news.ts`

- [ ] **Step 1: Write failing news tests**

Create `src/shared/news.test.ts`:

```ts
import { describe, expect, it } from "vitest";
import { filterRecentItems, limitItems, normalizeRawItem } from "./news";

describe("news helpers", () => {
    it("normalizes source data into NewsItem", () => {
        const item = normalizeRawItem(
            {
                title: "  Test News  ",
                url: "https://example.com/a",
                source: "Example",
                publishedAt: "2026-05-23T01:00:00.000Z",
                summary: "  Summary  "
            },
            "AI新闻"
        );

        expect(item).toMatchObject({
            title: "Test News",
            url: "https://example.com/a",
            source: "Example",
            tag: "AI新闻",
            summary: "Summary"
        });
        expect(item.id).toBe("https://example.com/a");
    });

    it("keeps only items from the past 24 hours", () => {
        const now = new Date("2026-05-23T12:00:00.000Z");
        const items = [
            normalizeRawItem({
                title: "new",
                url: "https://example.com/new",
                source: "Example",
                publishedAt: "2026-05-23T01:00:00.000Z"
            }, "科技"),
            normalizeRawItem({
                title: "old",
                url: "https://example.com/old",
                source: "Example",
                publishedAt: "2026-05-21T01:00:00.000Z"
            }, "科技")
        ];

        expect(filterRecentItems(items, now).map((item) => item.title)).toEqual(["new"]);
    });

    it("deduplicates by url, sorts newest first, and limits count", () => {
        const items = [
            normalizeRawItem({
                title: "older",
                url: "https://example.com/1",
                source: "A",
                publishedAt: "2026-05-23T01:00:00.000Z"
            }, "财经"),
            normalizeRawItem({
                title: "newer",
                url: "https://example.com/2",
                source: "A",
                publishedAt: "2026-05-23T02:00:00.000Z"
            }, "财经"),
            normalizeRawItem({
                title: "duplicate",
                url: "https://example.com/2",
                source: "B",
                publishedAt: "2026-05-23T03:00:00.000Z"
            }, "财经")
        ];

        expect(limitItems(items, 2).map((item) => item.title)).toEqual(["newer", "older"]);
    });
});
```

- [ ] **Step 2: Run tests and verify failure**

Run:

```powershell
npm test -- src/shared/news.test.ts
```

Expected: FAIL because `src/shared/news.ts` does not exist.

- [ ] **Step 3: Implement news helpers**

Create `src/shared/news.ts`:

```ts
import { NewsItem, NewsTag } from "./types";

export interface RawNewsItem {
    title: string;
    url: string;
    source: string;
    publishedAt: string;
    summary?: string;
}

/**
 * 将不同数据源的原始条目归一化为应用内部新闻结构。
 */
export function normalizeRawItem(raw: RawNewsItem, tag: NewsTag): NewsItem {
    return {
        id: raw.url,
        title: raw.title.trim(),
        url: raw.url,
        source: raw.source.trim(),
        tag,
        publishedAt: new Date(raw.publishedAt).toISOString(),
        summary: raw.summary?.trim()
    };
}

/**
 * 过滤过去 24 小时内发布的新闻条目。
 */
export function filterRecentItems(items: NewsItem[], now = new Date()): NewsItem[] {
    const cutoff = now.getTime() - 24 * 60 * 60 * 1000;

    return items.filter((item) => {
        const published = new Date(item.publishedAt).getTime();
        return Number.isFinite(published) && published >= cutoff && published <= now.getTime();
    });
}

/**
 * 去重、按发布时间倒序排序，并限制返回数量。
 */
export function limitItems(items: NewsItem[], count: number): NewsItem[] {
    const seen = new Set<string>();
    const unique = items.filter((item) => {
        if (seen.has(item.url)) {
            return false;
        }

        seen.add(item.url);
        return true;
    });

    return unique
        .sort((a, b) => new Date(b.publishedAt).getTime() - new Date(a.publishedAt).getTime())
        .slice(0, count);
}
```

- [ ] **Step 4: Run tests and verify pass**

Run:

```powershell
npm test -- src/shared/news.test.ts
```

Expected: PASS.

### Task 4: Settings Store and Scheduler

**Files:**
- Create: `src/main/settingsStore.ts`
- Create: `src/main/scheduler.ts`

- [ ] **Step 1: Implement settings persistence**

Create `src/main/settingsStore.ts`:

```ts
import { promises as fs } from "node:fs";
import path from "node:path";
import { app } from "electron";
import { AppSettings } from "../shared/types";
import { DEFAULT_SETTINGS, mergeSettings } from "../shared/settings";

const SETTINGS_FILE = "settings.json";

function getSettingsPath(): string {
    return path.join(app.getPath("userData"), SETTINGS_FILE);
}

/**
 * 从用户数据目录读取配置，失败时返回默认配置。
 */
export async function readSettings(): Promise<AppSettings> {
    try {
        const content = await fs.readFile(getSettingsPath(), "utf8");
        return mergeSettings(JSON.parse(content) as Partial<AppSettings>);
    } catch {
        return DEFAULT_SETTINGS;
    }
}

/**
 * 将配置写入用户数据目录。
 */
export async function writeSettings(settings: AppSettings): Promise<void> {
    await fs.mkdir(app.getPath("userData"), { recursive: true });
    await fs.writeFile(getSettingsPath(), JSON.stringify(mergeSettings(settings), null, 4), "utf8");
}
```

- [ ] **Step 2: Implement daily scheduler**

Create `src/main/scheduler.ts`:

```ts
export type RefreshCallback = () => void | Promise<void>;

/**
 * 根据 HH:mm 计算下一次执行时间。
 */
export function getNextRefreshDate(refreshTime: string, now = new Date()): Date {
    const [hourText, minuteText] = refreshTime.split(":");
    const next = new Date(now);
    next.setHours(Number(hourText), Number(minuteText), 0, 0);

    if (next.getTime() <= now.getTime()) {
        next.setDate(next.getDate() + 1);
    }

    return next;
}

/**
 * 注册每日刷新计时器，并返回取消函数。
 */
export function scheduleDailyRefresh(refreshTime: string, callback: RefreshCallback): () => void {
    let timer: NodeJS.Timeout | undefined;

    const scheduleNext = () => {
        const next = getNextRefreshDate(refreshTime);
        const delay = next.getTime() - Date.now();

        timer = setTimeout(async () => {
            await callback();
            scheduleNext();
        }, delay);
    };

    scheduleNext();

    return () => {
        if (timer) {
            clearTimeout(timer);
        }
    };
}
```

- [ ] **Step 3: Run typecheck**

Run:

```powershell
npm run typecheck
```

Expected: PASS.

### Task 5: Data Sources and News Service

**Files:**
- Create: `src/main/newsSources.ts`
- Create: `src/main/newsService.ts`

- [ ] **Step 1: Implement public source fetching**

Create `src/main/newsSources.ts`:

```ts
import { XMLParser } from "fast-xml-parser";
import { RawNewsItem } from "../shared/news";
import { NewsTag } from "../shared/types";

interface SourceDefinition {
    tag: NewsTag;
    url: string;
    source: string;
}

const SOURCES: SourceDefinition[] = [
    { tag: "github热点项目", url: "https://github.com/trending?since=daily", source: "GitHub" },
    { tag: "AI新闻", url: "https://hnrss.org/newest?q=AI", source: "Hacker News" },
    { tag: "足球", url: "https://www.espn.com/espn/rss/soccer/news", source: "ESPN" },
    { tag: "篮球", url: "https://www.espn.com/espn/rss/nba/news", source: "ESPN" },
    { tag: "羽毛球", url: "https://news.google.com/rss/search?q=badminton", source: "Google News" },
    { tag: "财经", url: "https://feeds.a.dj.com/rss/RSSMarketsMain.xml", source: "Dow Jones" },
    { tag: "科技", url: "https://feeds.bbci.co.uk/news/technology/rss.xml", source: "BBC" }
];

const parser = new XMLParser({
    ignoreAttributes: false,
    attributeNamePrefix: ""
});

function asArray<T>(value: T | T[] | undefined): T[] {
    if (!value) {
        return [];
    }

    return Array.isArray(value) ? value : [value];
}

function extractText(value: unknown): string {
    if (typeof value === "string") {
        return value;
    }

    if (value && typeof value === "object" && "#text" in value) {
        return String((value as { "#text": unknown })["#text"]);
    }

    return "";
}

/**
 * 拉取指定标签的公开数据源。
 */
export async function fetchTagItems(tag: NewsTag): Promise<RawNewsItem[]> {
    const source = SOURCES.find((item) => item.tag === tag);

    if (!source) {
        return [];
    }

    const response = await fetch(source.url, {
        headers: {
            "user-agent": "desktop-news/0.1.0"
        }
    });

    if (!response.ok) {
        throw new Error(`${source.source} 请求失败：${response.status}`);
    }

    const contentType = response.headers.get("content-type") ?? "";
    const body = await response.text();

    if (!contentType.includes("xml") && source.tag === "github热点项目") {
        const matches = [...body.matchAll(/<h2[^>]*>[\s\S]*?<a[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/g)];
        return matches.slice(0, 15).map((match) => {
            const url = `https://github.com${match[1].trim()}`;
            const title = match[2].replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim();
            return {
                title,
                url,
                source: source.source,
                publishedAt: new Date().toISOString()
            };
        });
    }

    const xml = parser.parse(body) as {
        rss?: { channel?: { item?: unknown | unknown[] } };
        feed?: { entry?: unknown | unknown[] };
    };

    const rssItems = asArray(xml.rss?.channel?.item);
    const feedItems = asArray(xml.feed?.entry);
    const entries = rssItems.length > 0 ? rssItems : feedItems;

    return entries.map((entry) => {
        const record = entry as Record<string, unknown>;
        const linkValue = record.link;
        const link =
            typeof linkValue === "object" && linkValue && "href" in linkValue
                ? String((linkValue as { href: unknown }).href)
                : extractText(linkValue);

        return {
            title: extractText(record.title),
            url: link,
            source: source.source,
            publishedAt: extractText(record.pubDate ?? record.published ?? record.updated),
            summary: extractText(record.description ?? record.summary)
        };
    }).filter((item) => item.title && item.url && item.publishedAt);
}
```

- [ ] **Step 2: Implement aggregation service**

Create `src/main/newsService.ts`:

```ts
import { filterRecentItems, limitItems, normalizeRawItem } from "../shared/news";
import { AppSettings, NewsItem } from "../shared/types";
import { fetchTagItems } from "./newsSources";

export interface RefreshResult {
    items: NewsItem[];
    error?: string;
}

/**
 * 根据用户配置聚合多个标签的热点信息。
 */
export async function refreshNews(settings: AppSettings): Promise<RefreshResult> {
    const settled = await Promise.allSettled(
        settings.selectedTags.map(async (tag) => {
            const rawItems = await fetchTagItems(tag);
            return rawItems.map((item) => normalizeRawItem(item, tag));
        })
    );

    const items = settled.flatMap((result) => (result.status === "fulfilled" ? result.value : []));
    const failures = settled.filter((result) => result.status === "rejected").length;
    const recentItems = filterRecentItems(items);

    return {
        items: limitItems(recentItems, settings.itemCount),
        error: failures > 0 ? `${failures} 个标签数据源刷新失败` : undefined
    };
}
```

- [ ] **Step 3: Run typecheck**

Run:

```powershell
npm run typecheck
```

Expected: PASS.

### Task 6: Main Process, Preload, and IPC

**Files:**
- Create: `src/preload/index.ts`
- Create: `src/main/index.ts`

- [ ] **Step 1: Expose safe preload API**

Create `src/preload/index.ts`:

```ts
import { contextBridge, ipcRenderer } from "electron";
import { AppSettings, NewsState } from "../shared/types";

export interface DesktopNewsApi {
    getSettings: () => Promise<AppSettings>;
    saveSettings: (settings: AppSettings) => Promise<AppSettings>;
    getNewsState: () => Promise<NewsState>;
    refreshNews: () => Promise<NewsState>;
    openExternal: (url: string) => Promise<void>;
    onNewsState: (callback: (state: NewsState) => void) => () => void;
}

const api: DesktopNewsApi = {
    getSettings: () => ipcRenderer.invoke("settings:get"),
    saveSettings: (settings) => ipcRenderer.invoke("settings:save", settings),
    getNewsState: () => ipcRenderer.invoke("news:get-state"),
    refreshNews: () => ipcRenderer.invoke("news:refresh"),
    openExternal: (url) => ipcRenderer.invoke("link:open", url),
    onNewsState: (callback) => {
        const listener = (_event: Electron.IpcRendererEvent, state: NewsState) => callback(state);
        ipcRenderer.on("news:state", listener);
        return () => ipcRenderer.off("news:state", listener);
    }
};

contextBridge.exposeInMainWorld("desktopNews", api);
```

- [ ] **Step 2: Implement Electron lifecycle**

Create `src/main/index.ts`:

```ts
import path from "node:path";
import { fileURLToPath } from "node:url";
import { app, BrowserWindow, ipcMain, Menu, shell, Tray } from "electron";
import { DEFAULT_SETTINGS, mergeSettings } from "../shared/settings";
import { AppSettings, NewsState } from "../shared/types";
import { refreshNews as refreshNewsService } from "./newsService";
import { scheduleDailyRefresh } from "./scheduler";
import { readSettings, writeSettings } from "./settingsStore";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

let mainWindow: BrowserWindow | undefined;
let tray: Tray | undefined;
let settings: AppSettings = DEFAULT_SETTINGS;
let cancelSchedule: (() => void) | undefined;
let isQuitting = false;
let newsState: NewsState = {
    items: [],
    loading: false
};

function emitNewsState(): void {
    mainWindow?.webContents.send("news:state", newsState);
}

function createWindow(): void {
    mainWindow = new BrowserWindow({
        width: settings.windowBounds?.width ?? 420,
        height: settings.windowBounds?.height ?? 640,
        x: settings.windowBounds?.x,
        y: settings.windowBounds?.y,
        minWidth: 340,
        minHeight: 460,
        frame: false,
        transparent: true,
        resizable: true,
        show: false,
        webPreferences: {
            preload: path.join(__dirname, "../preload/index.js"),
            contextIsolation: true,
            nodeIntegration: false
        }
    });

    if (process.env.VITE_DEV_SERVER_URL) {
        void mainWindow.loadURL(process.env.VITE_DEV_SERVER_URL);
    } else {
        void mainWindow.loadFile(path.join(__dirname, "../../dist-renderer/index.html"));
    }

    mainWindow.once("ready-to-show", () => {
        mainWindow?.show();
    });

    mainWindow.on("close", (event) => {
        if (!isQuitting) {
            event.preventDefault();
            mainWindow?.hide();
        }
    });

    mainWindow.on("resize", saveWindowBounds);
    mainWindow.on("move", saveWindowBounds);
}

async function saveWindowBounds(): Promise<void> {
    if (!mainWindow) {
        return;
    }

    settings = {
        ...settings,
        windowBounds: mainWindow.getBounds()
    };
    await writeSettings(settings);
}

function createTray(): void {
    tray = new Tray(path.join(__dirname, "../../assets/tray.png"));
    tray.setToolTip("Desktop News");
    tray.setContextMenu(Menu.buildFromTemplate([
        { label: "显示窗口", click: () => mainWindow?.show() },
        { label: "立即刷新", click: () => void refreshNews() },
        { type: "separator" },
        {
            label: "退出",
            click: () => {
                isQuitting = true;
                app.quit();
            }
        }
    ]));
}

function updateStartupSetting(enabled: boolean): void {
    app.setLoginItemSettings({
        openAtLogin: enabled,
        path: process.execPath
    });
}

async function refreshNews(): Promise<NewsState> {
    newsState = {
        ...newsState,
        loading: true,
        error: undefined
    };
    emitNewsState();

    try {
        const result = await refreshNewsService(settings);
        newsState = {
            items: result.items.length > 0 ? result.items : newsState.items,
            lastUpdatedAt: new Date().toISOString(),
            loading: false,
            error: result.error
        };
    } catch (error) {
        newsState = {
            ...newsState,
            loading: false,
            error: error instanceof Error ? error.message : "刷新失败"
        };
    }

    emitNewsState();
    return newsState;
}

function registerIpc(): void {
    ipcMain.handle("settings:get", () => settings);
    ipcMain.handle("settings:save", async (_event, nextSettings: AppSettings) => {
        settings = mergeSettings(nextSettings);
        updateStartupSetting(settings.launchAtStartup);
        await writeSettings(settings);
        cancelSchedule?.();
        cancelSchedule = scheduleDailyRefresh(settings.refreshTime, refreshNews);
        return settings;
    });
    ipcMain.handle("news:get-state", () => newsState);
    ipcMain.handle("news:refresh", () => refreshNews());
    ipcMain.handle("link:open", async (_event, urlText: string) => {
        const url = new URL(urlText);
        if (!["http:", "https:"].includes(url.protocol)) {
            throw new Error("仅支持打开 http 或 https 链接");
        }
        await shell.openExternal(url.toString());
    });
}

app.whenReady().then(async () => {
    settings = await readSettings();
    updateStartupSetting(settings.launchAtStartup);
    createWindow();
    createTray();
    registerIpc();
    cancelSchedule = scheduleDailyRefresh(settings.refreshTime, refreshNews);
    await refreshNews();
});

app.on("window-all-closed", () => {
    if (process.platform !== "darwin") {
        mainWindow = undefined;
    }
});

app.on("before-quit", () => {
    isQuitting = true;
    cancelSchedule?.();
});
```

- [ ] **Step 3: Add tray asset**

Create `assets/tray.png` as a 16x16 or 32x32 PNG icon. Use a simple cyan-on-dark icon for MVP.

- [ ] **Step 4: Run typecheck**

Run:

```powershell
npm run typecheck
```

Expected: PASS.

### Task 7: React Renderer UI

**Files:**
- Create: `src/renderer/main.tsx`
- Create: `src/renderer/App.tsx`
- Create: `src/renderer/styles.css`
- Create: `src/renderer/global.d.ts`

- [ ] **Step 1: Define renderer global API type**

Create `src/renderer/global.d.ts`:

```ts
import { DesktopNewsApi } from "../preload";

declare global {
    interface Window {
        desktopNews: DesktopNewsApi;
    }
}
```

- [ ] **Step 2: Create React entry**

Create `src/renderer/main.tsx`:

```tsx
import React from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import "./styles.css";

createRoot(document.getElementById("root") as HTMLElement).render(
    <React.StrictMode>
        <App />
    </React.StrictMode>
);
```

- [ ] **Step 3: Create compact floating UI**

Create `src/renderer/App.tsx`:

```tsx
import { useEffect, useMemo, useState } from "react";
import { NEWS_TAGS, AppSettings, NewsState, NewsTag } from "../shared/types";
import { DEFAULT_SETTINGS } from "../shared/settings";

export function App() {
    const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
    const [newsState, setNewsState] = useState<NewsState>({ items: [], loading: true });
    const [showSettings, setShowSettings] = useState(false);

    useEffect(() => {
        void window.desktopNews.getSettings().then(setSettings);
        void window.desktopNews.getNewsState().then(setNewsState);
        return window.desktopNews.onNewsState(setNewsState);
    }, []);

    const selectedTags = useMemo(() => new Set(settings.selectedTags), [settings.selectedTags]);

    async function saveSettings(nextSettings: AppSettings) {
        const saved = await window.desktopNews.saveSettings(nextSettings);
        setSettings(saved);
    }

    async function toggleTag(tag: NewsTag) {
        const nextTags = selectedTags.has(tag)
            ? settings.selectedTags.filter((item) => item !== tag)
            : [...settings.selectedTags, tag];

        await saveSettings({
            ...settings,
            selectedTags: nextTags.length > 0 ? nextTags : [tag]
        });
    }

    async function updateItemCount(value: number) {
        await saveSettings({
            ...settings,
            itemCount: value
        });
    }

    async function updateLaunchAtStartup(value: boolean) {
        await saveSettings({
            ...settings,
            launchAtStartup: value
        });
    }

    return (
        <main className="shell">
            <header className="titlebar">
                <div className="brand">
                    <span className="brand-mark" />
                    <div>
                        <strong>Daily Pulse</strong>
                        <span>{newsState.lastUpdatedAt ? new Date(newsState.lastUpdatedAt).toLocaleString() : "等待更新"}</span>
                    </div>
                </div>
                <div className="actions">
                    <button type="button" title="刷新" onClick={() => void window.desktopNews.refreshNews()}>
                        ↻
                    </button>
                    <button type="button" title="设置" onClick={() => setShowSettings((value) => !value)}>
                        ⚙
                    </button>
                </div>
            </header>

            <section className="tags" aria-label="热点标签">
                {NEWS_TAGS.map((tag) => (
                    <button
                        key={tag}
                        type="button"
                        className={selectedTags.has(tag) ? "tag active" : "tag"}
                        onClick={() => void toggleTag(tag)}
                    >
                        {tag}
                    </button>
                ))}
            </section>

            {showSettings ? (
                <section className="settings-panel">
                    <label>
                        展示数量
                        <input
                            type="number"
                            min={1}
                            max={50}
                            value={settings.itemCount}
                            onChange={(event) => void updateItemCount(Number(event.target.value))}
                        />
                    </label>
                    <label className="switch-row">
                        <span>开机自启动</span>
                        <input
                            type="checkbox"
                            checked={settings.launchAtStartup}
                            onChange={(event) => void updateLaunchAtStartup(event.target.checked)}
                        />
                    </label>
                </section>
            ) : null}

            {newsState.error ? <p className="status error">{newsState.error}</p> : null}
            {newsState.loading ? <p className="status">正在刷新热点...</p> : null}

            <section className="news-list">
                {newsState.items.map((item) => (
                    <button
                        className="news-card"
                        key={item.id}
                        type="button"
                        onClick={() => void window.desktopNews.openExternal(item.url)}
                    >
                        <span className="news-meta">{item.tag} · {item.source}</span>
                        <strong>{item.title}</strong>
                        {item.summary ? <span className="summary">{item.summary}</span> : null}
                    </button>
                ))}
            </section>
        </main>
    );
}
```

- [ ] **Step 4: Create styles**

Create `src/renderer/styles.css`:

```css
* {
    box-sizing: border-box;
}

html,
body,
#root {
    width: 100%;
    height: 100%;
    margin: 0;
    overflow: hidden;
    font-family: "Microsoft YaHei", "Segoe UI", sans-serif;
    color: #e9fbff;
    background: transparent;
}

button,
input {
    font: inherit;
}

.shell {
    width: 100%;
    height: 100%;
    padding: 14px;
    border: 1px solid rgba(92, 224, 255, 0.32);
    border-radius: 12px;
    background:
        linear-gradient(135deg, rgba(13, 31, 52, 0.96), rgba(5, 11, 22, 0.96)),
        #08111f;
    box-shadow: 0 24px 60px rgba(0, 0, 0, 0.42), inset 0 0 28px rgba(77, 209, 255, 0.08);
}

.titlebar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    -webkit-app-region: drag;
}

.brand {
    display: flex;
    align-items: center;
    gap: 10px;
    min-width: 0;
}

.brand-mark {
    width: 12px;
    height: 34px;
    border-radius: 999px;
    background: linear-gradient(#62f0ff, #4f7dff);
    box-shadow: 0 0 18px rgba(98, 240, 255, 0.72);
}

.brand strong,
.brand span {
    display: block;
}

.brand strong {
    font-size: 15px;
}

.brand span {
    margin-top: 2px;
    color: #80a9ba;
    font-size: 11px;
}

.actions {
    display: flex;
    gap: 6px;
    -webkit-app-region: no-drag;
}

.actions button {
    width: 30px;
    height: 30px;
    border: 1px solid rgba(96, 221, 255, 0.28);
    border-radius: 8px;
    color: #dffaff;
    background: rgba(13, 38, 61, 0.9);
    cursor: pointer;
}

.tags {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
    margin-top: 14px;
}

.tag {
    border: 1px solid rgba(104, 232, 255, 0.26);
    border-radius: 999px;
    padding: 5px 9px;
    color: #a9cfe0;
    background: rgba(12, 31, 50, 0.72);
    cursor: pointer;
}

.tag.active {
    color: #04121d;
    background: #68e8ff;
}

.settings-panel {
    display: grid;
    gap: 10px;
    margin-top: 12px;
    padding: 10px;
    border: 1px solid rgba(104, 232, 255, 0.2);
    border-radius: 8px;
    background: rgba(7, 21, 36, 0.82);
}

.settings-panel label,
.switch-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    color: #b6d8e8;
    font-size: 13px;
}

.settings-panel input[type="number"] {
    width: 72px;
    border: 1px solid rgba(104, 232, 255, 0.24);
    border-radius: 6px;
    padding: 4px 6px;
    color: #e9fbff;
    background: #071524;
}

.status {
    margin: 12px 0 0;
    color: #8cb7c8;
    font-size: 12px;
}

.status.error {
    color: #ffb4b4;
}

.news-list {
    display: grid;
    gap: 8px;
    margin-top: 12px;
    height: calc(100% - 130px);
    overflow: auto;
}

.news-card {
    display: grid;
    gap: 5px;
    width: 100%;
    min-height: 72px;
    padding: 10px;
    border: 1px solid rgba(75, 180, 222, 0.18);
    border-left: 3px solid #54e3ff;
    border-radius: 8px;
    color: #e9fbff;
    text-align: left;
    background: rgba(15, 37, 58, 0.82);
    cursor: pointer;
}

.news-card:hover {
    border-color: rgba(104, 232, 255, 0.52);
    background: rgba(19, 50, 76, 0.92);
}

.news-meta,
.summary {
    color: #8fb8c9;
    font-size: 11px;
}

.news-card strong {
    font-size: 13px;
    line-height: 1.45;
}

.summary {
    display: -webkit-box;
    overflow: hidden;
    -webkit-line-clamp: 2;
    -webkit-box-orient: vertical;
}
```

- [ ] **Step 5: Run typecheck**

Run:

```powershell
npm run typecheck
```

Expected: PASS.

### Task 8: Build Verification and Documentation Update

**Files:**
- Modify: `docs/软件操作说明书.md`
- Modify: `docs/软件版本说明书.md`
- Modify: `docs/排故记录.md` when verification issues occur.

- [ ] **Step 1: Run all automated checks**

Run:

```powershell
npm test
npm run typecheck
npm run build
```

Expected: all commands pass.

- [ ] **Step 2: Start the app**

Run:

```powershell
npm run dev
```

Expected: Electron opens a compact floating window after Vite starts.

- [ ] **Step 3: Manual smoke test**

Verify:

- Window can be dragged from the title bar.
- Window can be resized.
- Startup refresh begins automatically.
- Tag buttons toggle selection.
- Item count input saves value.
- Startup checkbox defaults to off.
- Refresh button triggers refresh.
- Clicking a card opens the default browser.
- Closing the window hides it to tray.
- Tray menu can show, refresh, and exit.

- [ ] **Step 4: Update operation document**

Append to `docs/软件操作说明书.md`:

```md
## 4. MVP 操作说明

### 4.1 启动软件

在开发环境中运行 `npm run dev` 启动软件。软件启动后显示紧凑悬浮窗，并自动刷新一次热点信息。

### 4.2 标签选择

点击顶部标签按钮可选择或取消热点分类。至少保留一个标签。

### 4.3 手动刷新

点击右上角刷新按钮可立即刷新热点信息。

### 4.4 设置

点击右上角设置按钮，可修改展示数量，并开启或关闭开机自启动。开机自启动默认关闭。

### 4.5 打开新闻

点击任意新闻卡片后，软件使用系统默认浏览器打开原始页面。

### 4.6 托盘操作

关闭主窗口时，软件隐藏到系统托盘。通过托盘菜单可显示窗口、立即刷新或退出软件。
```

- [ ] **Step 5: Update version document**

Append to `docs/软件版本说明书.md`:

```md
| 版本 | 日期 | 类型 | 说明 |
| --- | --- | --- | --- |
| 0.1.0 | 2026-05-23 | MVP | 完成 Electron + React 桌面热点悬浮窗、标签选择、刷新、托盘和自启动设置。 |
```

If the existing version table already exists, add only the `0.1.0` row to that table.

## Self-Review

- Spec coverage: scaffold, settings, data aggregation, daily refresh, external browser opening, floating window, tray, startup option, and docs are covered.
- Placeholder scan: no unfinished placeholder markers or vague implementation steps remain.
- Type consistency: shared `AppSettings`, `NewsItem`, `NewsState`, and `NewsTag` are defined once and reused by main, preload, and renderer.
- Known risk: `assets/tray.png` requires a real PNG file during implementation. If no icon asset exists, create a simple 32x32 PNG before running the app.
