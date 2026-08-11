import { describe, expect, it, vi } from "vitest";
import { getNextRefreshDate, scheduleDailyRefresh } from "./scheduler.js";

describe("getNextRefreshDate", () => {
    it("returns today's refresh time when it is still in the future", () => {
        const next = getNextRefreshDate("09:00", new Date("2026-05-23T08:30:00+08:00"));

        expect(next.getTime()).toBe(new Date("2026-05-23T09:00:00+08:00").getTime());
    });

    it("returns tomorrow's refresh time when now equals refresh time", () => {
        const next = getNextRefreshDate("09:00", new Date("2026-05-23T09:00:00+08:00"));

        expect(next.getTime()).toBe(new Date("2026-05-24T09:00:00+08:00").getTime());
    });

    it("returns tomorrow's refresh time when today's refresh time has passed", () => {
        const next = getNextRefreshDate("09:00", new Date("2026-05-23T10:00:00+08:00"));

        expect(next.getTime()).toBe(new Date("2026-05-24T09:00:00+08:00").getTime());
    });
});

describe("scheduleDailyRefresh", () => {
    it("continues scheduling daily refreshes after callback rejects", async () => {
        vi.useFakeTimers();
        vi.setSystemTime(new Date("2026-05-23T08:59:59+08:00"));

        const callback = vi.fn<() => Promise<void>>()
            .mockRejectedValueOnce(new Error("refresh failed"))
            .mockResolvedValue(undefined);
        const cancel = scheduleDailyRefresh("09:00", callback);

        try {
            await vi.advanceTimersByTimeAsync(1000);
            await Promise.resolve();

            expect(callback).toHaveBeenCalledTimes(1);

            await vi.advanceTimersByTimeAsync(24 * 60 * 60 * 1000);
            await Promise.resolve();

            expect(callback).toHaveBeenCalledTimes(2);
        } finally {
            cancel();
            vi.useRealTimers();
        }
    });
});
