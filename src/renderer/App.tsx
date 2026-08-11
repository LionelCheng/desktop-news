import { type DragEvent, type MouseEvent, useEffect, useMemo, useState } from "react";
import {
    NEWS_TAGS,
    NEWS_TIME_RANGES,
    NEWS_TIME_RANGE_LABELS,
    type AppSettings,
    type NewsItem,
    type NewsState,
    type NewsTag,
    type NewsTimeRange
} from "../shared/types.js";
import {
    getVisibleTags,
    isBuiltInTag,
    normalizeCustomTags,
    selectSingleTag
} from "../shared/tags.js";

const MIN_ITEM_COUNT = 1;
const MAX_ITEM_COUNT = 50;

interface TagMenuState {
    tag: NewsTag;
    x: number;
    y: number;
}

function clampItemCount(value: number): number {
    if (Number.isNaN(value)) {
        return MIN_ITEM_COUNT;
    }

    return Math.min(MAX_ITEM_COUNT, Math.max(MIN_ITEM_COUNT, Math.round(value)));
}

function formatDateTime(value?: string): string {
    if (value === undefined) {
        return "尚未更新";
    }

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) {
        return "时间未知";
    }

    return new Intl.DateTimeFormat("zh-CN", {
        month: "2-digit",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit"
    }).format(date);
}

function getErrorMessage(error: unknown): string {
    if (error instanceof Error && error.message.trim() !== "") {
        return error.message;
    }

    return "操作失败，请稍后重试";
}

function reorderTags(tags: NewsTag[], sourceTag: NewsTag, targetTag: NewsTag): NewsTag[] {
    const sourceIndex = tags.indexOf(sourceTag);
    const targetIndex = tags.indexOf(targetTag);

    if (sourceIndex < 0 || targetIndex < 0 || sourceIndex === targetIndex) {
        return tags;
    }

    const nextTags = [...tags];
    const [movedTag] = nextTags.splice(sourceIndex, 1);

    nextTags.splice(targetIndex, 0, movedTag);

    return nextTags;
}

/**
 * 渲染桌面新闻悬浮窗，并通过 preload 暴露的安全 API 同步数据。
 */
export default function App(): JSX.Element {
    const [settings, setSettings] = useState<AppSettings>();
    const [draftCount, setDraftCount] = useState("10");
    const [newsState, setNewsState] = useState<NewsState>({
        items: [],
        loading: true
    });
    const [panelOpen, setPanelOpen] = useState(false);
    const [uiError, setUiError] = useState<string>();
    const [saving, setSaving] = useState(false);
    const [customTagViewOpen, setCustomTagViewOpen] = useState(false);
    const [customTagInput, setCustomTagInput] = useState("");
    const [sourceInputs, setSourceInputs] = useState<string[]>([""]);
    const [editingTag, setEditingTag] = useState<NewsTag>();
    const [tagMenu, setTagMenu] = useState<TagMenuState>();
    const [draggingTag, setDraggingTag] = useState<NewsTag>();

    useEffect(() => {
        let active = true;

        const unsubscribe = window.desktopNews.onNewsState((state) => {
            setNewsState(state);
        });

        async function loadInitialData(): Promise<void> {
            try {
                const [nextSettings, nextState] = await Promise.all([
                    window.desktopNews.getSettings(),
                    window.desktopNews.getNewsState()
                ]);

                if (!active) {
                    return;
                }

                setSettings(nextSettings);
                setDraftCount(String(nextSettings.itemCount));
                setNewsState(nextState);
                setUiError(undefined);
            } catch (error) {
                if (active) {
                    setUiError(getErrorMessage(error));
                    setNewsState((current) => ({ ...current, loading: false }));
                }
            }
        }

        void loadInitialData();

        return () => {
            active = false;
            unsubscribe();
        };
    }, []);

    useEffect(() => {
        if (tagMenu === undefined) {
            return undefined;
        }

        function closeMenu(): void {
            setTagMenu(undefined);
        }

        function closeMenuWithEscape(event: KeyboardEvent): void {
            if (event.key === "Escape") {
                closeMenu();
            }
        }

        window.addEventListener("click", closeMenu);
        window.addEventListener("contextmenu", closeMenu);
        window.addEventListener("keydown", closeMenuWithEscape);

        return () => {
            window.removeEventListener("click", closeMenu);
            window.removeEventListener("contextmenu", closeMenu);
            window.removeEventListener("keydown", closeMenuWithEscape);
        };
    }, [tagMenu]);

    const selectedTags = settings?.selectedTags ?? [];
    const visibleTags = useMemo(() => {
        const tags = getVisibleTags(settings?.customTags ?? [], settings?.hiddenBuiltInTags ?? []);
        const orderedTags = settings?.tagOrder ?? [];
        const orderMap = new Map(orderedTags.map((tag, index) => [tag, index]));

        return [...tags].sort((firstTag, secondTag) => {
            const firstIndex = orderMap.get(firstTag) ?? Number.MAX_SAFE_INTEGER;
            const secondIndex = orderMap.get(secondTag) ?? Number.MAX_SAFE_INTEGER;

            return firstIndex - secondIndex;
        });
    }, [settings?.customTags, settings?.hiddenBuiltInTags, settings?.tagOrder]);
    const filteredItems = useMemo(() => {
        if (selectedTags.length === 0) {
            return newsState.items;
        }

        return newsState.items.filter((item) => selectedTags.includes(item.tag));
    }, [newsState.items, selectedTags]);

    function updateSettings(nextSettings: AppSettings): void {
        setSettings(nextSettings);
        setDraftCount(String(nextSettings.itemCount));
    }

    async function toggleTag(tag: NewsTag): Promise<void> {
        if (saving || settings === undefined) {
            return;
        }

        const nextTags = selectSingleTag(settings.selectedTags, tag);

        if (nextTags.length === 0) {
            return;
        }

        const nextSettings = { ...settings, selectedTags: nextTags };
        updateSettings(nextSettings);
        setSaving(true);
        setUiError(undefined);
        setTagMenu(undefined);

        try {
            const savedSettings = await window.desktopNews.saveSettings(nextSettings);
            updateSettings(savedSettings);
            setNewsState(await window.desktopNews.refreshNews());
        } catch (error) {
            setUiError(getErrorMessage(error));
        } finally {
            setSaving(false);
        }
    }

    async function refreshNews(): Promise<void> {
        setUiError(undefined);

        try {
            const nextState = await window.desktopNews.refreshNews();
            setNewsState(nextState);
        } catch (error) {
            setUiError(getErrorMessage(error));
        }
    }

    async function saveSettings(): Promise<void> {
        if (saving || settings === undefined) {
            return;
        }

        setSaving(true);
        setUiError(undefined);

        try {
            const nextSettings = await window.desktopNews.saveSettings({
                ...settings,
                itemCount: clampItemCount(Number(draftCount))
            });

            updateSettings(nextSettings);
            setNewsState(await window.desktopNews.refreshNews());
        } catch (error) {
            setUiError(getErrorMessage(error));
        } finally {
            setSaving(false);
        }
    }

    function updateLaunchAtStartup(checked: boolean): void {
        if (saving || settings === undefined) {
            return;
        }

        updateSettings({ ...settings, launchAtStartup: checked });
    }

    function updateTimeRange(timeRange: NewsTimeRange): void {
        if (saving || settings === undefined) {
            return;
        }

        updateSettings({ ...settings, timeRange });
    }

    function updateDraftCount(value: string): void {
        if (saving) {
            return;
        }

        setDraftCount(value);
    }

    function saveDraftCount(): void {
        if (saving) {
            return;
        }

        setDraftCount(String(clampItemCount(Number(draftCount))));
    }

    function openCustomTagView(): void {
        setPanelOpen(false);
        setCustomTagViewOpen(true);
        setCustomTagInput("");
        setSourceInputs([""]);
        setEditingTag(undefined);
        setTagMenu(undefined);
    }

    function closeCustomTagView(): void {
        setCustomTagViewOpen(false);
        setCustomTagInput("");
        setSourceInputs([""]);
        setEditingTag(undefined);
        setTagMenu(undefined);
    }

    function updateSourceInput(index: number, value: string): void {
        setSourceInputs((currentInputs) => {
            return currentInputs.map((item, itemIndex) => {
                return itemIndex === index ? value : item;
            });
        });
    }

    function addSourceInput(): void {
        setSourceInputs((currentInputs) => [...currentInputs, ""]);
    }

    function removeSourceInput(index: number): void {
        setSourceInputs((currentInputs) => {
            const nextInputs = currentInputs.filter((_, itemIndex) => itemIndex !== index);

            return nextInputs.length > 0 ? nextInputs : [""];
        });
    }

    function getSourceInputValues(): string[] {
        return sourceInputs.map((sourceInput) => sourceInput.trim()).filter(Boolean);
    }

    function createTagOrder(
        tags: NewsTag[],
        preferredOrder: NewsTag[] = settings?.tagOrder ?? []
    ): NewsTag[] {
        const visibleTagSet = new Set(tags);
        const orderedTags = preferredOrder.filter((tag) => visibleTagSet.has(tag));
        const orderedTagSet = new Set(orderedTags);

        return [...orderedTags, ...tags.filter((tag) => !orderedTagSet.has(tag))];
    }

    async function saveTagOrder(nextTagOrder: NewsTag[]): Promise<void> {
        if (saving || settings === undefined) {
            return;
        }

        const nextSettings = {
            ...settings,
            tagOrder: nextTagOrder
        };

        updateSettings(nextSettings);
        setSaving(true);
        setUiError(undefined);

        try {
            updateSettings(await window.desktopNews.saveSettings(nextSettings));
        } catch (error) {
            setUiError(getErrorMessage(error));
        } finally {
            setSaving(false);
            setDraggingTag(undefined);
        }
    }

    function beginDragTag(tag: NewsTag): void {
        if (saving) {
            return;
        }

        setDraggingTag(tag);
        setTagMenu(undefined);
    }

    function allowTagDrop(event: DragEvent<HTMLButtonElement>): void {
        event.preventDefault();
    }

    function dropTag(targetTag: NewsTag): void {
        if (draggingTag === undefined || settings === undefined) {
            return;
        }

        const nextOrder = reorderTags(createTagOrder(visibleTags), draggingTag, targetTag);

        void saveTagOrder(nextOrder);
    }

    async function saveCustomTag(): Promise<void> {
        if (saving || settings === undefined) {
            return;
        }

        const nextTag = customTagInput.trim();

        if (nextTag === "") {
            setUiError("请输入标签名称");
            return;
        }

        const customTagsWithoutEditing = settings.customTags.filter((tag) => tag !== editingTag);
        const visibleTagsWithoutEditing = visibleTags.filter((tag) => tag !== editingTag);

        if (visibleTagsWithoutEditing.includes(nextTag)) {
            setUiError("标签已存在");
            return;
        }

        const nextCustomTags = normalizeCustomTags([...customTagsWithoutEditing, nextTag]);
        const nextHiddenBuiltInTags = editingTag !== undefined && isBuiltInTag(editingTag)
            ? Array.from(new Set([...settings.hiddenBuiltInTags, editingTag]))
            : settings.hiddenBuiltInTags;
        const nextSelectedTags = settings.selectedTags.map((tag) => {
            return tag === editingTag ? nextTag : tag;
        });
        const nextVisibleTags = getVisibleTags(nextCustomTags, nextHiddenBuiltInTags);
        const preferredOrder = settings.tagOrder.map((tag) => {
            return tag === editingTag ? nextTag : tag;
        });
        const nextTagOrder = createTagOrder(nextVisibleTags, preferredOrder);
        const nextTagSources = { ...settings.tagSources };
        const nextSourceUrls = getSourceInputValues();

        if (editingTag !== undefined && editingTag !== nextTag) {
            delete nextTagSources[editingTag];
        }

        if (nextSourceUrls.length > 0) {
            nextTagSources[nextTag] = nextSourceUrls;
        } else {
            delete nextTagSources[nextTag];
        }

        const nextSettings = {
            ...settings,
            customTags: nextCustomTags,
            hiddenBuiltInTags: nextHiddenBuiltInTags,
            tagOrder: nextTagOrder,
            tagSources: nextTagSources,
            selectedTags: nextSelectedTags
        };

        setSaving(true);
        setUiError(undefined);

        try {
            const savedSettings = await window.desktopNews.saveSettings(nextSettings);
            updateSettings(savedSettings);
            setCustomTagInput("");
            setSourceInputs([""]);
            setEditingTag(undefined);

            if (editingTag !== undefined && settings.selectedTags.includes(editingTag)) {
                setNewsState(await window.desktopNews.refreshNews());
            }
        } catch (error) {
            setUiError(getErrorMessage(error));
        } finally {
            setSaving(false);
        }
    }

    async function selectManagedTag(tag: NewsTag): Promise<void> {
        await toggleTag(tag);
        setCustomTagViewOpen(false);
    }

    function openTagMenu(event: MouseEvent<HTMLButtonElement>, tag: NewsTag): void {
        event.preventDefault();
        event.stopPropagation();
        setTagMenu({
            tag,
            x: event.clientX,
            y: event.clientY
        });
    }

    function beginEditTag(tag: NewsTag): void {
        setCustomTagViewOpen(true);
        setPanelOpen(false);
        setCustomTagInput(tag);
        setSourceInputs(settings?.tagSources[tag]?.length ? settings.tagSources[tag] : [""]);
        setEditingTag(tag);
        setTagMenu(undefined);
    }

    async function deleteTag(tag: NewsTag): Promise<void> {
        if (saving || settings === undefined) {
            return;
        }

        const nextCustomTags = isBuiltInTag(tag)
            ? settings.customTags
            : settings.customTags.filter((item) => item !== tag);
        const nextHiddenBuiltInTags = isBuiltInTag(tag)
            ? Array.from(new Set([...settings.hiddenBuiltInTags, tag]))
            : settings.hiddenBuiltInTags;
        const nextVisibleTags = getVisibleTags(nextCustomTags, nextHiddenBuiltInTags);

        if (nextVisibleTags.length === 0) {
            setUiError("至少保留一个标签");
            setTagMenu(undefined);
            return;
        }

        const selectedDeletedTag = settings.selectedTags.includes(tag);
        const nextTagSources = { ...settings.tagSources };
        delete nextTagSources[tag];
        const nextTagOrder = createTagOrder(nextVisibleTags).filter((item) => item !== tag);
        const nextSettings = {
            ...settings,
            customTags: nextCustomTags,
            hiddenBuiltInTags: nextHiddenBuiltInTags,
            tagOrder: nextTagOrder,
            tagSources: nextTagSources,
            selectedTags: selectedDeletedTag ? [nextVisibleTags[0]] : settings.selectedTags
        };

        setSaving(true);
        setUiError(undefined);
        setTagMenu(undefined);

        try {
            const savedSettings = await window.desktopNews.saveSettings(nextSettings);
            updateSettings(savedSettings);

            if (selectedDeletedTag) {
                setNewsState(await window.desktopNews.refreshNews());
            }
        } catch (error) {
            setUiError(getErrorMessage(error));
        } finally {
            setSaving(false);
        }
    }

    function openItem(item: NewsItem): void {
        void window.desktopNews.openExternal(item.url).catch((error) => {
            setUiError(getErrorMessage(error));
        });
    }

    function minimizeWindow(): void {
        void window.desktopNews.minimizeWindow().catch((error) => {
            setUiError(getErrorMessage(error));
        });
    }

    function closeWindow(): void {
        void window.desktopNews.closeWindow().catch((error) => {
            setUiError(getErrorMessage(error));
        });
    }

    return (
        <div className="app-shell">
            <header className="top-bar">
                <div className="brand-block">
                    <strong>Daily Pulse</strong>
                    <span>更新：{formatDateTime(newsState.lastUpdatedAt)}</span>
                </div>
                <div className="window-actions">
                    <button type="button" onClick={refreshNews} disabled={newsState.loading}>
                        {newsState.loading ? "刷新中" : "刷新"}
                    </button>
                    <button type="button" onClick={() => setPanelOpen((open) => !open)}>
                        设置
                    </button>
                    <button
                        className="window-control"
                        type="button"
                        title="Minimize"
                        onClick={minimizeWindow}
                    >
                        -
                    </button>
                    <button
                        className="window-control close"
                        type="button"
                        title="Close"
                        onClick={closeWindow}
                    >
                        x
                    </button>
                </div>
            </header>

            <section className="tag-strip" aria-label="新闻标签">
                {visibleTags.map((tag) => (
                    <button
                        className={[
                            "tag",
                            selectedTags.includes(tag) ? "active" : "",
                            draggingTag === tag ? "dragging" : ""
                        ].filter(Boolean).join(" ")}
                        key={tag}
                        type="button"
                        draggable={!saving}
                        disabled={saving}
                        onDragStart={() => beginDragTag(tag)}
                        onDragOver={allowTagDrop}
                        onDrop={() => dropTag(tag)}
                        onDragEnd={() => setDraggingTag(undefined)}
                        onContextMenu={(event) => openTagMenu(event, tag)}
                        onClick={() => void toggleTag(tag)}
                    >
                        {tag}
                    </button>
                ))}
                <button
                    className="tag add-tag"
                    type="button"
                    disabled={saving}
                    onClick={openCustomTagView}
                    title="添加标签"
                >
                    +
                </button>
            </section>

            {tagMenu !== undefined ? (
                <div
                    className="tag-context-menu"
                    role="menu"
                    style={{ left: tagMenu.x, top: tagMenu.y }}
                >
                    <button type="button" onClick={() => beginEditTag(tagMenu.tag)}>
                        重新编辑
                    </button>
                    <button type="button" onClick={() => void deleteTag(tagMenu.tag)}>
                        删除
                    </button>
                </div>
            ) : null}

            {panelOpen && settings !== undefined ? (
                <section className="settings-panel" aria-label="设置面板">
                    <label>
                        <span>显示数量</span>
                        <input
                            min={MIN_ITEM_COUNT}
                            max={MAX_ITEM_COUNT}
                            type="number"
                            disabled={saving}
                            value={draftCount}
                            onBlur={saveDraftCount}
                            onChange={(event) => updateDraftCount(event.currentTarget.value)}
                        />
                    </label>
                    <fieldset className="range-field">
                        <legend>时间范围</legend>
                        <div className="range-options">
                            {NEWS_TIME_RANGES.map((timeRange) => (
                                <button
                                    className={
                                        settings.timeRange === timeRange
                                            ? "range-option active"
                                            : "range-option"
                                    }
                                    key={timeRange}
                                    type="button"
                                    disabled={saving}
                                    onClick={() => updateTimeRange(timeRange)}
                                >
                                    {NEWS_TIME_RANGE_LABELS[timeRange]}
                                </button>
                            ))}
                        </div>
                    </fieldset>
                    <label className="checkbox-row">
                        <input
                            type="checkbox"
                            checked={settings.launchAtStartup}
                            disabled={saving}
                            onChange={(event) => updateLaunchAtStartup(event.currentTarget.checked)}
                        />
                        <span>开机自启动</span>
                    </label>
                    <button type="button" onClick={saveSettings} disabled={saving}>
                        {saving ? "保存中" : "保存设置"}
                    </button>
                </section>
            ) : null}

            {(uiError ?? newsState.error) !== undefined ? (
                <div className="status error" role="alert">
                    {uiError ?? newsState.error}
                </div>
            ) : null}

            {customTagViewOpen && settings !== undefined ? (
                <main className="custom-tag-page">
                    <div className="custom-tag-header">
                        <strong>标签管理</strong>
                        <button type="button" onClick={closeCustomTagView}>
                            返回
                        </button>
                    </div>
                    <label className="custom-tag-editor">
                        <span>{editingTag === undefined ? "新增标签" : "重新编辑标签"}</span>
                        <div className="custom-tag-name-row">
                            <input
                                type="text"
                                value={customTagInput}
                                disabled={saving}
                                maxLength={30}
                                placeholder="输入关键词，如 OpenAI"
                                onChange={(event) => setCustomTagInput(event.currentTarget.value)}
                                onKeyDown={(event) => {
                                    if (event.key === "Enter") {
                                        void saveCustomTag();
                                    }
                                }}
                            />
                            <button type="button" disabled={saving} onClick={() => void saveCustomTag()}>
                                {editingTag === undefined ? "添加" : "保存"}
                            </button>
                        </div>
                    </label>
                    <fieldset className="source-editor">
                        <legend>数据来源</legend>
                        <div className="source-list">
                            {sourceInputs.map((sourceInput, index) => (
                                <div className="source-row" key={index}>
                                    <input
                                        type="url"
                                        value={sourceInput}
                                        disabled={saving}
                                        placeholder="https://sports.sina.com.cn/"
                                        onChange={(event) => {
                                            updateSourceInput(index, event.currentTarget.value);
                                        }}
                                    />
                                    <button
                                        type="button"
                                        disabled={saving || sourceInputs.length === 1}
                                        onClick={() => removeSourceInput(index)}
                                    >
                                        删除
                                    </button>
                                </div>
                            ))}
                        </div>
                        <button type="button" disabled={saving} onClick={addSourceInput}>
                            +
                        </button>
                    </fieldset>
                    <div className="custom-tag-list">
                        {visibleTags.map((tag) => (
                            <button
                                className={
                                    draggingTag === tag
                                        ? "custom-tag-row dragging"
                                        : "custom-tag-row"
                                }
                                key={tag}
                                type="button"
                                draggable={!saving}
                                disabled={saving}
                                onDragStart={() => beginDragTag(tag)}
                                onDragOver={allowTagDrop}
                                onDrop={() => dropTag(tag)}
                                onDragEnd={() => setDraggingTag(undefined)}
                                onClick={() => void selectManagedTag(tag)}
                                onContextMenu={(event) => openTagMenu(event, tag)}
                            >
                                <span>{tag}</span>
                                <small>点击选择，右键编辑或删除</small>
                            </button>
                        ))}
                    </div>
                </main>
            ) : (
                <main className="news-list">
                    {newsState.loading && filteredItems.length === 0 ? (
                        <div className="status">正在加载新闻...</div>
                    ) : null}

                    {!newsState.loading && filteredItems.length === 0 ? (
                        <div className="status">当前标签暂无新闻</div>
                    ) : null}

                    {filteredItems.map((item) => (
                        <button
                            className="news-card"
                            key={item.id}
                            type="button"
                            onClick={() => openItem(item)}
                        >
                            <span className="meta-line">
                                <span>{item.tag}</span>
                                <span>{item.source}</span>
                            </span>
                            <strong>{item.title}</strong>
                            {item.summary !== undefined && item.summary.trim() !== "" ? (
                                <span className="summary">{item.summary}</span>
                            ) : null}
                        </button>
                    ))}
                </main>
            )}
        </div>
    );
}
