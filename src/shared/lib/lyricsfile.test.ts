import { describe, it, expect } from "vitest";
import { readLyricsfile } from "./lyricsfile";
describe("public Lyricsfile validation", () => {
  it("rejects unsupported versions, duplicate keys, reversed timing and aliases", () => {
    expect(readLyricsfile("version: '2.0'\nlines: []")).toBeNull();
    expect(
      readLyricsfile("version: '1.0'\nversion: '1.0'\nlines: []"),
    ).toBeNull();
    expect(
      readLyricsfile(
        "version: '1.0'\nlines: [{text: Bad, start_ms: 500, end_ms: 100}]",
      ),
    ).toBeNull();
    expect(
      readLyricsfile(
        "version: '1.0'\nmetadata: &x {title: Test}\nlines: []\nother: *x",
      ),
    ).toBeNull();
  });
});
