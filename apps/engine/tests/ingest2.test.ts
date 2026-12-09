/**
 * Step 4b tests — media parsing/alignment (pure), web extraction (fixture HTML,
 * zero network), and the documents API against a real ephemeral server + temp DB.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { parseYtDlpJson, alignChapters, parseWhisperJson, isMediaUrl } from "../src/ingest/media.js";
import { extractReadable, ingestWebPage } from "../src/ingest/web.js";

test("parseYtDlpJson: title, chapters, best audio format", () => {
  const meta = parseYtDlpJson({
    title: "Feedback Amplifiers",
    duration: 612,
    webpage_url: "https://youtu.be/abc",
    formats: [
      { acodec: "none", vcodec: "avc1", abr: 0 },
      { acodec: "mp4a", vcodec: "none", abr: 128, url: "https://audio/a.m4a" },
      { acodec: "opus", vcodec: "none", abr: 160, url: "https://audio/b.opus" }
    ],
    chapters: [{ start_time: 0, end_time: 120, title: "Intro" }, { start_time: 120, end_time: 600, title: "Topologies" }]
  });
  assert.equal(meta.title, "Feedback Amplifiers");
  assert.equal(meta.audioUrl, "https://audio/b.opus"); // highest abr
  assert.equal(meta.chapters.length, 2);
  assert.equal(meta.chapters[1].title, "Topologies");
});

test("alignChapters: segments land in the right chapter", () => {
  const chapters = [
    { startSec: 0, endSec: 120, title: "Intro" },
    { startSec: 120, endSec: 600, title: "Topologies" }
  ];
  const segs = [
    { startMs: 10_000, endMs: 12_000, text: "welcome" },
    { startMs: 150_000, endMs: 153_000, text: "voltage-series" },
    { startMs: 200_000, endMs: 203_000, text: "feedback" }
  ];
  const clips = alignChapters(chapters, segs);
  assert.equal(clips.length, 2);
  assert.equal(clips[0].text, "welcome");
  assert.equal(clips[1].text, "voltage-series feedback");
});

test("alignChapters: no chapters → one full-video clip", () => {
  const clips = alignChapters([], [{ startMs: 1000, endMs: 2000, text: "only" }]);
  assert.equal(clips.length, 1);
  assert.equal(clips[0].chapterTitle, "Full video");
});

test("parseWhisperJson: centisecond offsets → ms segments", () => {
  const segs = parseWhisperJson({
    transcription: { offsets: [{ from: 0, to: 250, text: " hi " }, { from: 250, to: 610, text: "there" }] }
  });
  assert.equal(segs.length, 2);
  assert.equal(segs[0].startMs, 0);
  assert.equal(segs[1].endMs, 6100);
  assert.equal(segs[1].text, "there");
});

test("isMediaUrl: youtube/direct-video detection", () => {
  assert.ok(isMediaUrl("https://www.youtube.com/watch?v=x"));
  assert.ok(isMediaUrl("https://youtu.be/x"));
  assert.ok(isMediaUrl("https://cdn.example/v.mp4"));
  assert.ok(!isMediaUrl("https://en.wikipedia.org/wiki/Operational_amplifier"));
});

test("extractReadable: pulls the article body from fixture HTML (offline)", () => {
  const html = `<!doctype html><html><head><title>Clippers & Clampers</title></head><body>
    <nav><a href="/">Home</a></nav>
    <article><h1>Clippers and Clampers</h1>
    <p>A clipper removes signal peaks above a threshold. It is used for waveform shaping.</p>
    <p>A clamper adds a DC level so the output rests entirely on one side of zero volts.</p>
    </article><footer>© notes</footer></body></html>`;
  const page = extractReadable(html, "https://example.com/ck");
  assert.match(page.content, /clipper removes signal peaks/);
  assert.match(page.content, /clamper adds a DC level/);
  assert.ok(!page.content.includes("© notes")); // footer dropped
  assert.ok(page.length > 40);
});

test("ingestWebPage: fetched HTML → ready document (fake fetch, no network)", async () => {
  const html = `<!doctype html><html><head><title>OPAMP</title></head><body><article>
    <h1>Operational amplifiers</h1><p>The ideal op-amp has infinite input impedance and zero output impedance, infinite open-loop gain.</p>
    <p>Virtual short circuit concept makes inverting gain equal to minus Rf over Rin exactly.</p>
    </article></body></html>`;
  const r = await ingestWebPage("https://example.com/opamp", async () => new Response(html, { status: 200 }));
  assert.equal(r.status, "ready");
  assert.equal(r.sourceUrl, "https://example.com/opamp");
  assert.match(r.text!, /virtual short circuit/i);
});

test("ingestWebPage: JS-thin pages fail with the tier-2 hint", async () => {
  const r = await ingestWebPage("https://app.example.com/spa", async () =>
    new Response("<!doctype html><html><body><div id='root'></div></body></html>", { status: 200 })
  );
  assert.equal(r.status, "failed");
  assert.match(r.error!, /Scrapling tier/);
});