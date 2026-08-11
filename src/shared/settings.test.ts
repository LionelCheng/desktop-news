import { describe, expect, it } from "vitest";
import { DEFAULT_SETTINGS, mergeSettings } from "./settings.js";
import { NEWS_TAGS } from "./types.js";

describe("mergeSettings", () => {
    it("returns defaults when saved settings are missing", () => {
        expect(mergeSettings(undefined)).toEqual(DEFAULT_SETTINGS);
    });

    it("returns an isolated selectedTags copy when saved settings are missing", () => {
        const originalTags = [...DEFAULT_SETTINGS.selectedTags];

        try {
            const settings = mergeSettings(undefined);
            settings.selectedTags.push(NEWS_TAGS[5]);

            expect(DEFAULT_SETTINGS.selectedTags).toEqual(originalTags);
        } finally {
            DEFAULT_SETTINGS.selectedTags.splice(
                0,
                DEFAULT_SETTINGS.selectedTags.length,
                ...originalTags
            );
        }
    });

    it("keeps valid saved values and fills missing defaults", () => {
        const settings = mergeSettings({
            selectedTags: [NEWS_TAGS[5]],
            itemCount: 6,
            timeRange: "week",
            customTags: ["OpenAI"]
        });

        expect(settings.selectedTags).toEqual([NEWS_TAGS[5]]);
        expect(settings.customTags).toEqual(["OpenAI"]);
        expect(settings.itemCount).toBe(6);
        expect(settings.timeRange).toBe("week");
        expect(settings.refreshTime).toBe("09:00");
        expect(settings.launchAtStartup).toBe(false);
    });

    it("keeps selected custom tags and drops empty or duplicate custom tags", () => {
        const settings = mergeSettings({
            selectedTags: ["OpenAI"],
            customTags: [" OpenAI ", "", "OpenAI", NEWS_TAGS[1]]
        });

        expect(settings.customTags).toEqual(["OpenAI"]);
        expect(settings.selectedTags).toEqual(["OpenAI"]);
    });

    it("keeps hidden built-in tags and rejects invalid hidden tags", () => {
        const settings = mergeSettings({
            hiddenBuiltInTags: [NEWS_TAGS[1], "OpenAI"] as any
        });

        expect(settings.hiddenBuiltInTags).toEqual([NEWS_TAGS[1]]);
    });

    it("keeps built-in named custom tags only when the built-in tag is hidden", () => {
        const visibleSettings = mergeSettings({
            customTags: [NEWS_TAGS[0]]
        });
        const hiddenSettings = mergeSettings({
            customTags: [NEWS_TAGS[0]],
            hiddenBuiltInTags: [NEWS_TAGS[0]]
        });

        expect(visibleSettings.customTags).toEqual([]);
        expect(hiddenSettings.customTags).toEqual([NEWS_TAGS[0]]);
    });

    it("keeps one or more custom source urls per tag", () => {
        const settings = mergeSettings({
            tagSources: {
                [NEWS_TAGS[0]]: [
                    " https://example.com/rss.xml ",
                    "",
                    "not-a-url",
                    "https://example.com/rss.xml",
                    "https://example.com/page"
                ]
            }
        });

        expect(settings.tagSources[NEWS_TAGS[0]]).toEqual([
            "https://example.com/rss.xml",
            "https://example.com/page"
        ]);
    });

    it("keeps saved tag order and appends missing visible tags", () => {
        const settings = mergeSettings({
            customTags: ["OpenAI"],
            tagOrder: [NEWS_TAGS[6], "unknown", NEWS_TAGS[1], NEWS_TAGS[6]]
        });

        expect(settings.tagOrder.slice(0, 3)).toEqual([
            NEWS_TAGS[6],
            NEWS_TAGS[1],
            NEWS_TAGS[0]
        ]);
        expect(settings.tagOrder).toContain("OpenAI");
        expect(settings.tagOrder).toHaveLength(NEWS_TAGS.length + 1);
    });

    it("rejects invalid saved time ranges", () => {
        const settings = mergeSettings({
            timeRange: "year" as any
        });

        expect(settings.timeRange).toBe(DEFAULT_SETTINGS.timeRange);
    });

    it("rejects invalid item counts and unknown tags", () => {
        const settings = mergeSettings({
            selectedTags: ["未知标签"] as any,
            itemCount: 0
        });

        expect(settings.selectedTags).toEqual(DEFAULT_SETTINGS.selectedTags);
        expect(settings.itemCount).toBe(10);

        settings.selectedTags.push("财经");

        expect(DEFAULT_SETTINGS.selectedTags).toEqual(["AI新闻", "github热点项目", "科技"]);
    });

    it("returns an isolated windowBounds copy for valid saved bounds", () => {
        const windowBounds = {
            x: 10,
            y: 20,
            width: 800,
            height: 600
        };

        const settings = mergeSettings({ windowBounds });

        expect(settings.windowBounds).toEqual(windowBounds);
        expect(settings.windowBounds).not.toBe(windowBounds);

        windowBounds.width = 1024;

        expect(settings.windowBounds).toEqual({
            x: 10,
            y: 20,
            width: 800,
            height: 600
        });
    });

    it("drops invalid saved windowBounds", () => {
        expect(
            mergeSettings({
                windowBounds: {
                    x: 0,
                    y: 0,
                    width: -1,
                    height: 600
                }
            }).windowBounds
        ).toBeUndefined();

        expect(
            mergeSettings({
                windowBounds: {
                    x: Infinity,
                    y: 0,
                    width: 800,
                    height: 600
                }
            }).windowBounds
        ).toBeUndefined();
    });
});
