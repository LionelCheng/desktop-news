import type { NewsItem, NewsTag, NewsTimeRange } from "./types.js";

const DAY_IN_MS = 24 * 60 * 60 * 1000;
const TIME_RANGE_DAYS: Record<NewsTimeRange, number> = {
    day: 1,
    week: 7,
    month: 30
};

export interface RawNewsItem {
    title: string;
    url: string;
    source: string;
    publishedAt: string;
    score?: number;
    summary?: string;
}

function getPublishedTime(item: NewsItem): number {
    return new Date(item.publishedAt).getTime();
}

/**
 * 将来源返回的新闻原始字段归一化为应用内部使用的新闻条目。
 *
 * @param raw 来源新闻数据。
 * @param tag 当前新闻所属标签。
 * @returns 归一化后的新闻条目。
 */
export function normalizeRawItem(raw: RawNewsItem, tag: NewsTag): NewsItem {
    const publishedDate = new Date(raw.publishedAt);
    const publishedAt = Number.isFinite(publishedDate.getTime())
        ? publishedDate.toISOString()
        : raw.publishedAt;
    const item: NewsItem = {
        id: raw.url,
        title: raw.title.trim(),
        url: raw.url,
        source: raw.source.trim(),
        tag,
        publishedAt
    };

    // summary 是可选字段，只在来源提供时保留并清理空白。
    if (raw.summary !== undefined) {
        item.summary = raw.summary.trim();
    }

    if (raw.score !== undefined && Number.isFinite(raw.score)) {
        item.score = raw.score;
    }

    return item;
}

/**
 * 过滤出发布时间在指定时间过去 24 小时内，且不晚于指定时间的新闻。
 *
 * @param items 待过滤的新闻列表。
 * @param now 用于判断时间窗口的当前时间。
 * @returns 最近 24 小时内的有效新闻。
 */
export function filterRecentItems(
    items: NewsItem[],
    now = new Date(),
    timeRange: NewsTimeRange = "day"
): NewsItem[] {
    const nowTime = now.getTime();
    const earliestTime = nowTime - TIME_RANGE_DAYS[timeRange] * DAY_IN_MS;

    return items.filter((item) => {
        const publishedTime = getPublishedTime(item);

        // 无效日期会得到 NaN，必须过滤掉，避免进入排序和展示链路。
        return (
            Number.isFinite(publishedTime) &&
            publishedTime >= earliestTime &&
            publishedTime <= nowTime
        );
    });
}

/**
 * 按发布时间倒序整理新闻，按 URL 去重，并限制最终返回数量。
 *
 * @param items 待整理的新闻列表。
 * @param count 最多返回的新闻数量。
 * @returns 去重、排序并裁剪后的新闻列表。
 */
export function limitItems(items: NewsItem[], count: number): NewsItem[] {
    if (count < 1) {
        return [];
    }

    const sortedItems = [...items].sort((first, second) => {
        const firstScore = first.score ?? Number.NEGATIVE_INFINITY;
        const secondScore = second.score ?? Number.NEGATIVE_INFINITY;

        if (firstScore !== secondScore) {
            return secondScore - firstScore;
        }

        return getPublishedTime(second) - getPublishedTime(first);
    });
    const uniqueItems: NewsItem[] = [];
    const seenUrls = new Set<string>();

    for (const item of sortedItems) {
        if (seenUrls.has(item.url)) {
            continue;
        }

        seenUrls.add(item.url);
        uniqueItems.push(item);
    }

    return uniqueItems.slice(0, count);
}
