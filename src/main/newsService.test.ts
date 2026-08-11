import { describe, expect, it } from "vitest";
import type { RawNewsItem } from "../shared/news.js";
import { NEWS_TAGS, type AppSettings, type NewsTag } from "../shared/types.js";
import { refreshNews, type TagFetcher, type TextTranslator } from "./newsService.js";

const identityTranslator: TextTranslator = async (text) => text;

function createSettings(selectedTags: NewsTag[], itemCount: number): AppSettings {
    return {
        selectedTags,
        customTags: [],
        hiddenBuiltInTags: [],
        tagOrder: [...NEWS_TAGS],
        itemCount,
        timeRange: "day",
        refreshTime: "09:00",
        launchAtStartup: false,
        tagSources: {}
    };
}

function createRawItem(
    tag: NewsTag,
    index: number,
    publishedAt: string,
    url = `https://example.com/${encodeURIComponent(tag)}/${index}`,
    summary?: string
): RawNewsItem {
    const item: RawNewsItem = {
        title: `title-${index}`,
        url,
        source: `source-${index}`,
        publishedAt
    };

    if (summary !== undefined) {
        item.summary = summary;
    }

    return item;
}

describe("refreshNews", () => {
    it("aggregates selected tags, keeps recent items, and limits returned count", async () => {
        const now = new Date("2026-05-23T12:00:00.000Z");
        const firstTag = NEWS_TAGS[0];
        const secondTag = NEWS_TAGS[1];
        const calls: NewsTag[] = [];
        const fetcher: TagFetcher = async (tag) => {
            calls.push(tag);

            if (tag === firstTag) {
                return [
                    createRawItem(tag, 1, "2026-05-23T11:00:00.000Z"),
                    createRawItem(tag, 2, "2026-05-22T11:59:59.999Z")
                ];
            }

            return [
                createRawItem(tag, 3, "2026-05-23T10:00:00.000Z"),
                createRawItem(tag, 4, "2026-05-23T09:00:00.000Z")
            ];
        };

        const result = await refreshNews(
            createSettings([firstTag, secondTag], 2),
            fetcher,
            now,
            identityTranslator
        );

        expect(calls).toEqual([firstTag, secondTag]);
        expect(result.error).toBeUndefined();
        expect(result.items).toHaveLength(2);
        expect(result.items.map((item) => item.title)).toEqual(["title-1", "title-3"]);
        expect(result.items.map((item) => item.tag)).toEqual([firstTag, secondTag]);
        expect(result.items.every((item) => item.publishedAt.endsWith(".000Z"))).toBe(true);
    });

    it("translates returned news titles and summaries to Chinese", async () => {
        const now = new Date("2026-05-23T12:00:00.000Z");
        const firstTag = NEWS_TAGS[1];
        const translatedTexts: string[] = [];
        const fetcher: TagFetcher = async (tag) => {
            return [
                createRawItem(
                    tag,
                    1,
                    "2026-05-23T11:00:00.000Z",
                    "https://example.com/translated",
                    "AI summary"
                )
            ];
        };
        const translator: TextTranslator = async (text) => {
            translatedTexts.push(text);

            if (text === "title-1") {
                return "中文标题";
            }

            return "中文摘要";
        };

        const result = await refreshNews(
            createSettings([firstTag], 5),
            fetcher,
            now,
            translator
        );

        expect(translatedTexts).toEqual(["title-1", "AI summary"]);
        expect(result.items[0].title).toBe("中文标题");
        expect(result.items[0].summary).toBe("中文摘要");
    });

    it("uses the selected time range when filtering news", async () => {
        const now = new Date("2026-05-23T12:00:00.000Z");
        const firstTag = NEWS_TAGS[1];
        const fetcher: TagFetcher = async (tag) => {
            return [
                createRawItem(tag, 1, "2026-05-17T12:00:00.000Z"),
                createRawItem(tag, 2, "2026-05-16T11:59:59.999Z")
            ];
        };
        const settings = {
            ...createSettings([firstTag], 5),
            timeRange: "week" as const
        };

        const result = await refreshNews(settings, fetcher, now, identityTranslator);

        expect(result.items.map((item) => item.title)).toEqual(["title-1"]);
    });

    it("keeps original title and summary when translation fails", async () => {
        const now = new Date("2026-05-23T12:00:00.000Z");
        const firstTag = NEWS_TAGS[1];
        const fetcher: TagFetcher = async (tag) => {
            return [
                createRawItem(
                    tag,
                    1,
                    "2026-05-23T11:00:00.000Z",
                    "https://example.com/fallback",
                    "AI summary"
                )
            ];
        };
        const translator: TextTranslator = async () => {
            throw new Error("translation failed");
        };

        const result = await refreshNews(
            createSettings([firstTag], 5),
            fetcher,
            now,
            translator
        );

        expect(result.items[0].title).toBe("title-1");
        expect(result.items[0].summary).toBe("AI summary");
    });

    it("returns other tag results when one tag source fails", async () => {
        const now = new Date("2026-05-23T12:00:00.000Z");
        const firstTag = NEWS_TAGS[0];
        const secondTag = NEWS_TAGS[1];
        const fetcher: TagFetcher = async (tag) => {
            if (tag === firstTag) {
                throw new Error("source failed");
            }

            return [createRawItem(tag, 1, "2026-05-23T11:00:00.000Z")];
        };

        const result = await refreshNews(
            createSettings([firstTag, secondTag], 5),
            fetcher,
            now,
            identityTranslator
        );

        expect(result.items.map((item) => item.tag)).toEqual([secondTag]);
        expect(result.error).toBe("1 个标签数据源刷新失败");
    });

    it("returns empty items and error when all tag sources fail", async () => {
        const now = new Date("2026-05-23T12:00:00.000Z");
        const firstTag = NEWS_TAGS[0];
        const secondTag = NEWS_TAGS[1];
        const fetcher: TagFetcher = async () => {
            throw new Error("source failed");
        };

        const result = await refreshNews(
            createSettings([firstTag, secondTag], 5),
            fetcher,
            now,
            identityTranslator
        );

        expect(result.items).toEqual([]);
        expect(result.error).toBe("2 个标签数据源刷新失败");
    });
    it("passes configured source urls to the tag fetcher", async () => {
        const now = new Date("2026-05-23T12:00:00.000Z");
        const firstTag = NEWS_TAGS[1];
        const calls: Array<{ tag: NewsTag; sourceUrls?: string[] }> = [];
        const fetcher: TagFetcher = async (tag, sourceUrls) => {
            calls.push({ tag, sourceUrls });

            return [createRawItem(tag, 1, "2026-05-23T11:00:00.000Z")];
        };
        const settings = {
            ...createSettings([firstTag], 5),
            tagSources: {
                [firstTag]: ["https://example.com/rss.xml"]
            }
        };

        await refreshNews(settings, fetcher, now, identityTranslator);

        expect(calls).toEqual([
            { tag: firstTag, sourceUrls: ["https://example.com/rss.xml"] }
        ]);
    });
});
