import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { photosSigned, photoSrc, photoUrl, signPhotosWith } from "./photos";

const callWS = vi.fn(async (msg: Record<string, unknown>) => ({ path: `${msg.path}?authSig=${callWS.mock.calls.length}` }));

describe("the house book's photos", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    callWS.mockClear();
    signPhotosWith({ callWS: callWS as never });
  });
  afterEach(() => vi.useRealTimers());

  it("have a signed address, asked for once and again before it runs out", async () => {
    expect(await photoUrl("valve.jpg")).toBe("/api/homeslice/photos/valve.jpg?authSig=1");
    expect(photoSrc("valve.jpg")).toBe("/api/homeslice/photos/valve.jpg?authSig=1");
    expect(callWS).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(31 * 60 * 1000);
    // the one before until the new one is there
    expect(photoSrc("valve.jpg")).toBe("/api/homeslice/photos/valve.jpg?authSig=1");
    await photosSigned();
    expect(photoSrc("valve.jpg")).toBe("/api/homeslice/photos/valve.jpg?authSig=2");
  });

  it("have no address at all without a signature", async () => {
    callWS.mockRejectedValueOnce(new Error("no"));
    expect(typeof photoSrc("lost.jpg")).not.toBe("string");
    expect(await photoUrl("lost.jpg")).toBeUndefined();
  });
});
