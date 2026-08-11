import type { NewsTag } from "./types.js";
import { NEWS_TAGS } from "./types.js";

export function isBuiltInTag(tag: NewsTag): boolean {
    return NEWS_TAGS.includes(tag as (typeof NEWS_TAGS)[number]);
}

export function normalizeCustomTags(tags: unknown): NewsTag[] {
    if (!Array.isArray(tags)) {
        return [];
    }

    const normalizedTags: NewsTag[] = [];
    const seenTags = new Set<string>();

    for (const tag of tags) {
        if (typeof tag !== "string") {
            continue;
        }

        const normalizedTag = tag.trim();

        if (normalizedTag === "" || seenTags.has(normalizedTag)) {
            continue;
        }

        seenTags.add(normalizedTag);
        normalizedTags.push(normalizedTag);
    }

    return normalizedTags;
}

export function normalizeHiddenBuiltInTags(tags: unknown): NewsTag[] {
    if (!Array.isArray(tags)) {
        return [];
    }

    const hiddenTags: NewsTag[] = [];
    const seenTags = new Set<string>();

    for (const tag of tags) {
        if (typeof tag !== "string" || !isBuiltInTag(tag) || seenTags.has(tag)) {
            continue;
        }

        seenTags.add(tag);
        hiddenTags.push(tag);
    }

    return hiddenTags;
}

export function getVisibleTags(
    customTags: NewsTag[],
    hiddenBuiltInTags: NewsTag[] = []
): NewsTag[] {
    const hiddenTags = new Set(normalizeHiddenBuiltInTags(hiddenBuiltInTags));
    const builtInTags = NEWS_TAGS.filter((tag) => !hiddenTags.has(tag));
    const visibleBuiltInTags = new Set(builtInTags);
    const visibleCustomTags = normalizeCustomTags(customTags).filter((tag) => {
        return !visibleBuiltInTags.has(tag as (typeof NEWS_TAGS)[number]);
    });

    return [...builtInTags, ...visibleCustomTags];
}

/**
 * 根据用户点击的标签生成单选结果，始终只保留当前点击的标签。
 *
 * @param _currentTags 当前已选标签，保留参数用于表达调用场景。
 * @param clickedTag 用户本次点击的标签。
 * @returns 只包含本次点击标签的新标签数组。
 */
export function selectSingleTag(_currentTags: NewsTag[], clickedTag: NewsTag): NewsTag[] {
    return [clickedTag];
}
