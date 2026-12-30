import { writeFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { z } from "zod";
import { inputFile, loadProject } from "./contracts.ts";
import { ffmpeg, probeMedia, runTool, segmentSchema, srt } from "./media.ts";
import { writeRevision } from "./revisions.ts";

const transcriptSchema = z.strictObject({
  version: z.literal(1),
  language: z.string(),
  engine: z.literal("faster-whisper"),
  model: z.string(),
  elapsedMs: z.number().int().nonnegative(),
  peakMemoryKiB: z.number().int().positive(),
  segments: z.array(segmentSchema),
});

export function pythonExecutable() {
  return (
    process.env.CONTENT_PRODUCER_PYTHON ||
    fileURLToPath(new URL("../.venv/bin/python", import.meta.url))
  );
}

export async function ingest(
  campaignFile: string,
  brandFile: string,
  assetId: string,
  model?: string,
) {
  const { campaign, campaignRoot } = await loadProject(campaignFile, brandFile);
  const asset = campaign.assets.find((value) => value.id === assetId);
  if (!asset) throw new Error(`Recurso desconocido: ${assetId}`);

  const path = await inputFile(campaignRoot, asset.path);
  const source = await probeMedia(path);
  const video = source.streams.some((stream) => stream.codec_type === "video");
  const audio = source.streams.some((stream) => stream.codec_type === "audio");
  if ((!video && !audio) || asset.kind === "image") {
    throw new Error("La ingesta multimedia requiere una grabación con video o audio");
  }

  const writeJson = (dir: string, file: string, value: unknown) =>
    writeFile(join(dir, file), JSON.stringify(value, null, 2) + "\n");

  return writeRevision(
    campaignRoot,
    ["work", "ingest", assetId],
    model ? "transcript" : "media",
    async (dir) => {
      let proxy = null;
      if (video) {
        await ffmpeg([
          "-i",
          path,
          "-map",
          "0:v:0",
          "-map",
          "0:a:0?",
          "-vf",
          "fps=30,scale=trunc(min(720\\,iw)/2)*2:-2",
          "-c:v",
          "libx264",
          "-preset",
          "fast",
          "-crf",
          "20",
          "-pix_fmt",
          "yuv420p",
          "-c:a",
          "aac",
          "-movflags",
          "+faststart",
          join(dir, "proxy.mp4"),
        ]);
        proxy = await probeMedia(join(dir, "proxy.mp4"));
      }
      if (audio) {
        await ffmpeg([
          "-i",
          path,
          "-map",
          "0:a:0",
          "-vn",
          "-ac",
          "1",
          "-ar",
          "16000",
          "-c:a",
          "pcm_s16le",
          join(dir, "audio.wav"),
        ]);
      }

      let transcription = model ? "sin-pista-de-audio" : "no-solicitada";
      if (model && audio) {
        const script = fileURLToPath(new URL("../scripts/transcribe.py", import.meta.url));
        const language = campaign.brief.language.toLowerCase().split(/[-_]/)[0];
        const result = await runTool(pythonExecutable(), [
          script,
          join(dir, "audio.wav"),
          model,
          language,
        ]);
        const transcript = transcriptSchema.parse(JSON.parse(result));
        if (
          transcript.segments.some(
            (segment, index) => index > 0 && segment.startMs < transcript.segments[index - 1].endMs,
          )
        )
          throw new Error("La transcripción contiene segmentos solapados");
        await writeJson(dir, "transcript.json", transcript);
        await writeFile(join(dir, "subtitles.srt"), srt(transcript.segments));
        transcription = transcript.segments.length ? "generada" : "sin-voz-detectada";
      }
      await writeJson(dir, "probe.json", { asset: asset.path, source, proxy, transcription });
    },
  );
}
