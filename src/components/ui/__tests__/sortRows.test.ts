import { describe, expect, it } from "vitest";
import { sortRows } from "../SortableHeader";

describe("sortRows", () => {
  const rows = [
    { t: "b", v: 2 },
    { t: "a", v: null },
    { t: "c", v: 10 },
    { t: "d", v: 2 },
  ];
  it("sorts numbers both ways with empty values last", () => {
    expect(sortRows(rows, (r) => r.v, "desc").map((r) => r.t)).toEqual(["c", "b", "d", "a"]);
    expect(sortRows(rows, (r) => r.v, "asc").map((r) => r.t)).toEqual(["b", "d", "c", "a"]);
  });
  it("sorts text naturally", () => {
    expect(sortRows([{ s: "Q10" }, { s: "Q2" }], (r) => r.s, "asc").map((r) => r.s)).toEqual(["Q2", "Q10"]);
  });
});
