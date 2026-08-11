import {
    filterRecentItems,
    limitItems,
    normalizeRawItem,
    type RawNewsItem
} from "../shared/news.js";
import type { AppSettings, NewsItem, NewsTag } from "../shared/types.js";
import { fetchTagItems } from "./newsSources.js";
import { translateTextToChinese } from "./translator.js";

export interface RefreshResult {
    items: NewsItem[];
    error?: string;
}

export type TagFetcher = (tag: NewsTag, sourceUrls?: string[]) => Promise<RawNewsItem[]>;
export type TextTranslator = (text: string) => Promise<string>;

/**
 * 按用户配置刷新多个标签的数据源，并返回最近 24 小时内的聚合新闻。
 *
 * 单个标签刷新失败不会阻断其他标签；失败数量会通过 error 字段反馈给调用方。
 *
 * @param settings 用户新闻刷新配置。
 * @param fetcher 可注入的数据源拉取函数，默认使用公开数据源。
 * @param now 当前时间，便于测试 24 小时过滤窗口。
 * @returns 聚合、标准化、过滤并限量后的新闻刷新结果。
 */
export async function refreshNews(
    settings: AppSettings,
    fetcher: TagFetcher = fetchTagItems,
    now = new Date(),
    translator: TextTranslator = translateTextToChinese
): Promise<RefreshResult> {
    const settled = await Promise.allSettled(
        settings.selectedTags.map(async (tag) => {
            const rawItems = await fetcher(tag, settings.tagSources[tag]);

            return rawItems.map((item) => normalizeRawItem(item, tag));
        })
    );
    const items = settled.flatMap((result) => {
        return result.status === "fulfilled" ? result.value : [];
    });
    const failures = settled.filter((result) => result.status === "rejected").length;
    const recentItems = filterRecentItems(items, now, settings.timeRange);
    const limitedItems = limitItems(recentItems, settings.itemCount);
    const translatedItems = await Promise.all(
        limitedItems.map((item) => translateItem(item, translator))
    );

    return {
        items: translatedItems,
        error: failures > 0 ? `${failures} 个标签数据源刷新失败` : undefined
    };
}

async function translateItem(item: NewsItem, translator: TextTranslator): Promise<NewsItem> {
    const [title, summary] = await Promise.all([
        translateWithFallback(item.title, translator),
        item.summary === undefined
            ? Promise.resolve(undefined)
            : translateWithFallback(item.summary, translator)
    ]);

    return {
        ...item,
        title,
        summary
    };
}

async function translateWithFallback(text: string, translator: TextTranslator): Promise<string> {
    try {
        const translatedText = await translator(text);

        return translatedText.trim() || text;
    } catch {
        return text;
    }
}
