import { contextBridge, ipcRenderer } from "electron";
import type { AppSettings, NewsState } from "../shared/types.js";

/**
 * 渲染进程可访问的桌面新闻安全 API。
 */
export interface DesktopNewsApi {
    /**
     * 获取当前应用设置。
     */
    getSettings(): Promise<AppSettings>;

    /**
     * 保存应用设置并返回规范化后的设置。
     */
    saveSettings(settings: AppSettings): Promise<AppSettings>;

    /**
     * 获取当前新闻状态。
     */
    getNewsState(): Promise<NewsState>;

    /**
     * 立即刷新新闻并返回最新状态。
     */
    refreshNews(): Promise<NewsState>;

    /**
     * 使用系统默认浏览器打开外部链接。
     */
    openExternal(url: string): Promise<void>;

    /**
     * 最小化当前悬浮窗。
     */
    minimizeWindow(): Promise<void>;

    /**
     * 关闭当前悬浮窗；主进程会按托盘常驻规则隐藏窗口。
     */
    closeWindow(): Promise<void>;

    /**
     * 订阅主进程广播的新闻状态变更。
     */
    onNewsState(callback: (state: NewsState) => void): () => void;
}

const api: DesktopNewsApi = {
    getSettings: () => ipcRenderer.invoke("settings:get") as Promise<AppSettings>,
    saveSettings: (settings) => {
        return ipcRenderer.invoke("settings:save", settings) as Promise<AppSettings>;
    },
    getNewsState: () => ipcRenderer.invoke("news:get-state") as Promise<NewsState>,
    refreshNews: () => ipcRenderer.invoke("news:refresh") as Promise<NewsState>,
    openExternal: (url) => ipcRenderer.invoke("link:open", url) as Promise<void>,
    minimizeWindow: () => ipcRenderer.invoke("window:minimize") as Promise<void>,
    closeWindow: () => ipcRenderer.invoke("window:close") as Promise<void>,
    onNewsState: (callback) => {
        const listener = (_event: Electron.IpcRendererEvent, state: NewsState) => {
            callback(state);
        };

        ipcRenderer.on("news:state", listener);

        return () => {
            ipcRenderer.off("news:state", listener);
        };
    }
};

contextBridge.exposeInMainWorld("desktopNews", api);
