import { describe, expect, it } from "bun:test";
import { CsvToJson as parse } from "../index.js";
import type { PapaParseResult } from "../types/index.js";

describe("Explicit CSV headers", () => {
  it("keeps the first record and applies field transformations by name", () => {
    const result = parse("a,1\nb,2", {
      header: ["name", "count"],
      delimiter: ",",
      transform: (value, field) => (field === "name" ? value.toUpperCase() : value),
      dynamicTyping: { count: true },
    });
    expect(result.data).toEqual([
      { name: "A", count: 1 },
      { name: "B", count: 2 },
    ]);
    expect(result.meta.fields).toEqual(["name", "count"]);
    expect(result.errors).toEqual([]);
  });

  it("preserves supplied names and renames duplicates after transformation", () => {
    const header = ["x", "X"];
    const result = parse("first,second", { header, delimiter: ",", transformHeader: (name) => name.toLowerCase() });
    expect(header).toEqual(["x", "X"]);
    expect(result.data).toEqual([{ x: "first", x_1: "second" }]);
    expect(result.meta.renamedHeaders).toEqual({ x_1: "x" });
  });

  it("reports field count mismatches against supplied names", () => {
    const result: PapaParseResult = parse("a\nb,c,d", { header: ["left", "right"], delimiter: "," });
    expect(result.data).toEqual([{ left: "a" }, { left: "b", right: "c", __parsed_extra: ["d"] }]);
    expect(result.errors.map(({ code, row }) => [code, row])).toEqual([
      ["TooFewFields", 0],
      ["TooManyFields", 1],
    ]);
  });

  it("counts data rows toward preview and keeps boolean header behavior", () => {
    const input = "a,b\nc,d";
    expect(parse(input, { header: ["x", "y"], preview: 1, delimiter: "," }).data).toEqual([{ x: "a", y: "b" }]);
    expect(parse(input, { header: true, delimiter: "," }).data).toEqual([{ a: "c", b: "d" }]);
    expect(parse(input, { header: false, delimiter: "," }).data).toEqual([
      ["a", "b"],
      ["c", "d"],
    ]);
  });

  it("uses the same field names for every stepped record across chunks", () => {
    const records: Record<string, string>[] = [];
    parse("a,b\nc,d\ne,f", {
      header: ["left", "right"],
      chunkSize: 3,
      delimiter: ",",
      newline: "\n",
      step: ({ data }) => records.push(data),
    });
    expect(records).toEqual([
      { left: "a", right: "b" },
      { left: "c", right: "d" },
      { left: "e", right: "f" },
    ]);
  });
});
