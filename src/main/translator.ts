const CHINESE_CHARACTER_PATTERN = /[\u3400-\u9fff]/;
const TRANSLATION_ENDPOINT = "https://api.mymemory.translated.net/get";
const MAX_TRANSLATION_LENGTH = 450;

interface MyMemoryTranslationResponse {
    responseData?: {
        translatedText?: string;
    };
}

/**
 * 将英文标题或摘要翻译为简体中文，已是中文的内容会直接返回。
 *
 * @param text 需要展示给用户的标题或摘要文本。
 * @returns 翻译后的中文文本，无法翻译时抛出错误交给调用方回退。
 */
export async function translateTextToChinese(text: string): Promise<string> {
    const cleanText = stripHtml(text);

    if (!cleanText || CHINESE_CHARACTER_PATTERN.test(cleanText)) {
        return cleanText || text;
    }

    const url = new URL(TRANSLATION_ENDPOINT);
    url.searchParams.set("q", cleanText.slice(0, MAX_TRANSLATION_LENGTH));
    url.searchParams.set("langpair", "en|zh-CN");

    const response = await fetch(url);

    if (!response.ok) {
        throw new Error(`翻译请求失败：${response.status}`);
    }

    const data = (await response.json()) as MyMemoryTranslationResponse;
    const translatedText = data.responseData?.translatedText?.trim();

    return translatedText || cleanText;
}

function stripHtml(text: string): string {
    return text
        .replace(/<[^>]*>/g, " ")
        .replace(/\s+/g, " ")
        .trim();
}
