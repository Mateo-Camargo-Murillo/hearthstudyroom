import { describe, expect, it } from "vitest";
import { skyForRoom } from "@/lib/atmosphere";

describe("room weather", () => {
  it("keeps the observatory clear and leaves other rooms unchanged", () => {
    expect(skyForRoom("midnight-observatory", "light")).toBe("clear");
    expect(skyForRoom("midnight-observatory", "heavy")).toBe("clear");
    expect(skyForRoom("midnight-observatory", "clear")).toBe("clear");
    expect(skyForRoom("rainy-bedroom", "light")).toBe("light");
    expect(skyForRoom("snowy-cabin", "heavy")).toBe("heavy");
  });
});
