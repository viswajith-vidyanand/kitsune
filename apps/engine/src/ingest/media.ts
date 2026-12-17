/**
 * YouTube / video / audio ingestion (blueprint Step 4, decisions D24).
 *
 * Pipeline: yt-dlp -J (metadata incl. chapters) â†’ yt-dlp bestaudio â†’ ffmpeg 16k wav â†’
 * whisper-cli -oj (timestamped segments) â†’ chapter alignment for the player's
 * VideoScene. Pure helpers are exported for tests; the orchestrator spawns the
 * pinned tools from LEARNSMITH_TOOLS_DIR.
 */
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { nextId, failed, type IngestResult } from "./types.js";

const execFileAsync = promisify(execFile);
const TOOLS = process.env.LEARNSMITH_TOOLS_DIR ?? path.resolve("..", "desktop", "binaries", "tools");

export interface Chapter {
  startSec: number;
  endSec: number;
  title: string;
}

export interface TranscriptSegment {
  startMs: number;
  endMs: number;
  text: string;
}

export interface Clip {
  chapterTitle: string;
  startSec: number;
  endSec: number;
  text: string;
}

/** Parse yt-dlp -J output into the fields the lesson builder needs. */
export function parseYtDlpJson(raw: unknown): {
  title: string;
  durationSec: number;
  webpageUrl: string;
  audioUrl: string | null;
  chapters: Chapter[];
} {
  const j = raw as Record<string, any>;
  const chapters: Chapter[] = Array.isArray(j.chapters)
    ? j.chapters.map((c: Record<string, any>) => ({
        startSec: Number(c.start_time ?? 0),
        endSec: Number(c.end_time ?? 0),
        title: String(c.title ?? "Untitled")
      }))
    : [];
  const formats: Record<string, any>[] = Array.isArray(j.formats) ? j.formats : [];
  const audio = formats
    .filter((f) => f.acodec && f.acodec !== "none" && f.vcodec === "none")
    .sort((a, b) => (b.abr ?? 0) - (a.abr ?? 0))[0];
  return {
    title: String(j.title ?? "YouTube video"),
    durationSec: Number(j.duration ?? 0),
    webpageUrl: String(j.webpage_url ?? j.original_url ?? ""),
    audioUrl: audio?.url ?? null,
    chapters
  };
}

/** Map transcript segments onto chapters (a segment lands in the chapter covering it). */
export function alignChapters(chapters: Chapter[], segments: TranscriptSegment[]): Clip[] {
  if (chapters.length === 0) {
    const text = segments.map((s) => s.text.trim()).join(" ").trim();
    return text ? [{ chapterTitle: "Full video", startSec: 0, endSec: 0, text }] : [];
  }
  return chapters.map((ch) => {
    const segs = segments.filter(
      (s) => s.startMs / 1000 >= ch.startSec - 0.001 && s.startMs / 1000 < ch.endSec
    );
    return {
      chapterTitle: ch.title,
      startSec: ch.startSec,
      endSec: ch.endSec,
      text: segs.map((s) => s.text.trim()).join(" ").trim()
    };
  });
}

/** Parse whisper-cli -oj JSON (centisecond t0/t1 fields). */
export function parseWhisperJson(raw: unknown): TranscriptSegment[] {
  const j = raw as { transcription?: { offsets?: { from?: number; to?: number; text?: string }[] } };
  const offsets = j.transcription?.offsets ?? [];
  return offsets.map((o) => ({
    startMs: Math.round((o.from ?? 0) * 10),
    endMs: Math.round((o.to ?? 0) * 10),
    text: String(o.text ?? "").trim()
  }));
}

function tool(p: string): string {
  return path.join(TOOLS, p);
}

// Every subprocess gets a timeout. execFileAsync waits forever if a tool hangs
// (yt-dlp waiting on a socket, whisper on a stalled read), which left
// POST /api/ingest/link without a response indefinitely — the request simply
// never resolved. Timeouts are generous: these are real media jobs.
const TIMEOUT_META = 120_000;
const TIMEOUT_DOWNLOAD = 15 * 60_000;
const TIMEOUT_FFMPEG = 15 * 60_000;
const TIMEOUT_WHISPER = 60 * 60_000;

/** Full ingestion for one YouTube/video/audio URL. */
export async function ingestMediaUrl(
  url: string,
  opts: { whisperModel?: string; signal?: AbortSignal } = {}
): Promise<IngestResult> {
  const model =
    opts.whisperModel ?? path.join(TOOLS, "models", "ggml-large-v3-turbo-q5_0.bin");
  const dir = await mkdtemp(path.join(tmpdir(), "kitsune-media-"));
  try {
    const { stdout: metaRaw } = await execFileAsync(tool("yt-dlp.exe"), ["-J", "--no-playlist", url], {
      maxBuffer: 32 * 1024 * 1024,
      timeout: TIMEOUT_META
    });
    const meta = parseYtDlpJson(JSON.parse(metaRaw));

    const audioSrc = path.join(dir, "audio.bin");
    await execFileAsync(tool("yt-dlp.exe"), [
      "-f", "bestaudio", "-o", audioSrc, "--no-playlist", url
    ], { maxBuffer: 8 * 1024 * 1024, timeout: TIMEOUT_DOWNLOAD });

    const wav = path.join(dir, "audio.wav");
    await execFileAsync(tool("ffmpeg/bin/ffmpeg.exe"), [
      "-y", "-i", audioSrc, "-ar", "16000", "-ac", "1", wav
    ], { timeout: TIMEOUT_FFMPEG });

    const segments = await transcribeWav(wav, model);
    const clips = alignChapters(meta.chapters, segments);
    const text = clips
      .filter((c) => c.text)
      .map((c) => `${c.chapterTitle} (${Math.round(c.startSec / 60)}:${String(c.startSec % 60).padStart(2, "0")}): ${c.text}`)
      .join("\n\n");

    return {
      id: nextId(),
      originalName: meta.title,
      bytes: 0,
      mime: "video/youtube",
      status: "ready",
      needsOcr: false,
      pages: segments.length,
      images: 0,
      textChars: text.length,
      text,
      sourceUrl: url,
      mediaKind: "media",
      createdAt: new Date().toISOString()
    };
  } catch (err) {
    return failed(url, "video/youtube", 0, err instanceof Error ? err.message : String(err));
  } finally {
    await rm(dir, { recursive: true, force: true }).catch(() => {});
  }
}

/** whisper-cli -oj: word timestamps on, JSON output to a temp file. */
export async function transcribeWav(
  wavPath: string,
  modelPath: string
): Promise<TranscriptSegment[]> {
  const outJson = wavPath.replace(/\.wav$/, ".json");
  await execFileAsync(tool("whisper-cli.exe"), [
    "-m", modelPath,
    "-f", wavPath,
    "-oj", "-ml", "1",
    "-of", wavPath.replace(/\.wav$/, "")
  ], { timeout: TIMEOUT_WHISPER });
  return parseWhisperJson(JSON.parse(await readFile(outJson, "utf8")));
}

/** A local audio/video file path (already on disk) â†’ transcript document. */
export async function ingestLocalMedia(
  filePath: string,
  opts: { whisperModel?: string } = {}
): Promise<IngestResult> {
  const model = opts.whisperModel ?? path.join(TOOLS, "models", "ggml-large-v3-turbo-q5_0.bin");
  const wav = filePath.replace(/\.[^.]+$/, ".16k.wav");
  try {
    await execFileAsync(tool("ffmpeg/bin/ffmpeg.exe"), ["-y", "-i", filePath, "-ar", "16000", "-ac", "1", wav], { timeout: TIMEOUT_FFMPEG });
    const segments = await transcribeWav(wav, model);
    const text = segments.map((s) => s.text.trim()).join(" ").trim();
    return {
      id: nextId(),
      originalName: path.basename(filePath),
      bytes: 0,
      mime: "media",
      status: "ready",
      needsOcr: false,
      pages: segments.length,
      images: 0,
      textChars: text.length,
      text,
      mediaKind: "media",
      createdAt: new Date().toISOString()
    };
  } catch (err) {
    return failed(path.basename(filePath), "media", 0, err instanceof Error ? err.message : String(err));
  }
}

export function isMediaUrl(url: string): boolean {
  return (
    /^https?:\/\//i.test(url) &&
    /(youtube\.com|youtu\.be|vimeo\.com|\.mp4|\.mkv|\.webm|\.mov)(?:[^a-z]|$)/i.test(url)
  );
}