import { describe, expect, it } from "vitest";
import {
    getVisibleTags,
    isBuiltInTag,
    normalizeCustomTags,
    selectSingleTag
} from "./tags.js";
import { NEWS_TAGS } from "./types.js";

describe("selectSingleTag", () => {
    it("keeps only the clicked tag selected", () => {
        expect(selectSingleTag([NEWS_TAGS[0], NEWS_TAGS[1]], NEWS_TAGS[2])).toEqual([
            NEWS_TAGS[2]
        ]);
    });

    it("keeps the clicked tag selected when it was already active", () => {
        expect(selectSingleTag([NEWS_TAGS[2]], NEWS_TAGS[2])).toEqual([NEWS_TAGS[2]]);
    });

    it("normalizes custom tags for display and storage", () => {
        expect(normalizeCustomTags([" OpenAI ", "", "OpenAI", NEWS_TAGS[0]])).toEqual([
            "OpenAI",
            NEWS_TAGS[0]
        ]);
    });

    it("combines built-in tags, custom tags, and detects built-in tags", () => {
        expect(getVisibleTags(["OpenAI"]).slice(-1)).toEqual(["OpenAI"]);
        expect(isBuiltInTag(NEWS_TAGS[0])).toBe(true);
        expect(isBuiltInTag("OpenAI")).toBe(false);
    });

    it("hides deleted built-in tags while keeping edited labels visible", () => {
        expect(getVisibleTags(["OpenAI"], [NEWS_TAGS[1]])).not.toContain(NEWS_TAGS[1]);
        expect(getVisibleTags(["OpenAI"], [NEWS_TAGS[1]])).toContain("OpenAI");
    });

    it("allows a hidden built-in tag to be added back as a custom label", () => {
        expect(getVisibleTags([NEWS_TAGS[0]], [NEWS_TAGS[0]])).toContain(NEWS_TAGS[0]);
        expect(getVisibleTags([NEWS_TAGS[0]])).toEqual(NEWS_TAGS);
    });
});
