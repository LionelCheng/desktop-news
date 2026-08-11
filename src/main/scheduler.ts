export type RefreshCallback = () => void | Promise<void>;

/**
 * 根据 HH:mm 计算下一次执行时间。
 */
export function getNextRefreshDate(refreshTime: string, now = new Date()): Date {
    const [hourText, minuteText] = refreshTime.split(":");
    const next = new Date(now);
    next.setHours(Number(hourText), Number(minuteText), 0, 0);

    if (next.getTime() <= now.getTime()) {
        next.setDate(next.getDate() + 1);
    }

    return next;
}

/**
 * 注册每日刷新计时器，并返回取消函数。
 */
export function scheduleDailyRefresh(refreshTime: string, callback: RefreshCallback): () => void {
    let timer: NodeJS.Timeout | undefined;

    const scheduleNext = () => {
        const next = getNextRefreshDate(refreshTime);
        const delay = next.getTime() - Date.now();

        timer = setTimeout(() => {
            void Promise.resolve()
                .then(callback)
                .catch(() => undefined)
                .finally(scheduleNext);
        }, delay);
    };

    scheduleNext();

    return () => {
        if (timer) {
            clearTimeout(timer);
        }
    };
}
