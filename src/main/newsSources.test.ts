import { afterEach, describe, expect, it, vi } from "vitest";
import { NEWS_TAGS } from "../shared/types.js";
import { fetchTagItems } from "./newsSources.js";

function mockFetchText(body: string, contentType: string) {
    return vi.spyOn(globalThis, "fetch").mockResolvedValue({
        ok: true,
        headers: new Headers({ "content-type": contentType }),
        text: async () => body,
        json: async () => ({})
    } as Response);
}

function mockFetchJson(body: unknown) {
    return vi.spyOn(globalThis, "fetch").mockResolvedValue({
        ok: true,
        headers: new Headers({ "content-type": "application/json" }),
        json: async () => body
    } as Response);
}

describe("fetchTagItems", () => {
    afterEach(() => {
        vi.useRealTimers();
        vi.restoreAllMocks();
    });

    it("loads GitHub projects created in the past week sorted by stars", async () => {
        vi.setSystemTime(new Date("2026-05-25T10:00:00.000Z"));
        const fetchSpy = mockFetchJson({
            items: [
                {
                    full_name: "owner/project",
                    html_url: "https://github.com/owner/project",
                    description: "Useful project",
                    created_at: "2026-05-24T01:00:00Z",
                    stargazers_count: 321
                }
            ]
        });

        const items = await fetchTagItems(NEWS_TAGS[0]);
        const requestedUrl = new URL(fetchSpy.mock.calls[0][0].toString());
        const query = requestedUrl.searchParams.get("q") ?? "";

        expect(requestedUrl.hostname).toBe("api.github.com");
        expect(query).toBe("created:>2026-05-18");
        expect(requestedUrl.searchParams.get("sort")).toBe("stars");
        expect(requestedUrl.searchParams.get("order")).toBe("desc");
        expect(items[0]).toMatchObject({
            title: "owner/project",
            url: "https://github.com/owner/project",
            summary: "Useful project Stars: 321",
            score: 321,
            publishedAt: "2026-05-24T01:00:00Z"
        });
    });

    it("uses Hupu pages for sports tags", async () => {
        const fetchSpy = mockFetchText(
            [
                "<div class=\"list-item\">",
                "<a href=\"https://bbs.hupu.com/1.html\" class=\"list-item-link\">Basketball</a>",
                "</div>"
            ].join(""),
            "text/html"
        );

        await fetchTagItems(NEWS_TAGS[2]);
        await fetchTagItems(NEWS_TAGS[3]);
        await fetchTagItems(NEWS_TAGS[4]);

        const urls = fetchSpy.mock.calls.map((call) => call[0].toString());

        expect(urls[0]).toBe(
            "https://m.hupu.com/api/v2/search2?keyword=%E8%B6%B3%E7%90%83&puid=0&type=posts&topicId=0&page=1"
        );
        expect(urls[1]).toBe("https://nba.hupu.com/");
        expect(urls[2]).toBe(
            "https://m.hupu.com/api/v2/search2?keyword=%E7%BE%BD%E6%AF%9B%E7%90%83&puid=0&type=posts&topicId=0&page=1"
        );
    });

    it("parses Hupu API items with interaction score", async () => {
        mockFetchJson({
            data: {
                result: {
                    data: [
                        {
                            id: 639507997,
                            title: "Badminton <font color='red'>hot</font>",
                            content: "Match summary",
                            replies: 12,
                            lights: 2,
                            recNum: 7,
                            url: "https://m.hupu.com/bbs/639507997.html"
                        }
                    ]
                }
            }
        });

        const items = await fetchTagItems(NEWS_TAGS[4]);

        expect(items[0]).toMatchObject({
            title: "Badminton hot",
            url: "https://m.hupu.com/bbs/639507997.html",
            source: "虎扑",
            summary: "Match summary 热度: 21",
            score: 21
        });
    });

    it("parses Hupu search links with interaction score", async () => {
        mockFetchText(
            [
                "<div class=\"content-wrap\">",
                "<a href=\"https://bbs.hupu.com/639507997.html\" class=\"content-wrap-span\">",
                "Hupu badminton title <font color='#c01e2f'>hot</font></a>",
                "<a class=\"content-wrap-span\" href=\"https://bbs.hupu.com/252\">badminton</a>",
                "<span>2026-05-24</span>",
                "<span class=\"content-wrap-span1\">6</span>",
                "<span class=\"content-wrap-span1\">5</span>",
                "<span class=\"content-wrap-span1\">1</span>",
                "</div>"
            ].join(""),
            "text/html"
        );

        const items = await fetchTagItems(NEWS_TAGS[3]);

        expect(items[0]).toMatchObject({
            title: "Hupu badminton title hot",
            url: "https://bbs.hupu.com/639507997.html",
            source: "虎扑",
            summary: "虎扑 热度: 12",
            score: 12
        });
        expect(items[0].publishedAt).toBe("2026-05-24T00:00:00.000Z");
    });

    it("sorts Hupu items by interaction score", async () => {
        mockFetchText(
            [
                "<div class=\"content-wrap\">",
                "<a class=\"content-wrap-span\" href=\"https://bbs.hupu.com/1.html\">low</a>",
                "<a class=\"content-wrap-span\" href=\"https://bbs.hupu.com/252\">badminton</a>",
                "<span>2026-05-24</span><span class=\"content-wrap-span1\">1</span>",
                "<span class=\"content-wrap-span1\">0</span><span class=\"content-wrap-span1\">0</span>",
                "</div>",
                "<div class=\"content-wrap\">",
                "<a class=\"content-wrap-span\" href=\"https://bbs.hupu.com/2.html\">high</a>",
                "<a class=\"content-wrap-span\" href=\"https://bbs.hupu.com/252\">badminton</a>",
                "<span>2026-05-24</span><span class=\"content-wrap-span1\">8</span>",
                "<span class=\"content-wrap-span1\">5</span><span class=\"content-wrap-span1\">2</span>",
                "</div>"
            ].join(""),
            "text/html"
        );

        const items = await fetchTagItems(NEWS_TAGS[3]);

        expect(items.map((item) => item.title)).toEqual(["high", "low"]);
    });

    it("uses a non-future date for Hupu list items without an explicit date", async () => {
        mockFetchText(
            [
                "<div class=\"list-item\">",
                "<a href=\"https://bbs.hupu.com/639508677.html\" class=\"list-item-link\">",
                "CBA schedule</a>",
                "</div>"
            ].join(""),
            "text/html"
        );

        const items = await fetchTagItems(NEWS_TAGS[3]);

        expect(items[0]).toMatchObject({
            title: "CBA schedule",
            url: "https://bbs.hupu.com/639508677.html",
            source: "虎扑"
        });
        expect(items[0].publishedAt.endsWith("T00:00:00.000Z")).toBe(true);
    });

    it("uses reachable RSS feeds for finance and technology tags", async () => {
        const fetchSpy = mockFetchText(
            [
                "<?xml version=\"1.0\"?><rss><channel><item>",
                "<title>Latest item</title>",
                "<link>https://example.com/item</link>",
                "<pubDate>Sun, 24 May 2026 01:00:00 +0000</pubDate>",
                "<description>Summary</description>",
                "</item></channel></rss>"
            ].join(""),
            "application/rss+xml"
        );

        await fetchTagItems(NEWS_TAGS[5]);
        await fetchTagItems(NEWS_TAGS[6]);

        const urls = fetchSpy.mock.calls.map((call) => call[0].toString());

        expect(urls[0]).toBe("https://feeds.content.dowjones.io/public/rss/mw_topstories");
        expect(urls[1]).toBe("https://hnrss.org/newest?q=technology");
    });

    it("uses the tag name as a keyword source for custom tags", async () => {
        const fetchSpy = mockFetchText(
            [
                "<?xml version=\"1.0\"?><rss><channel><item>",
                "<title>Custom item</title>",
                "<link>https://example.com/custom</link>",
                "<pubDate>Sun, 24 May 2026 01:00:00 +0000</pubDate>",
                "<description>Custom summary</description>",
                "</item></channel></rss>"
            ].join(""),
            "application/rss+xml"
        );

        const items = await fetchTagItems("OpenAI");
        const requestedUrl = new URL(fetchSpy.mock.calls[0][0].toString());

        expect(requestedUrl.hostname).toBe("hnrss.org");
        expect(requestedUrl.pathname).toBe("/newest");
        expect(requestedUrl.searchParams.get("q")).toBe("OpenAI");
        expect(items[0]).toMatchObject({
            title: "Custom item",
            url: "https://example.com/custom",
            source: "Hacker News"
        });
    });

    it("uses configured source urls before built-in sources", async () => {
        const fetchSpy = mockFetchText(
            [
                "<?xml version=\"1.0\"?><rss><channel><item>",
                "<title>Custom RSS item</title>",
                "<link>https://example.com/custom-rss</link>",
                "<pubDate>Sun, 24 May 2026 01:00:00 +0000</pubDate>",
                "<description>Custom RSS summary</description>",
                "</item></channel></rss>"
            ].join(""),
            "application/rss+xml"
        );

        const items = await fetchTagItems(NEWS_TAGS[0], ["https://example.com/rss.xml"]);

        expect(fetchSpy.mock.calls[0][0].toString()).toBe("https://example.com/rss.xml");
        expect(items[0]).toMatchObject({
            title: "Custom RSS item",
            url: "https://example.com/custom-rss",
            source: "example.com",
            summary: "Custom RSS summary"
        });
    });

    it("parses ordinary web page links from configured source urls", async () => {
        mockFetchText(
            [
                "<html><body>",
                "<a href=\"/news/1.html\">Important sports headline</a>",
                "<a href=\"javascript:void(0)\">Invalid link</a>",
                "</body></html>"
            ].join(""),
            "text/html"
        );

        const items = await fetchTagItems("体育", ["https://sports.sina.com.cn/"]);

        expect(items[0]).toMatchObject({
            title: "Important sports headline",
            url: "https://sports.sina.com.cn/news/1.html",
            source: "sports.sina.com.cn",
            summary: "sports.sina.com.cn"
        });
        expect(items[0].publishedAt.endsWith("T00:00:00.000Z")).toBe(true);
    });
});
