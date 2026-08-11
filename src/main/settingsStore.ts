import { promises as fs } from "node:fs";
import path from "node:path";
import { app } from "electron";
import type { AppSettings } from "../shared/types.js";
import { mergeSettings } from "../shared/settings.js";

const SETTINGS_FILE = "settings.json";

function getSettingsPath(): string {
    return path.join(app.getPath("userData"), SETTINGS_FILE);
}

/**
 * 从用户数据目录读取配置，失败时返回默认配置副本。
 */
export async function readSettings(): Promise<AppSettings> {
    try {
        const content = await fs.readFile(getSettingsPath(), "utf8");
        return mergeSettings(JSON.parse(content) as Partial<AppSettings>);
    } catch {
        return mergeSettings(undefined);
    }
}

/**
 * 将配置写入用户数据目录。
 */
export async function writeSettings(settings: AppSettings): Promise<void> {
    await fs.mkdir(app.getPath("userData"), { recursive: true });
    await fs.writeFile(getSettingsPath(), JSON.stringify(mergeSettings(settings), null, 4), "utf8");
}
