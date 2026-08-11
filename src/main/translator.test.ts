import { afterEach, describe, expect, it, vi } from "vitest";
import { translateTextToChinese } from "./translator.js";

describe("translateTextToChinese", () => {
    afterEach(() => {
        vi.restoreAllMocks();
    });

    it("keeps existing Chinese text without requesting translation", async () => {
        const fetchSpy = vi.spyOn(globalThis, "fetch");

        const result = await translateTextToChinese("中文标题");

        expect(result).toBe("中文标题");
        expect(fetchSpy).not.toHaveBeenCalled();
    });

    it("strips html and translates English text to Chinese", async () => {
        const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValue({
            ok: true,
            json: async () => ({
                responseData: {
                    translatedText: "中文摘要"
                }
            })
        } as Response);

        const result = await translateTextToChinese("<p>AI summary</p>");
        const requestedUrl = new URL(fetchSpy.mock.calls[0][0].toString());

        expect(requestedUrl.searchParams.get("q")).toBe("AI summary");
        expect(requestedUrl.searchParams.get("langpair")).toBe("en|zh-CN");
        expect(result).toBe("中文摘要");
    });
});
