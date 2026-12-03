// @vitest-environment node
// UT-09: the consent store is imported during server rendering, where there is
// no localStorage. It must answer with the default the server HTML is rendered
// with.
import { describe, expect, it } from "vitest";
import { getConsent } from "@/components/common/tsx/ConsentStore";

describe("SSR guards (no DOM, no storage)", () => {
  it("getConsent() is unset without localStorage", () => {
    expect(typeof localStorage).toBe("undefined");
    expect(getConsent()).toBe("unset");
  });
});
