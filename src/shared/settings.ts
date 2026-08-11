import {
    NEWS_TAGS,
    NEWS_TIME_RANGES,
    type AppSettings,
    type NewsTimeRange,
    type NewsTag,
    type WindowBounds
} from "./types.js";
import { getVisibleTags, normalizeCustomTags, normalizeHiddenBuiltInTags } from "./tags.js";

const DEFAULT_SELECTED_TAGS: NewsTag[] = [NEWS_TAGS[1], NEWS_TAGS[0], NEWS_TAGS[6]];

export const DEFAULT_SETTINGS: AppSettings = {
    selectedTags: DEFAULT_SELECTED_TAGS,
    customTags: [],
    hiddenBuiltInTags: [],
    tagOrder: [...NEWS_TAGS],
    tagSources: {},
    itemCount: 10,
    timeRange: "day",
    refreshTime: "09:00",
    launchAtStartup: false
};

function cloneDefaultSettings(): AppSettings {
    return {
        ...DEFAULT_SETTINGS,
        selectedTags: [...DEFAULT_SETTINGS.selectedTags],
        customTags: [...DEFAULT_SETTINGS.customTags],
        hiddenBuiltInTags: [...DEFAULT_SETTINGS.hiddenBuiltInTags],
        tagOrder: [...DEFAULT_SETTINGS.tagOrder],
        tagSources: { ...DEFAULT_SETTINGS.tagSources }
    };
}

function isAllowedNewsTag(value: unknown, visibleTags: NewsTag[]): value is NewsTag {
    return typeof value === "string" && visibleTags.includes(value);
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

    return /^([01]\d|2[0-3]):[0-5]\d$/.test(value)
        ? value
        : DEFAULT_SETTINGS.refreshTime;
}

function normalizeTimeRange(value: unknown): NewsTimeRange {
    return typeof value === "string" && NEWS_TIME_RANGES.includes(value as NewsTimeRange)
        ? value as NewsTimeRange
        : DEFAULT_SETTINGS.timeRange;
}

function isFiniteNumber(value: unknown): value is number {
    return typeof value === "number" && Number.isFinite(value);
}

function normalizeWindowBounds(value: unknown): WindowBounds | undefined {
    if (!value || typeof value !== "object") {
        return undefined;
    }

    const bounds = value as Partial<WindowBounds>;

    if (
        !isFiniteNumber(bounds.x) ||
        !isFiniteNumber(bounds.y) ||
        !isFiniteNumber(bounds.width) ||
        !isFiniteNumber(bounds.height)
    ) {
        return undefined;
    }

    if (bounds.width <= 0 || bounds.height <= 0) {
        return undefined;
    }

    return {
        x: bounds.x,
        y: bounds.y,
        width: bounds.width,
        height: bounds.height
    };
}

function normalizeSourceUrls(value: unknown): string[] {
    if (!Array.isArray(value)) {
        return [];
    }

    const sourceUrls: string[] = [];
    const seenUrls = new Set<string>();

    for (const item of value) {
        if (typeof item !== "string") {
            continue;
        }

        try {
            const url = new URL(item.trim());

            if (!["http:", "https:"].includes(url.protocol) || seenUrls.has(url.href)) {
                continue;
            }

            seenUrls.add(url.href);
            sourceUrls.push(url.href);
        } catch {
            // 用户输入的数据源可能是草稿，保存时仅保留可访问协议的 URL。
        }
    }

    return sourceUrls;
}

function normalizeTagSources(value: unknown, visibleTags: NewsTag[]): Record<NewsTag, string[]> {
    if (!value || typeof value !== "object") {
        return {};
    }

    const tagSources: Record<NewsTag, string[]> = {};
    const sourceRecord = value as Record<string, unknown>;

    for (const [tag, urls] of Object.entries(sourceRecord)) {
        if (!visibleTags.includes(tag)) {
            continue;
        }

        const normalizedUrls = normalizeSourceUrls(urls);

        if (normalizedUrls.length > 0) {
            tagSources[tag] = normalizedUrls;
        }
    }

    return tagSources;
}

function normalizeTagOrder(value: unknown, visibleTags: NewsTag[]): NewsTag[] {
    const orderedTags: NewsTag[] = [];
    const seenTags = new Set<NewsTag>();

    if (Array.isArray(value)) {
        for (const tag of value) {
            if (!isAllowedNewsTag(tag, visibleTags) || seenTags.has(tag)) {
                continue;
            }

            seenTags.add(tag);
            orderedTags.push(tag);
        }
    }

    for (const tag of visibleTags) {
        if (seenTags.has(tag)) {
            continue;
        }

        seenTags.add(tag);
        orderedTags.push(tag);
    }

    return orderedTags;
}

/**
 * 合并用户配置和默认配置，并过滤无效值。
 */
export function mergeSettings(saved: Partial<AppSettings> | undefined): AppSettings {
    if (!saved) {
        return cloneDefaultSettings();
    }

    const hiddenBuiltInTags = normalizeHiddenBuiltInTags(saved.hiddenBuiltInTags);
    const customTags = normalizeCustomTags(saved.customTags).filter((tag) => {
        return !NEWS_TAGS.includes(tag as (typeof NEWS_TAGS)[number]) || hiddenBuiltInTags.includes(tag);
    });
    const visibleTags = getVisibleTags(customTags, hiddenBuiltInTags);
    const savedTags = Array.isArray(saved.selectedTags)
        ? saved.selectedTags.filter((tag) => isAllowedNewsTag(tag, visibleTags))
        : [];
    const selectedTags = savedTags.length > 0
        ? savedTags
        : [...DEFAULT_SETTINGS.selectedTags];
    const tagOrder = normalizeTagOrder(saved.tagOrder, visibleTags);
    const tagSources = normalizeTagSources(saved.tagSources, visibleTags);

    const settings: AppSettings = {
        selectedTags: [...selectedTags],
        customTags: [...customTags],
        hiddenBuiltInTags: [...hiddenBuiltInTags],
        tagOrder,
        tagSources,
        itemCount: normalizeItemCount(saved.itemCount),
        timeRange: normalizeTimeRange(saved.timeRange),
        refreshTime: normalizeRefreshTime(saved.refreshTime),
        launchAtStartup:
            typeof saved.launchAtStartup === "boolean"
                ? saved.launchAtStartup
                : DEFAULT_SETTINGS.launchAtStartup
    };
    const windowBounds = normalizeWindowBounds(saved.windowBounds);

    if (windowBounds) {
        settings.windowBounds = windowBounds;
    }

    return settings;
}
