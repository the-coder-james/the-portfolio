// UT-12: the pure parts of the motion layer (src/motion/format.ts): the
// figures a count runs up to, and the timecode read from the scroll.
import { describe, expect, it } from "vitest";
import { FPS, SECONDS_PER_SCREEN, formatCount, parseCount, timecode } from "@/motion/format";

describe("parseCount() / formatCount()", () => {
  it("keeps what surrounds the number", () => {
    const p = parseCount("45+")!;
    expect(p).toMatchObject({ prefix: "", value: 45, suffix: "+" });
    expect(formatCount(p, 0)).toBe("0+");
    expect(formatCount(p, 45)).toBe("45+");
  });

  it("rounds a running value to the source's decimals", () => {
    expect(formatCount(parseCount("34")!, 12.6)).toBe("13");
    expect(formatCount(parseCount("4.5x")!, 2.25)).toBe("2.3x");
  });

  it("groups thousands only when the source does", () => {
    expect(formatCount(parseCount("1,200")!, 1050)).toBe("1,050");
    expect(formatCount(parseCount("1200")!, 1050)).toBe("1050");
  });

  it("takes a prefix and trims the text", () => {
    expect(parseCount("  ~7 yrs ")).toMatchObject({ prefix: "~", value: 7, suffix: " yrs" });
  });

  it("has nothing to count without a number", () => {
    expect(parseCount("∞")).toBeNull();
    expect(parseCount("")).toBeNull();
  });
});

describe("timecode()", () => {
  const screen = 900;

  it("reads 00:00:00:00 at the top, and never runs negative", () => {
    expect(timecode(0, screen)).toBe("00:00:00:00");
    expect(timecode(-120, screen)).toBe("00:00:00:00");
    expect(timecode(500, 0)).toBe("00:00:00:00");
  });

  it("runs SECONDS_PER_SCREEN per screen scrolled, at 24 frames a second", () => {
    expect(timecode(screen, screen)).toBe(`00:00:${String(SECONDS_PER_SCREEN).padStart(2, "0")}:00`);
    expect(timecode(screen / (SECONDS_PER_SCREEN * FPS), screen)).toBe("00:00:00:01");
    // Five screens is a minute.
    expect(timecode(screen * 5, screen)).toBe("00:01:00:00");
  });
});
