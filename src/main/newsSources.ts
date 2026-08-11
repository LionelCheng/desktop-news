import { XMLParser } from "fast-xml-parser";
import type { RawNewsItem } from "../shared/news.js";
import { NEWS_TAGS, type NewsTag } from "../shared/types.js";
import { isBuiltInTag } from "../shared/tags.js";

interface SourceDefinition {
    tag: NewsTag;
    url: string;
    source: string;
    type: "feed" | "githubSearch" | "hupuHtml" | "hupuApi" | "webPage";
}

interface GitHubRepositorySearchResponse {
    items?: GitHubRepository[];
}

interface GitHubRepository {
    full_name?: string;
    name?: string;
    html_url?: string;
    description?: string | null;
    created_at?: string;
    pushed_at?: string;
    stargazers_count?: number;
}

interface HupuApiResponse {
    data?: {
        result?: {
            data?: HupuApiItem[];
        };
        topicThreads?: HupuApiItem[];
    };
}

interface HupuApiItem {
    id?: number | string;
    tid?: number | string;
    title?: string;
    content?: string;
    replies?: number;
    lights?: number;
    recNum?: number;
    recommendNum?: number;
    url?: string;
}

interface GenericJsonItem {
    title?: unknown;
    name?: unknown;
    url?: unknown;
    link?: unknown;
    href?: unknown;
    publishedAt?: unknown;
    published?: unknown;
    pubDate?: unknown;
    date?: unknown;
    time?: unknown;
    summary?: unknown;
    description?: unknown;
    content?: unknown;
    score?: unknown;
    comments?: unknown;
    likes?: unknown;
}

const HUPU_SOURCE = "\u864e\u6251";
const HEAT_LABEL = "\u70ed\u5ea6";

const SOURCES: SourceDefinition[] = [
    {
        tag: NEWS_TAGS[0],
        url: "https://api.github.com/search/repositories",
        source: "GitHub",
        type: "githubSearch"
    },
    {
        tag: NEWS_TAGS[1],
        url: "https://hnrss.org/newest?q=AI",
        source: "Hacker News",
        type: "feed"
    },
    {
        tag: NEWS_TAGS[2],
        url: "https://m.hupu.com/api/v2/search2?keyword=%E8%B6%B3%E7%90%83&puid=0&type=posts&topicId=0&page=1",
        source: HUPU_SOURCE,
        type: "hupuApi"
    },
    {
        tag: NEWS_TAGS[3],
        url: "https://nba.hupu.com/",
        source: HUPU_SOURCE,
        type: "hupuHtml"
    },
    {
        tag: NEWS_TAGS[4],
        url: "https://m.hupu.com/api/v2/search2?keyword=%E7%BE%BD%E6%AF%9B%E7%90%83&puid=0&type=posts&topicId=0&page=1",
        source: HUPU_SOURCE,
        type: "hupuApi"
    },
    {
        tag: NEWS_TAGS[5],
        url: "https://feeds.content.dowjones.io/public/rss/mw_topstories",
        source: "MarketWatch",
        type: "feed"
    },
    {
        tag: NEWS_TAGS[6],
        url: "https://hnrss.org/newest?q=technology",
        source: "Hacker News",
        type: "feed"
    }
];

function createCustomSource(tag: NewsTag): SourceDefinition {
    if (/[\u4e00-\u9fff]/.test(tag)) {
        return {
            tag,
            url: `https://m.hupu.com/api/v2/search2?keyword=${encodeURIComponent(tag)}&puid=0&type=posts&topicId=0&page=1`,
            source: HUPU_SOURCE,
            type: "hupuApi"
        };
    }

    return {
        tag,
        url: `https://hnrss.org/newest?q=${encodeURIComponent(tag)}`,
        source: "Hacker News",
        type: "feed"
    };
}

const parser = new XMLParser({
    ignoreAttributes: false,
    attributeNamePrefix: ""
});

function asArray<T>(value: T | T[] | undefined): T[] {
    if (value === undefined) {
        return [];
    }

    return Array.isArray(value) ? value : [value];
}

function extractText(value: unknown): string {
    if (typeof value === "string" || typeof value === "number") {
        return String(value);
    }

    if (value && typeof value === "object" && "#text" in value) {
        return String((value as { "#text": unknown })["#text"]);
    }

    return "";
}

function isCompleteItem(item: RawNewsItem): boolean {
    return Boolean(item.title.trim() && item.url.trim() && item.publishedAt.trim());
}

function extractLink(value: unknown): string {
    if (Array.isArray(value)) {
        const alternate = value.find((item) => {
            return item && typeof item === "object" && "href" in item;
        });

        return extractLink(alternate);
    }

    if (value && typeof value === "object" && "href" in value) {
        return String((value as { href: unknown }).href);
    }

    return extractText(value);
}

function parseFeed(body: string, source: SourceDefinition): RawNewsItem[] {
    const xml = parser.parse(body) as {
        rss?: { channel?: { item?: unknown | unknown[] } };
        feed?: { entry?: unknown | unknown[] };
    };
    const rssItems = asArray(xml.rss?.channel?.item);
    const feedItems = asArray(xml.feed?.entry);
    const entries = rssItems.length > 0 ? rssItems : feedItems;

    return entries.map((entry) => {
        const record = entry as Record<string, unknown>;
        const summary = extractText(record.description ?? record.summary);

        return {
            title: extractText(record.title),
            url: extractLink(record.link),
            source: source.source,
            publishedAt: extractText(record.pubDate ?? record.published ?? record.updated),
            summary,
            score: extractFeedScore(summary)
        };
    }).filter(isCompleteItem);
}

function extractFeedScore(summary: string): number | undefined {
    const cleanSummary = stripHtml(summary);
    const matches = cleanSummary.matchAll(/(?:Points|# Comments):\s*(\d+)/gi);
    const score = [...matches].reduce((total, match) => {
        return total + Number(match[1]);
    }, 0);

    return score > 0 ? score : undefined;
}

function decodeHtml(value: string): string {
    return value
        .replace(/&amp;/g, "&")
        .replace(/&lt;/g, "<")
        .replace(/&gt;/g, ">")
        .replace(/&quot;/g, "\"")
        .replace(/&#39;/g, "'");
}

function stripHtml(value: string): string {
    return decodeHtml(value.replace(/<[^>]*>/g, "").replace(/\s+/g, " ").trim());
}

function normalizeHupuDate(value: string | undefined): string {
    const dateText = value ?? new Date().toISOString().slice(0, 10);
    const parsedDate = new Date(`${dateText}T00:00:00.000Z`);

    return Number.isFinite(parsedDate.getTime()) ? parsedDate.toISOString() : new Date().toISOString();
}

function extractHupuScore(body: string): number | undefined {
    const matches = body.matchAll(/content-wrap-span1[^>]*>\s*(\d+)\s*<\/span>/g);
    const score = [...matches].reduce((total, match) => {
        return total + Number(match[1]);
    }, 0);

    return score > 0 ? score : undefined;
}

function createHupuSummary(source: SourceDefinition, score: number | undefined): string {
    return score === undefined ? source.source : `${source.source} ${HEAT_LABEL}: ${score}`;
}

function scoreFromValues(values: Array<number | undefined>): number | undefined {
    const score = values.reduce<number>((total, value) => {
        return total + (value ?? 0);
    }, 0);

    return score > 0 ? score : undefined;
}

function parseHupuSearchItems(body: string, source: SourceDefinition): RawNewsItem[] {
    const matches = body.matchAll(
        /<a(?=[^>]*class="content-wrap-span")(?=[^>]*href="https:\/\/bbs\.hupu\.com\/\d+\.html")[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/g
    );

    return [...matches].map((match) => {
        const remainingBody = body.slice(match.index);
        const blockEndIndex = remainingBody.indexOf("</div>");
        const itemBlock = blockEndIndex >= 0 ? remainingBody.slice(0, blockEndIndex) : remainingBody;
        const date = remainingBody.match(/<span>(\d{4}-\d{2}-\d{2})<\/span>/)?.[1];
        const score = extractHupuScore(itemBlock);

        return {
            title: stripHtml(match[2]),
            url: match[1],
            source: source.source,
            publishedAt: normalizeHupuDate(date),
            summary: createHupuSummary(source, score),
            score
        };
    }).filter(isCompleteItem);
}

function parseHupuListItems(body: string, source: SourceDefinition): RawNewsItem[] {
    const matches = body.matchAll(
        /<a[^>]*href=["']([^"']*bbs\.hupu\.com\/\d+\.html)["'][^>]*class=["'][^"']*list-item-link[^"']*["'][^>]*>([\s\S]*?)<\/a>/g
    );

    return [...matches].map((match) => ({
        title: stripHtml(match[2]),
        url: match[1],
        source: source.source,
        publishedAt: normalizeHupuDate(undefined),
        summary: source.source
    })).filter(isCompleteItem);
}

function dedupeItems(items: RawNewsItem[]): RawNewsItem[] {
    const seenUrls = new Set<string>();
    const uniqueItems: RawNewsItem[] = [];

    for (const item of items) {
        if (seenUrls.has(item.url)) {
            continue;
        }

        seenUrls.add(item.url);
        uniqueItems.push(item);
    }

    return uniqueItems;
}

function createConfiguredSource(tag: NewsTag, sourceUrl: string): SourceDefinition {
    const url = new URL(sourceUrl);

    return {
        tag,
        url: sourceUrl,
        source: url.hostname,
        type: "webPage"
    };
}

function normalizeConfiguredDate(value: unknown): string {
    if (typeof value === "number" && Number.isFinite(value)) {
        const date = new Date(value);

        return Number.isFinite(date.getTime()) ? date.toISOString() : normalizeHupuDate(undefined);
    }

    if (typeof value !== "string" || value.trim() === "") {
        return normalizeHupuDate(undefined);
    }

    const parsedDate = new Date(value);

    return Number.isFinite(parsedDate.getTime())
        ? parsedDate.toISOString()
        : normalizeHupuDate(value.slice(0, 10));
}

function extractConfiguredJsonItems(data: unknown): GenericJsonItem[] {
    if (Array.isArray(data)) {
        return data as GenericJsonItem[];
    }

    if (!data || typeof data !== "object") {
        return [];
    }

    const record = data as Record<string, unknown>;
    const candidates = [record.items, record.data, record.articles, record.results];

    for (const candidate of candidates) {
        if (Array.isArray(candidate)) {
            return candidate as GenericJsonItem[];
        }
    }

    return [];
}

function parseConfiguredJson(body: string, source: SourceDefinition): RawNewsItem[] {
    const data = JSON.parse(body) as unknown;

    return extractConfiguredJsonItems(data).map((item) => {
        const title = extractText(item.title ?? item.name);
        const rawUrl = extractText(item.url ?? item.link ?? item.href);
        const summary = stripHtml(extractText(item.summary ?? item.description ?? item.content));
        const score = scoreFromValues([
            typeof item.score === "number" ? item.score : undefined,
            typeof item.comments === "number" ? item.comments : undefined,
            typeof item.likes === "number" ? item.likes : undefined
        ]);

        try {
            const itemUrl = new URL(rawUrl, source.url);

            return {
                title: stripHtml(title),
                url: itemUrl.href,
                source: source.source,
                publishedAt: normalizeConfiguredDate(
                    item.publishedAt ?? item.published ?? item.pubDate ?? item.date ?? item.time
                ),
                summary: summary || source.source,
                score
            };
        } catch {
            return {
                title: "",
                url: "",
                source: source.source,
                publishedAt: "",
                summary: ""
            };
        }
    }).filter(isCompleteItem);
}

function parseWebPage(body: string, source: SourceDefinition): RawNewsItem[] {
    const matches = body.matchAll(/<a\b[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi);
    const items = [...matches].map((match) => {
        const title = stripHtml(match[2]);

        try {
            const itemUrl = new URL(decodeHtml(match[1]), source.url);

            if (!["http:", "https:"].includes(itemUrl.protocol)) {
                throw new Error("invalid protocol");
            }

            return {
                title,
                url: itemUrl.href,
                source: source.source,
                publishedAt: normalizeHupuDate(undefined),
                summary: source.source
            };
        } catch {
            return {
                title: "",
                url: "",
                source: source.source,
                publishedAt: "",
                summary: ""
            };
        }
    }).filter((item) => isCompleteItem(item) && item.title.length >= 6);

    return dedupeItems(items).slice(0, 30);
}

async function fetchConfiguredSource(tag: NewsTag, sourceUrl: string): Promise<RawNewsItem[]> {
    const source = createConfiguredSource(tag, sourceUrl);
    const response = await fetch(source.url, {
        headers: {
            "user-agent": "desktop-news/0.1.0"
        }
    });

    if (!response.ok) {
        throw new Error(`${source.source} 璇锋眰澶辫触锛?{response.status}`);
    }

    const contentType = response.headers.get("content-type") ?? "";
    const body = await response.text();
    const trimmedBody = body.trim();

    if (
        contentType.includes("xml") ||
        trimmedBody.startsWith("<?xml") ||
        trimmedBody.includes("<rss") ||
        trimmedBody.includes("<feed")
    ) {
        return parseFeed(body, { ...source, type: "feed" });
    }

    if (
        contentType.includes("json") ||
        trimmedBody.startsWith("{") ||
        trimmedBody.startsWith("[")
    ) {
        return parseConfiguredJson(body, source);
    }

    return parseWebPage(body, source);
}

async function fetchConfiguredSources(
    tag: NewsTag,
    sourceUrls: string[]
): Promise<RawNewsItem[]> {
    const settled = await Promise.allSettled(
        sourceUrls.map((sourceUrl) => fetchConfiguredSource(tag, sourceUrl))
    );
    const items = settled.flatMap((result) => {
        return result.status === "fulfilled" ? result.value : [];
    });
    const failures = settled.filter((result) => result.status === "rejected").length;

    if (items.length === 0 && failures > 0) {
        throw new Error("configured sources failed");
    }

    return dedupeItems(items);
}

function parseHupuHtml(body: string, source: SourceDefinition): RawNewsItem[] {
    const items = [...parseHupuSearchItems(body, source), ...parseHupuListItems(body, source)];

    return dedupeItems(items).sort((first, second) => {
        const firstScore = first.score ?? Number.NEGATIVE_INFINITY;
        const secondScore = second.score ?? Number.NEGATIVE_INFINITY;

        if (firstScore !== secondScore) {
            return secondScore - firstScore;
        }

        return new Date(second.publishedAt).getTime() - new Date(first.publishedAt).getTime();
    });
}

function parseHupuApi(data: HupuApiResponse, source: SourceDefinition): RawNewsItem[] {
    const items = data.data?.result?.data ?? data.data?.topicThreads ?? [];

    return items.map((item) => {
        const id = item.id ?? item.tid ?? "";
        const score = scoreFromValues([
            item.replies,
            item.lights,
            item.recNum,
            item.recommendNum
        ]);
        const summary = stripHtml(item.content ?? "");

        return {
            title: stripHtml(item.title ?? ""),
            url: item.url ?? `https://m.hupu.com/bbs/${id}.html`,
            source: source.source,
            publishedAt: normalizeHupuDate(undefined),
            summary: summary ? `${summary} ${HEAT_LABEL}: ${score ?? 0}` : createHupuSummary(source, score),
            score
        };
    }).filter(isCompleteItem).sort((first, second) => {
        const firstScore = first.score ?? Number.NEGATIVE_INFINITY;
        const secondScore = second.score ?? Number.NEGATIVE_INFINITY;

        if (firstScore !== secondScore) {
            return secondScore - firstScore;
        }

        return new Date(second.publishedAt).getTime() - new Date(first.publishedAt).getTime();
    });
}

function parseGitHubSearch(
    data: GitHubRepositorySearchResponse,
    source: SourceDefinition
): RawNewsItem[] {
    return (data.items ?? []).map((repository) => {
        const title = repository.full_name ?? repository.name ?? "";
        const stars = repository.stargazers_count ?? 0;
        const description = repository.description?.trim() ?? "";
        const summary = description ? `${description} Stars: ${stars}` : `Stars: ${stars}`;

        return {
            title,
            url: repository.html_url ?? "",
            source: source.source,
            publishedAt: repository.created_at ?? repository.pushed_at ?? "",
            summary,
            score: stars
        };
    }).filter(isCompleteItem);
}

function getPastWeekDate(): string {
    const pastWeek = new Date();
    pastWeek.setUTCDate(pastWeek.getUTCDate() - 7);

    return pastWeek.toISOString().slice(0, 10);
}

async function fetchGitHubSearch(source: SourceDefinition): Promise<RawNewsItem[]> {
    const url = new URL(source.url);
    url.searchParams.set("q", `created:>${getPastWeekDate()}`);
    url.searchParams.set("sort", "stars");
    url.searchParams.set("order", "desc");
    url.searchParams.set("per_page", "15");

    const response = await fetch(url, {
        headers: {
            accept: "application/vnd.github+json",
            "user-agent": "desktop-news/0.1.0"
        }
    });

    if (!response.ok) {
        throw new Error(`${source.source} 请求失败：${response.status}`);
    }

    const data = (await response.json()) as GitHubRepositorySearchResponse;

    return parseGitHubSearch(data, source);
}

/**
 * 拉取指定标签对应的公开新闻数据源，并解析为应用内部统一的原始新闻条目。
 *
 * @param tag 需要刷新的新闻标签。
 * @returns 解析完成且具备标题、链接、发布时间的原始新闻条目。
 */
export async function fetchTagItems(
    tag: NewsTag,
    sourceUrls: string[] = []
): Promise<RawNewsItem[]> {
    if (sourceUrls.length > 0) {
        return fetchConfiguredSources(tag, sourceUrls);
    }

    const source = SOURCES.find((item) => item.tag === tag) ?? (
        isBuiltInTag(tag) ? undefined : createCustomSource(tag)
    );

    if (!source) {
        return [];
    }

    if (source.type === "githubSearch") {
        return fetchGitHubSearch(source);
    }

    const response = await fetch(source.url, {
        headers: {
            "user-agent": "desktop-news/0.1.0"
        }
    });

    if (!response.ok) {
        throw new Error(`${source.source} 请求失败：${response.status}`);
    }

    if (source.type === "hupuApi") {
        const data = (await response.json()) as HupuApiResponse;

        return parseHupuApi(data, source);
    }

    const body = await response.text();

    if (source.type === "hupuHtml") {
        return parseHupuHtml(body, source);
    }

    return parseFeed(body, source);
}
