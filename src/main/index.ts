import { fileURLToPath } from "node:url";
import path from "node:path";
import {
    app,
    BrowserWindow,
    ipcMain,
    Menu,
    shell,
    Tray
} from "electron";
import type { AppSettings, NewsState, WindowBounds } from "../shared/types.js";
import { mergeSettings } from "../shared/settings.js";
import { refreshNews as refreshNewsService } from "./newsService.js";
import { readSettings, writeSettings } from "./settingsStore.js";
import { scheduleDailyRefresh } from "./scheduler.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DEFAULT_WINDOW_BOUNDS: WindowBounds = {
    x: 0,
    y: 0,
    width: 420,
    height: 640
};
const MIN_WINDOW_WIDTH = 340;
const MIN_WINDOW_HEIGHT = 460;
const APP_ICON_PATH = path.join(__dirname, "../../assets/app-icon.png");

let mainWindow: BrowserWindow | undefined;
let tray: Tray | undefined;
let settings: AppSettings | undefined;
let cancelDailyRefresh: (() => void) | undefined;
let isQuitting = false;
let newsState: NewsState = {
    items: [],
    loading: false
};

function getPreloadPath(): string {
    return path.join(__dirname, "../preload/index.cjs");
}

function getRendererHtmlPath(): string {
    return path.join(__dirname, "../../dist-renderer/index.html");
}

function getWindowOptions(appSettings: AppSettings): Electron.BrowserWindowConstructorOptions {
    const savedBounds = appSettings.windowBounds;
    const bounds = savedBounds ?? DEFAULT_WINDOW_BOUNDS;

    return {
        x: savedBounds?.x,
        y: savedBounds?.y,
        width: bounds.width,
        height: bounds.height,
        minWidth: MIN_WINDOW_WIDTH,
        minHeight: MIN_WINDOW_HEIGHT,
        frame: false,
        transparent: true,
        show: false,
        alwaysOnTop: true,
        resizable: true,
        icon: APP_ICON_PATH,
        webPreferences: {
            contextIsolation: true,
            nodeIntegration: false,
            preload: getPreloadPath()
        }
    };
}

function broadcastNewsState(): void {
    mainWindow?.webContents.send("news:state", newsState);
}

function setNewsState(nextState: NewsState): NewsState {
    newsState = nextState;
    broadcastNewsState();

    return newsState;
}

async function persistWindowBounds(bounds: WindowBounds): Promise<void> {
    if (!settings) {
        return;
    }

    settings = {
        ...settings,
        windowBounds: bounds
    };
    await writeSettings(settings);
}

function rememberWindowBounds(window: BrowserWindow): void {
    const bounds = window.getBounds();

    void persistWindowBounds({
        x: bounds.x,
        y: bounds.y,
        width: bounds.width,
        height: bounds.height
    });
}

async function loadRenderer(window: BrowserWindow): Promise<void> {
    const devServerUrl = process.env.VITE_DEV_SERVER_URL;

    if (devServerUrl) {
        await window.loadURL(devServerUrl);
        return;
    }

    await window.loadFile(getRendererHtmlPath());
}

async function createMainWindow(appSettings: AppSettings): Promise<BrowserWindow> {
    const window = new BrowserWindow(getWindowOptions(appSettings));

    window.once("ready-to-show", () => {
        window.show();
        window.focus();
    });
    window.webContents.once("did-finish-load", () => {
        if (!window.isVisible()) {
            window.show();
            window.focus();
        }
    });
    window.on("close", (event) => {
        if (isQuitting) {
            return;
        }

        event.preventDefault();
        window.hide();
    });
    window.on("resize", () => rememberWindowBounds(window));
    window.on("move", () => rememberWindowBounds(window));

    await loadRenderer(window);

    return window;
}

function showMainWindow(): void {
    if (!mainWindow) {
        return;
    }

    if (mainWindow.isMinimized()) {
        mainWindow.restore();
    }

    mainWindow.show();
    mainWindow.focus();
}

function createTray(): Tray {
    const appTray = new Tray(APP_ICON_PATH);

    appTray.setToolTip("Desktop News");
    appTray.setContextMenu(Menu.buildFromTemplate([
        {
            label: "显示窗口",
            click: showMainWindow
        },
        {
            label: "立即刷新",
            click: () => {
                void refreshNews();
            }
        },
        {
            type: "separator"
        },
        {
            label: "退出",
            click: () => {
                isQuitting = true;
                app.quit();
            }
        }
    ]));
    appTray.on("click", showMainWindow);

    return appTray;
}

function updateStartupSetting(enabled: boolean): void {
    app.setLoginItemSettings({
        openAtLogin: enabled,
        path: process.execPath
    });
}

function rebuildDailySchedule(): void {
    cancelDailyRefresh?.();
    cancelDailyRefresh = undefined;

    if (!settings) {
        return;
    }

    cancelDailyRefresh = scheduleDailyRefresh(settings.refreshTime, async () => {
        await refreshNews();
    });
}

async function refreshNews(): Promise<NewsState> {
    if (!settings) {
        settings = await readSettings();
    }

    setNewsState({
        ...newsState,
        loading: true,
        error: undefined
    });

    try {
        const result = await refreshNewsService(settings);
        const nextItems = result.items.length > 0 ? result.items : newsState.items;

        return setNewsState({
            items: nextItems,
            lastUpdatedAt: new Date().toISOString(),
            error: result.error,
            loading: false
        });
    } catch (error) {
        return setNewsState({
            ...newsState,
            error: error instanceof Error ? error.message : "新闻刷新失败",
            loading: false
        });
    }
}

function assertHttpUrl(url: string): string {
    const parsedUrl = new URL(url);

    if (parsedUrl.protocol !== "http:" && parsedUrl.protocol !== "https:") {
        throw new Error("仅支持打开 http 或 https 链接");
    }

    return parsedUrl.toString();
}

function registerIpcHandlers(): void {
    ipcMain.handle("settings:get", () => {
        return settings;
    });
    ipcMain.handle("settings:save", async (_event, nextSettings: AppSettings) => {
        settings = mergeSettings(nextSettings);
        await writeSettings(settings);
        updateStartupSetting(settings.launchAtStartup);
        rebuildDailySchedule();

        return settings;
    });
    ipcMain.handle("news:get-state", () => {
        return newsState;
    });
    ipcMain.handle("news:refresh", () => {
        return refreshNews();
    });
    ipcMain.handle("link:open", async (_event, url: string) => {
        await shell.openExternal(assertHttpUrl(url));
    });
    ipcMain.handle("window:minimize", () => {
        mainWindow?.minimize();
    });
    ipcMain.handle("window:close", () => {
        mainWindow?.close();
    });
}

app.on("before-quit", () => {
    isQuitting = true;
    cancelDailyRefresh?.();
    cancelDailyRefresh = undefined;
});

app.on("window-all-closed", () => undefined);

void app.whenReady().then(async () => {
    settings = await readSettings();
    updateStartupSetting(settings.launchAtStartup);
    mainWindow = await createMainWindow(settings);
    tray = createTray();
    registerIpcHandlers();
    rebuildDailySchedule();
    void refreshNews();
});
