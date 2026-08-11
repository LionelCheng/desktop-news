import { describe, expect, it } from "vitest";
import { filterRecentItems, limitItems, normalizeRawItem } from "./news.js";
import { NEWS_TAGS, type NewsItem } from "./types.js";

const TAG = NEWS_TAGS[1];

// 测试数据工厂保持字段完整，避免每个用例重复铺陈无关属性。
function createItem(overrides: Partial<NewsItem>): NewsItem {
    return {
        id: overrides.url ?? "https://example.com/default",
        title: "默认标题",
        url: "https://example.com/default",
        source: "默认来源",
        tag: TAG,
        publishedAt: "2026-05-23T10:00:00.000Z",
        ...overrides
    };
}

describe("news normalization", () => {
    it("normalizes source data into NewsItem", () => {
        const item = normalizeRawItem(
            {
                title: "  新模型发布  ",
                url: "https://example.com/news/1",
                source: "  Example News  ",
                publishedAt: "2026-05-23T12:34:56+08:00",
                summary: "  摘要内容  "
            },
            TAG
        );

        expect(item).toEqual({
            id: "https://example.com/news/1",
            title: "新模型发布",
            url: "https://example.com/news/1",
            source: "Example News",
            tag: TAG,
            publishedAt: "2026-05-23T04:34:56.000Z",
            summary: "摘要内容"
        });
    });

    it("keeps invalid publishedAt and excludes it from recent items", () => {
        const now = new Date("2026-05-23T12:00:00.000Z");
        const item = normalizeRawItem(
            {
                title: "Invalid date",
                url: "https://example.com/news/invalid-date",
                source: "Example News",
                publishedAt: "not-a-date"
            },
            TAG
        );

        expect(item.publishedAt).toBe("not-a-date");
        expect(filterRecentItems([item], now)).toEqual([]);
    });

    it("keeps only items from the selected time range", () => {
        const now = new Date("2026-05-23T12:00:00.000Z");
        const items = [
            createItem({
                url: "https://example.com/current",
                publishedAt: "2026-05-23T12:00:00.000Z"
            }),
            createItem({
                url: "https://example.com/recent",
                publishedAt: "2026-05-22T12:00:00.000Z"
            }),
            createItem({
                url: "https://example.com/old",
                publishedAt: "2026-05-22T11:59:59.999Z"
            }),
            createItem({
                url: "https://example.com/future",
                publishedAt: "2026-05-23T12:00:00.001Z"
            }),
            createItem({
                url: "https://example.com/invalid",
                publishedAt: "not-a-date"
            })
        ];

        const recentItems = filterRecentItems(items, now, "day");

        expect(recentItems.map((item) => item.url)).toEqual([
            "https://example.com/current",
            "https://example.com/recent"
        ]);
    });

    it("supports week and month time ranges", () => {
        const now = new Date("2026-05-23T12:00:00.000Z");
        const items = [
            createItem({
                url: "https://example.com/week",
                publishedAt: "2026-05-16T12:00:00.000Z"
            }),
            createItem({
                url: "https://example.com/month",
                publishedAt: "2026-04-23T12:00:00.000Z"
            }),
            createItem({
                url: "https://example.com/old",
                publishedAt: "2026-04-23T11:59:59.999Z"
            })
        ];

        expect(filterRecentItems(items, now, "week").map((item) => item.url)).toEqual([
            "https://example.com/week"
        ]);
        expect(filterRecentItems(items, now, "month").map((item) => item.url)).toEqual([
            "https://example.com/week",
            "https://example.com/month"
        ]);
    });

    it("deduplicates by url keeping newest duplicate, sorts newest first, and limits count", () => {
        const items = [
            createItem({
                title: "旧重复",
                url: "https://example.com/duplicate",
                publishedAt: "2026-05-23T09:00:00.000Z"
            }),
            createItem({
                title: "最新条目",
                url: "https://example.com/newest",
                publishedAt: "2026-05-23T11:00:00.000Z"
            }),
            createItem({
                title: "新重复",
                url: "https://example.com/duplicate",
                publishedAt: "2026-05-23T10:00:00.000Z"
            }),
            createItem({
                title: "较旧条目",
                url: "https://example.com/older",
                publishedAt: "2026-05-23T08:00:00.000Z"
            })
        ];

        const limitedItems = limitItems(items, 2);

        expect(limitedItems.map((item) => item.title)).toEqual(["最新条目", "新重复"]);
        expect(limitItems(items, 0)).toEqual([]);
    });

    it("sorts by interaction score before published time when score is available", () => {
        const items = [
            createItem({
                title: "newer low score",
                url: "https://example.com/newer-low",
                publishedAt: "2026-05-23T11:00:00.000Z",
                score: 1
            }),
            createItem({
                title: "older high score",
                url: "https://example.com/older-high",
                publishedAt: "2026-05-23T09:00:00.000Z",
                score: 10
            }),
            createItem({
                title: "no score newest",
                url: "https://example.com/no-score",
                publishedAt: "2026-05-23T12:00:00.000Z"
            })
        ];

        expect(limitItems(items, 3).map((item) => item.title)).toEqual([
            "older high score",
            "newer low score",
            "no score newest"
        ]);
    });
});
