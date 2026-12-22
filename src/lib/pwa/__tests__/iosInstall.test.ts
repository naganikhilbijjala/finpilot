import { describe, expect, it } from "vitest";
import { iosBrowser, isIosDevice } from "../iosInstall";

const IOS26_SAFARI =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.1 Mobile/15E148 Safari/604.1";
const IOS17_SAFARI =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1";
const CHROME =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/143.0.0.0 Mobile/15E148 Safari/604.1";
const FIREFOX =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) FxiOS/145.0 Mobile/15E148 Safari/605.1.15";
const INSTAGRAM =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 400.0";

describe("iosBrowser", () => {
  it("tells Safari versions and other browsers apart", () => {
    expect(iosBrowser(IOS26_SAFARI)).toBe("safari26");
    expect(iosBrowser(IOS17_SAFARI)).toBe("safari");
    expect(iosBrowser(CHROME)).toBe("chrome");
    expect(iosBrowser(FIREFOX)).toBe("other");
    expect(iosBrowser(INSTAGRAM)).toBe("other");
  });

  it("treats Brave as Brave even with Safari's user agent", () => {
    expect(iosBrowser(IOS26_SAFARI, true)).toBe("other");
  });

  it("recognises iPads that report a Mac", () => {
    expect(isIosDevice("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)", "MacIntel", 5)).toBe(true);
    expect(isIosDevice("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)", "MacIntel", 0)).toBe(false);
  });
});
