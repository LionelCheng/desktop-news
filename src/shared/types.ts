export const NEWS_TAGS = [
    "github热点项目",
    "AI新闻",
    "足球",
    "篮球",
    "羽毛球",
    "财经",
    "科技"
] as const;

export type BuiltInNewsTag = (typeof NEWS_TAGS)[number];
export type NewsTag = string;

export const NEWS_TIME_RANGES = ["day", "week", "month"] as const;

export type NewsTimeRange = (typeof NEWS_TIME_RANGES)[number];

export const NEWS_TIME_RANGE_LABELS: Record<NewsTimeRange, string> = {
    day: "过去一天",
    week: "过去一周",
    month: "过去一个月"
};

export interface WindowBounds {
    x: number;
    y: number;
    width: number;
    height: number;
}

export interface AppSettings {
    selectedTags: NewsTag[];
    customTags: NewsTag[];
    hiddenBuiltInTags: NewsTag[];
    tagOrder: NewsTag[];
    tagSources: Record<NewsTag, string[]>;
    itemCount: number;
    timeRange: NewsTimeRange;
    refreshTime: string;
    launchAtStartup: boolean;
    windowBounds?: WindowBounds;
}

export interface NewsItem {
    id: string;
    title: string;
    url: string;
    source: string;
    tag: NewsTag;
    publishedAt: string;
    score?: number;
    summary?: string;
}

export interface NewsState {
    items: NewsItem[];
    lastUpdatedAt?: string;
    error?: string;
    loading: boolean;
}
