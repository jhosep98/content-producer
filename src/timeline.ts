import { z } from "zod";
import { segmentSchema } from "./media.ts";

export const fps = 30;
export const frameAt = (milliseconds: number) => Math.round((milliseconds * fps) / 1000);
export const millisecondsAt = (frame: number) => Math.round((frame * 1000) / fps);

const id = z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
const milliseconds = z.number().int().nonnegative();
const percent = z.number().min(0).max(100);
const gain = z.number().min(0).max(1);
const shortText = z.string().trim().min(1).max(96);

const sceneSchema = z
  .strictObject({
    video: id,
    sourceInMs: milliseconds,
    sourceOutMs: milliseconds,
    fit: z.enum(["contain", "cover"]).default("contain"),
    focusX: percent.default(50),
    focusY: percent.default(50),
    zone: z.enum(["full", "center"]).default("full"),
    label: shortText.optional(),
    sound: z.enum(["source", "mute"]).default("source"),
    narration: z.strictObject({ asset: id, inMs: milliseconds, gain: gain.default(1) }).optional(),
    captions: z.array(segmentSchema).default([]),
  })
  .superRefine((scene, ctx) => {
    if (frameAt(scene.sourceInMs) >= frameAt(scene.sourceOutMs)) {
      ctx.addIssue({
        code: "custom",
        path: ["sourceOutMs"],
        message: "El corte debe producir al menos un cuadro",
      });
    }
    if (
      scene.captions.some(
        (caption, index) => index > 0 && caption.startMs < scene.captions[index - 1].endMs,
      )
    )
      ctx.addIssue({
        code: "custom",
        path: ["captions"],
        message: "Ordena los subtítulos sin solapamiento",
      });
  });

export const videoPlanSchema = z.strictObject({
  version: z.literal(1),
  variants: z.record(
    id,
    z.strictObject({
      title: shortText.optional(),
      closing: shortText.optional(),
      safeTop: z.number().min(0).max(25).default(10),
      safeBottom: z.number().min(0).max(32).default(18),
      safeSide: z.number().min(0).max(25).default(10),
      burntCaptions: z.boolean().default(true),
      scenes: z.array(sceneSchema).min(1),
      music: z.strictObject({ asset: id, gain: gain.default(0.15) }).optional(),
    }),
  ),
});

export type VideoVariant = z.infer<typeof videoPlanSchema>["variants"][string];
type Scene = VideoVariant["scenes"][number];

export function placeScene(scene: Scene, from: number) {
  const trimBefore = frameAt(scene.sourceInMs);
  const duration = frameAt(scene.sourceOutMs) - trimBefore;
  const audioStart = scene.narration ? frameAt(scene.narration.inMs) : trimBefore;
  const captions = scene.captions.flatMap((caption) => {
    const clipStart = Math.max(0, frameAt(caption.startMs) - audioStart);
    const clipEnd = Math.min(duration, frameAt(caption.endMs) - audioStart);
    return clipEnd > clipStart
      ? [{ from: from + clipStart, until: from + clipEnd, text: caption.text }]
      : [];
  });
  return { from, duration, trimBefore, audioStart, captions };
}

export type CompositionProps = {
  width: number;
  height: number;
  duration: number;
  palette: { background: string; foreground: string; accent: string };
  logo?: string;
  font?: string;
  title?: string;
  closing?: string;
  safeTop: number;
  safeBottom: number;
  safeSide: number;
  burntCaptions: boolean;
  scenes: Array<{
    from: number;
    duration: number;
    trimBefore: number;
    video: string;
    muted: boolean;
    fit: "contain" | "cover";
    focusX: number;
    focusY: number;
    zone: "full" | "center";
    label?: string;
    narration?: { file: string; trimBefore: number; gain: number };
    captions: Array<{ from: number; until: number; text: string }>;
  }>;
  music?: { file: string; gain: number };
};
