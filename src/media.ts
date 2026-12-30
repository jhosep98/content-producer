import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import { promisify } from "node:util";
import { z } from "zod";

const execute = promisify(execFile);

export async function fileHash(path: string) {
  const checksum = createHash("sha256");
  for await (const chunk of createReadStream(path)) checksum.update(chunk);
  return checksum.digest("hex");
}

export async function runTool(
  command: string,
  args: string[],
  options: { timeout?: number; output?: "stdout" | "stderr" } = {},
) {
  try {
    const result = await execute(command, args, {
      maxBuffer: 8 * 1024 * 1024,
      timeout: options.timeout ?? 15 * 60_000,
    });
    return result[options.output ?? "stdout"];
  } catch (error) {
    const detail = error as Error & { stderr?: string };
    throw new Error(`${command}: ${detail.stderr?.trim() || detail.message}`, { cause: error });
  }
}

const mediaSchema = z.object({
  streams: z.array(
    z.looseObject({
      index: z.number().int(),
      codec_type: z.string(),
      codec_name: z.string().optional(),
      width: z.number().int().optional(),
      height: z.number().int().optional(),
      avg_frame_rate: z.string().optional(),
      r_frame_rate: z.string().optional(),
      start_time: z.string().optional(),
    }),
  ),
  format: z.looseObject({
    duration: z.string().optional(),
    format_name: z.string(),
  }),
});

export async function probeMedia(file: string) {
  if (!(await stat(file)).isFile()) throw new Error(`Medio inválido: ${file}`);
  return mediaSchema.parse(
    JSON.parse(
      await runTool("ffprobe", [
        "-v",
        "error",
        "-show_streams",
        "-show_format",
        "-of",
        "json",
        file,
      ]),
    ),
  );
}

export async function ffmpeg(args: string[]) {
  await runTool("ffmpeg", ["-hide_banner", "-nostdin", "-loglevel", "error", "-n", ...args]);
}

export const segmentSchema = z
  .strictObject({
    startMs: z.number().int().nonnegative(),
    endMs: z.number().int().positive(),
    text: z.string().trim().min(1),
  })
  .refine(({ startMs, endMs }) => startMs < endMs, "El segmento debe tener duración positiva");

export type Segment = z.infer<typeof segmentSchema>;

export function srt(segments: Segment[]) {
  function timestamp(milliseconds: number) {
    const ms = milliseconds % 1000;
    const seconds = Math.floor(milliseconds / 1000);
    return (
      [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60]
        .map((part) => String(part).padStart(2, "0"))
        .join(":") +
      "," +
      String(ms).padStart(3, "0")
    );
  }
  return segments
    .map(
      (segment, index) =>
        `${index + 1}\n${timestamp(segment.startMs)} --> ${timestamp(segment.endMs)}\n${segment.text}\n\n`,
    )
    .join("");
}
