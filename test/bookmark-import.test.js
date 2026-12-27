import test from "node:test";
import assert from "node:assert/strict";
import { parseBookmarkHtml } from "../src/lib/bookmarkImport.js";

const SAMPLE = `<!DOCTYPE NETSCAPE-Bookmark-file-1>
<META HTTP-EQUIV="Content-Type" CONTENT="text/html; charset=UTF-8">
<TITLE>Bookmarks</TITLE>
<H1>Bookmarks</H1>
<DL><p>
    <DT><H3 ADD_DATE="1" LAST_MODIFIED="2">Bookmarks bar</H3>
    <DL><p>
        <DT><A HREF="https://example.com/page?utm_source=x" ADD_DATE="3">Example &amp; Co</A>
        <DT><H3 ADD_DATE="4">Work Stuff</H3>
        <DL><p>
            <DT><A HREF="https://docs.example.com/" ADD_DATE="5">Docs</A>
        </DL><p>
    </DL><p>
    <DT><H3 ADD_DATE="6">Other bookmarks</H3>
    <DL><p>
        <DT><A HREF="javascript:alert(1)" ADD_DATE="7">Bad</A>
        <DT><A HREF="https://example.com/page" ADD_DATE="8">Duplicate URL</A>
    </DL><p>
</DL><p>`;

test("parseBookmarkHtml extracts bookmarks from Chrome export", () => {
  const result = parseBookmarkHtml(SAMPLE);
  assert.equal(result.total, 4);
  assert.equal(result.skipped, 2); // javascript: + duplicate
  assert.equal(result.entries.length, 2);

  assert.deepEqual(result.entries[0], {
    title: "Example & Co",
    url: "https://example.com/page",
    tags: [],
  });

  assert.deepEqual(result.entries[1], {
    title: "Docs",
    url: "https://docs.example.com/",
    tags: ["work-stuff"],
  });
});

test("parseBookmarkHtml handles empty input", () => {
  assert.deepEqual(parseBookmarkHtml(""), { entries: [], total: 0, skipped: 0 });
  assert.deepEqual(parseBookmarkHtml("   "), { entries: [], total: 0, skipped: 0 });
});

test("parseBookmarkHtml ignores non-bookmark html", () => {
  const result = parseBookmarkHtml("<html><body><p>Hello</p></body></html>");
  assert.deepEqual(result, { entries: [], total: 0, skipped: 0 });
});

test("parseBookmarkHtml keeps http/https and drops unsupported schemes", () => {
  const html = `<DL><p>
    <DT><A HREF="http://a.test/path/">A</A>
    <DT><A HREF="ftp://b.test/file">B</A>
    <DT><A HREF="chrome://settings">C</A>
  </DL><p>`;
  const result = parseBookmarkHtml(html);
  assert.equal(result.entries.length, 1);
  assert.equal(result.entries[0].url, "http://a.test/path");
});
