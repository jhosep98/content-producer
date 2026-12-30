import { createHash } from "node:crypto";
import { copyFile, mkdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import { extname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { bundle } from "@remotion/bundler";
import { openBrowser, renderMedia, selectComposition } from "@remotion/renderer";
import { chromium } from "playwright";
import { z } from "zod";
import { inputFile, loadProject } from "./contracts.ts";
import type { Campaign } from "./contracts.ts";
import { ffmpeg, fileHash, probeMedia, runTool, srt } from "./media.ts";
import { approvedRevision, writeRevision } from "./revisions.ts";
import type { RenderMode } from "./revisions.ts";
import { fps, millisecondsAt, placeScene, videoPlanSchema } from "./timeline.ts";
import type { CompositionProps } from "./timeline.ts";

const qualitySchema = z.strictObject({
  version: z.literal(1),
  planHash: z.string(),
  videos: z.array(
    z.strictObject({
      id: z.string(),
      platform: z.string(),
      placement: z.string(),
      copy: z.string(),
      video: z.string(),
      subtitles: z.string(),
      width: z.number(),
      height: z.number(),
      durationMs: z.number(),
      audio: z.boolean(),
      peakDbfs: z.number().nullable(),
      sha256: z.string(),
      subtitlesSha256: z.string(),
      bytes: z.number(),
      renderMs: z.number(),
    }),
  ),
});

type Quality = z.infer<typeof qualitySchema>;
type Output = Campaign["outputs"][number];

async function inspectVideo(file: string, output: Output, durationMs: number, withAudio: boolean) {
  const info = await probeMedia(file);
  const video = info.streams.find((stream) => stream.codec_type === "video");
  const audio = info.streams.find((stream) => stream.codec_type === "audio");
  const measured = Math.round(Number(info.format.duration) * 1000);
  if (
    video?.codec_name !== "h264" ||
    video.width !== output.width ||
    video.height !== output.height ||
    video.avg_frame_rate !== `${fps}/1` ||
    !info.format.format_name.split(",").includes("mp4") ||
    !Number.isFinite(measured) ||
    Math.abs(measured - durationMs) > 50 ||
    (withAudio ? audio?.codec_name !== "aac" : Boolean(audio))
  ) {
    throw new Error(`Exportación fuera del perfil ${output.id}`);
  }
  await ffmpeg(["-xerror", "-i", file, "-f", "null", "-"]);
  if (!audio) return null;
  const levels = await runTool(
    "ffmpeg",
    [
      "-hide_banner",
      "-nostdin",
      "-nostats",
      "-i",
      file,
      "-vn",
      "-af",
      "volumedetect",
      "-f",
      "null",
      "-",
    ],
    { output: "stderr" },
  );
  const peak = levels.match(/max_volume:\s*(-?\d+(?:\.\d+)?) dB/);
  if (!peak) throw new Error(`No se pudo medir el nivel de audio de ${output.id}`);
  return Number(peak[1]);
}

export async function video(campaignFile: string, brandFile: string, mode: RenderMode) {
  const { campaign, brand, campaignRoot, brandRoot } = await loadProject(campaignFile, brandFile);
  const revision = approvedRevision(campaign, mode);
  const planPath = await inputFile(campaignRoot, "project/video.json");
  const plan = videoPlanSchema.parse(JSON.parse(await readFile(planPath, "utf8")));
  const outputs = campaign.outputs.filter(({ kind }) => kind === "video");
  if (!outputs.length) throw new Error("La campaña carece de perfiles de video");
  for (const output of outputs) {
    if (!Object.hasOwn(plan.variants, output.id)) throw new Error(`Falta la variante ${output.id}`);
    if (output.width % 2 || output.height % 2)
      throw new Error(`H.264 requiere dimensiones pares: ${output.id}`);
  }
  for (const id of Object.keys(plan.variants)) {
    if (!outputs.some((output) => output.id === id))
      throw new Error(`Perfil de video desconocido: ${id}`);
  }

  const entries = new Map<string, { path: string; info: Awaited<ReturnType<typeof probeMedia>> }>();
  const usedAssets = new Set(
    Object.values(plan.variants).flatMap((variant) => [
      ...variant.scenes.flatMap((scene) =>
        scene.narration ? [scene.video, scene.narration.asset] : [scene.video],
      ),
      ...(variant.music ? [variant.music.asset] : []),
    ]),
  );
  for (const id of usedAssets) {
    const asset = campaign.assets.find((item) => item.id === id);
    if (!asset || asset.kind === "image") throw new Error(`Grabación desconocida: ${id}`);
    const path = await inputFile(campaignRoot, asset.path);
    entries.set(id, { path, info: await probeMedia(path) });
  }

  const logo = brand.logos[0] ? await inputFile(brandRoot, brand.logos[0]) : undefined;
  const brandFont = brand.fonts.find((font) => font.file)?.file;
  const font = brandFont ? await inputFile(brandRoot, brandFont) : undefined;
  const planHash = createHash("sha256")
    .update(
      JSON.stringify({
        plan,
        outputs,
        brand,
        sources: await Promise.all([...entries.values()].map(({ path }) => fileHash(path))),
        logo: logo && (await fileHash(logo)),
        font: font && (await fileHash(font)),
      }),
    )
    .digest("hex");

  return writeRevision(
    campaignRoot,
    [mode === "preview" ? "previews" : "deliveries", revision],
    "video",
    async (directory) => {
      const report: Quality = { version: 1, planHash, videos: [] };
      if (mode === "final") {
        const source = join("previews", revision, "video");
        const metadata = await inputFile(campaignRoot, join(source, "quality.json"));
        const approval = qualitySchema.parse(JSON.parse(await readFile(metadata, "utf8")));
        if (approval.planHash !== planHash || approval.videos.length !== outputs.length) {
          throw new Error(
            "La línea de tiempo, los recursos o los perfiles cambiaron después de la revisión",
          );
        }
        for (const output of outputs) {
          const row = approval.videos.find((item) => item.id === output.id);
          if (!row || row.video !== `${output.id}.mp4` || row.subtitles !== `${output.id}.srt`) {
            throw new Error(`La revisión carece de entregables para ${output.id}`);
          }
          const video = await inputFile(campaignRoot, join(source, row.video));
          const subtitles = await inputFile(campaignRoot, join(source, row.subtitles));
          if (
            (await fileHash(video)) !== row.sha256 ||
            (await fileHash(subtitles)) !== row.subtitlesSha256
          ) {
            throw new Error(`Los archivos de ${output.id} cambiaron después de la revisión`);
          }
          const peakDbfs = await inspectVideo(video, output, row.durationMs, row.audio);
          await copyFile(video, join(directory, row.video));
          await copyFile(subtitles, join(directory, row.subtitles));
          report.videos.push({ ...row, peakDbfs });
        }
      } else {
        const scratch = join(directory, "render");
        const publicDir = join(scratch, "media");
        await mkdir(publicDir, { recursive: true });
        const videoNames = new Map<string, string>();
        const audioNames = new Map<string, string>();

        async function prepare(id: string, type: "audio" | "video", requiredEndMs: number) {
          const { path, info } = entries.get(id)!;
          const stream = info.streams.find((stream) => stream.codec_type === type);
          const durationMs = Number(stream?.duration ?? info.format.duration) * 1000;
          if (!stream || !Number.isFinite(durationMs) || requiredEndMs > durationMs + 1) {
            throw new Error(`El corte de ${id} excede su pista de ${type} o esa pista no existe`);
          }
          const names = type === "video" ? videoNames : audioNames;
          if (names.has(id)) return names.get(id)!;
          const name = type === "video" ? `${id}-source.mp4` : `${id}-audio.wav`;
          const args =
            type === "video"
              ? [
                  "-map",
                  "0:v:0",
                  "-map",
                  "0:a:0?",
                  "-vf",
                  "fps=30,scale=trunc(iw/2)*2:trunc(ih/2)*2",
                  "-c:v",
                  "libx264",
                  "-crf",
                  "18",
                  "-preset",
                  "fast",
                  "-pix_fmt",
                  "yuv420p",
                  "-c:a",
                  "aac",
                  "-movflags",
                  "+faststart",
                ]
              : ["-map", "0:a:0", "-vn", "-ac", "2", "-ar", "48000", "-c:a", "pcm_s16le"];
          await ffmpeg(["-i", path, ...args, join(publicDir, name)]);
          names.set(id, name);
          return name;
        }

        const logoName = logo && `brand-logo${extname(logo)}`;
        const fontName = font && `brand-font${extname(font)}`;
        if (logo && logoName) await copyFile(logo, join(publicDir, logoName));
        if (font && fontName) await copyFile(font, join(publicDir, fontName));

        const jobs: Array<{ output: Output; input: CompositionProps; audio: boolean }> = [];
        for (const output of outputs) {
          const { scenes, music, ...variant } = plan.variants[output.id];
          const input: CompositionProps = {
            ...variant,
            width: output.width,
            height: output.height,
            duration: 0,
            palette: brand.palette,
            logo: logoName,
            font: fontName,
            scenes: [],
          };
          let withAudio = Boolean(music);
          for (const scene of scenes) {
            const placed = placeScene(scene, input.duration);
            const video = await prepare(
              scene.video,
              "video",
              millisecondsAt(placed.trimBefore + placed.duration),
            );
            const muted =
              scene.sound === "mute" ||
              !entries
                .get(scene.video)!
                .info.streams.some(({ codec_type }) => codec_type === "audio");
            const narration = scene.narration && {
              file: await prepare(
                scene.narration.asset,
                "audio",
                millisecondsAt(placed.audioStart + placed.duration),
              ),
              trimBefore: placed.audioStart,
              gain: scene.narration.gain,
            };
            input.scenes.push({
              ...placed,
              video,
              muted,
              narration,
              fit: scene.fit,
              zone: scene.zone,
              label: scene.label,
              focusX: scene.focusX,
              focusY: scene.focusY,
            });
            input.duration += placed.duration;
            withAudio ||= !muted || Boolean(narration);
          }
          if (
            output.verified?.maxDurationMs &&
            millisecondsAt(input.duration) > output.verified.maxDurationMs
          ) {
            throw new Error(`La variante ${output.id} supera la duración del perfil`);
          }
          if (music)
            input.music = { file: await prepare(music.asset, "audio", 0), gain: music.gain };
          jobs.push({ output, input, audio: withAudio });
        }

        const serveUrl = await bundle({
          entryPoint: fileURLToPath(new URL("./composition.tsx", import.meta.url)),
          publicDir,
          outDir: join(scratch, "bundle"),
          enableCaching: false,
        });
        const browser = await openBrowser("chrome", {
          browserExecutable: chromium.executablePath(),
        });
        try {
          for (const { output, input, audio } of jobs) {
            const started = performance.now();
            const composition = await selectComposition({
              serveUrl,
              id: "campaign",
              inputProps: input,
              puppeteerInstance: browser,
            });
            const video = `${output.id}.mp4`;
            const subtitles = `${output.id}.srt`;
            const file = join(directory, video);
            await renderMedia({
              serveUrl,
              composition,
              inputProps: input,
              puppeteerInstance: browser,
              outputLocation: file,
              codec: "h264",
              audioCodec: "aac",
              pixelFormat: "yuv420p",
              muted: !audio,
              concurrency: 2,
              logLevel: "error",
            });
            const durationMs = millisecondsAt(input.duration);
            const peakDbfs = await inspectVideo(file, output, durationMs, audio);
            const captions = input.scenes.flatMap((scene) =>
              scene.captions.map((caption) => ({
                text: caption.text,
                startMs: millisecondsAt(caption.from),
                endMs: millisecondsAt(caption.until),
              })),
            );
            const subtitlePath = join(directory, subtitles);
            await writeFile(subtitlePath, srt(captions));
            report.videos.push({
              id: output.id,
              platform: output.platform,
              placement: output.placement,
              copy: output.copy,
              video,
              subtitles,
              width: output.width,
              height: output.height,
              durationMs,
              audio,
              peakDbfs,
              sha256: await fileHash(file),
              subtitlesSha256: await fileHash(subtitlePath),
              bytes: (await stat(file)).size,
              renderMs: Math.round(performance.now() - started),
            });
          }
        } finally {
          await browser.close({ silent: true });
        }
        await rm(scratch, { recursive: true, force: true });
      }
      await writeFile(join(directory, "quality.json"), JSON.stringify(report, null, 2) + "\n");
    },
  );
}
