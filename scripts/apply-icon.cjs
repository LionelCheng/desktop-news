const { execFileSync } = require("node:child_process");
const { existsSync } = require("node:fs");
const path = require("node:path");

const projectRoot = path.resolve(__dirname, "..");
const rceditPath = path.join(
    projectRoot,
    "node_modules",
    "electron-winstaller",
    "vendor",
    "rcedit.exe"
);
const executablePath = path.join(projectRoot, "release", "win-unpacked", "Desktop News.exe");
const iconPath = path.join(projectRoot, "build", "icon.ico");

for (const filePath of [rceditPath, executablePath, iconPath]) {
    if (!existsSync(filePath)) {
        throw new Error(`缺少写入图标所需文件: ${filePath}`);
    }
}

execFileSync(rceditPath, [executablePath, "--set-icon", iconPath], {
    stdio: "inherit"
});
