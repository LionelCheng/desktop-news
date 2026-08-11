import type { DesktopNewsApi } from "../preload/index.cjs";

declare global {
    interface Window {
        desktopNews: DesktopNewsApi;
    }
}

export {};
