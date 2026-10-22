/**
 * Fuzz-style CSV parser tests (LOCAL). Bounded behavior only — no huge real datasets.
 */

import assert from "node:assert/strict";
import { Readable } from "node:stream";
import { describe, it } from "node:test";
import { parseCsvStream } from "./csv-import";

async function parse(text: string, opts?: Parameters<typeof parseCsvStream>[1]) {
  return parseCsvStream(Readable.from([text]), opts);
}

describe("marketplace CSV parser fuzz (LOCAL)", () => {
  it("neutralizes formula injection cells", async () => {
    const r = await parse("name,note\nAcme,=CMD(\"calc\")\nBeta,+1+1\nGamma,@SUM(A1)\n");
    assert.equal(r.rowCount, 3);
    assert.ok(r.rows.every((row) => !/^=|^[+@-]/.test(String(row.note))));
    assert.ok(r.rows[0]!.note.startsWith("'") || !r.rows[0]!.note.startsWith("="));
  });

  it("handles nested quotes and escaped quotes", async () => {
    const r = await parse('title,desc\n"He said ""hi""","nested, comma"\nplain,ok\n');
    assert.equal(r.rowCount, 2);
    assert.equal(r.rows[0]!.title, 'He said "hi"');
    assert.equal(r.rows[0]!.desc, "nested, comma");
  });

  it("tolerates duplicate headers by keeping last-cell mapping per name collision", async () => {
    const r = await parse("id,id,name\n1,2,Acme\n");
    assert.equal(r.headers[0], "id");
    assert.equal(r.headers[1], "id");
    assert.equal(r.rowCount, 1);
    // Object key collision: last duplicate wins for same key
    assert.equal(r.rows[0]!.id, "2");
    assert.equal(r.rows[0]!.name, "Acme");
  });

  it("bounds huge row counts via maxRows and sets truncated", async () => {
    const lines = ["a,b", ...Array.from({ length: 50 }, (_, i) => `${i},x`)];
    const r = await parse(lines.join("\n"), { maxRows: 10, previewLimit: 5 });
    assert.equal(r.truncated, true);
    assert.equal(r.rowCount, 11); // counts until break after exceeding
    assert.ok(r.rows.length <= 5);
  });

  it("rejects too many columns", async () => {
    const header = Array.from({ length: 5 }, (_, i) => `c${i}`).join(",");
    await assert.rejects(
      () => parse(`${header}\n1,2,3,4,5\n`, { maxColumns: 3 }),
      (err: Error & { code?: string }) => err.code === "too_many_columns",
    );
  });

  it("records error for oversized lines without throwing", async () => {
    const huge = "a,b\n" + "x".repeat(1_000_001) + "\nok,row\n";
    const r = await parse(huge);
    assert.ok(r.errors.some((e) => /max line length/i.test(e)));
    assert.equal(r.rowCount, 1);
  });

  it("handles UTF-8 and latin1-ish bytes as utf8 text", async () => {
    const r = await parse("city,name\nCasablanca,Café\nRabat,Naïve\n");
    assert.equal(r.rowCount, 2);
    assert.match(r.rows[0]!.name, /Caf/);
  });

  it("rejects empty / header-less input", async () => {
    await assert.rejects(
      () => parse("\n\n"),
      (err: Error & { code?: string }) => err.code === "invalid_csv",
    );
  });

  it("handles CRLF and blank lines", async () => {
    const r = await parse("a,b\r\n1,2\r\n\r\n3,4\r\n");
    assert.equal(r.rowCount, 2);
  });

  it("fills missing cells as empty strings", async () => {
    const r = await parse("a,b,c\n1,2\n");
    assert.equal(r.rows[0]!.c, "");
  });
});
