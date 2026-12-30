import { readFile, realpath, stat } from "node:fs/promises";
import { dirname, isAbsolute, relative, resolve, sep } from "node:path";
import { z } from "zod";

const text = z.string().trim().min(1);
const id = z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
const localPath = z.string().refine(
  (value) =>
    // oxlint-disable-next-line no-control-regex -- las rutas no admiten caracteres de control
    !/[\\:\u0000-\u001f]/.test(value) &&
    value.split("/").every((segment) => segment && segment !== "." && segment !== ".."),
  "Usa una ruta local relativa con / y sin segmentos . o ..",
);
const hexColor = z.string().regex(/^#[0-9a-f]{6}$/i);
const httpUrl = z.url({ protocol: /^https?$/ });

export const brandSchema = z.strictObject({
  version: z.literal(1),
  id,
  name: text,
  palette: z.strictObject({
    background: hexColor,
    foreground: hexColor,
    accent: hexColor,
  }),
  tone: text,
  logos: z.array(localPath).default([]),
  fonts: z
    .array(
      z.strictObject({
        family: text,
        file: localPath.optional(),
        license: text,
      }),
    )
    .default([]),
  principles: z.array(text).default([]),
});

const outputSchema = z.strictObject({
  id,
  platform: z.enum(["instagram", "facebook", "tiktok", "youtube"]),
  placement: text,
  kind: z.enum(["post", "carousel", "cover", "video"]),
  width: z.number().int().positive().max(4096),
  height: z.number().int().positive().max(4096),
  copy: text,
  verified: z
    .strictObject({
      url: httpUrl,
      on: z.iso.date(),
      maxDurationMs: z.number().int().positive().optional(),
    })
    .optional(),
});

const approvalSchema = z.strictObject({
  revision: id,
  on: z.iso.date(),
});

export const campaignSchema = z
  .strictObject({
    version: z.literal(1),
    id,
    brand: id,
    brief: z.strictObject({
      objective: text,
      audience: text,
      market: text,
      language: text,
      feature: text,
      cta: text,
      destination: httpUrl,
    }),
    assets: z
      .array(
        z.strictObject({
          id,
          path: localPath,
          kind: z.enum(["image", "camera", "voice", "screen", "music"]),
          rights: text,
          packageCopy: z.boolean().default(false),
        }),
      )
      .default([]),
    outputs: z.array(outputSchema).min(1),
    direction: z
      .strictObject({
        revision: id,
        file: localPath,
        evidence: z.array(httpUrl),
        approval: approvalSchema.optional(),
      })
      .optional(),
    preview: z
      .strictObject({
        revision: id,
        directionRevision: id,
        approval: approvalSchema.optional(),
      })
      .optional(),
  })
  .superRefine((value, ctx) => {
    for (const field of ["assets", "outputs"] as const) {
      const seen = new Set<string>();
      for (const [index, item] of value[field].entries()) {
        if (seen.has(item.id)) {
          ctx.addIssue({ code: "custom", path: [field, index, "id"], message: "ID duplicado" });
        }
        seen.add(item.id);
      }
    }
    for (const field of ["direction", "preview"] as const) {
      const revision = value[field];
      if (revision?.approval && revision.approval.revision !== revision.revision) {
        ctx.addIssue({
          code: "custom",
          path: [field, "approval", "revision"],
          message: "La aprobación corresponde a otra revisión",
        });
      }
    }
    if (
      value.preview &&
      (!value.direction?.approval || value.preview.directionRevision !== value.direction.revision)
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["preview", "directionRevision"],
        message: "La previsualización requiere la dirección vigente aprobada",
      });
    }
  });

export type Campaign = z.infer<typeof campaignSchema>;
export type Brand = z.infer<typeof brandSchema>;

async function parseFile<T>(file: string, schema: z.ZodType<T>): Promise<T> {
  try {
    return schema.parse(JSON.parse(await readFile(file, "utf8")));
  } catch (error) {
    const details =
      error instanceof z.ZodError
        ? error.issues
            .map((issue) => `${issue.path.join(".") || "archivo"}: ${issue.message}`)
            .join("\n")
        : error instanceof Error
          ? error.message
          : String(error);
    throw new Error(`${file}\n${details}`, { cause: error });
  }
}

function isWithin(root: string, file: string) {
  const path = relative(root, file);
  return Boolean(path) && path !== ".." && !path.startsWith(`..${sep}`) && !isAbsolute(path);
}

export async function inputFile(root: string, path: string): Promise<string> {
  const safePath = localPath.parse(path);
  const canonicalRoot = await realpath(root);
  const file = await realpath(resolve(canonicalRoot, safePath));
  if (!isWithin(canonicalRoot, file) || !(await stat(file)).isFile()) {
    throw new Error(`Referencia fuera de su carpeta o distinta de un archivo: ${safePath}`);
  }
  return file;
}

export async function loadProject(campaignFile: string, brandFile: string) {
  const [campaignPath, brandPath] = await Promise.all([
    realpath(campaignFile),
    realpath(brandFile),
  ]);
  const [campaign, brand] = await Promise.all([
    parseFile(campaignPath, campaignSchema),
    parseFile(brandPath, brandSchema),
  ]);
  if (campaign.brand !== brand.id) {
    throw new Error(`La campaña requiere la marca "${campaign.brand}" y se recibió "${brand.id}"`);
  }
  const campaignRoot = dirname(campaignPath);
  const brandRoot = dirname(brandPath);
  for (const asset of campaign.assets) {
    if (!asset.path.startsWith("sources/")) {
      throw new Error(`El original debe estar en sources/: ${asset.path}`);
    }
    const file = await inputFile(campaignRoot, asset.path);
    if (!isWithin(resolve(campaignRoot, "sources"), file)) {
      throw new Error(`El original apunta fuera de sources/: ${asset.path}`);
    }
  }
  if (campaign.direction) {
    await inputFile(campaignRoot, campaign.direction.file);
  }
  for (const path of brand.logos) {
    await inputFile(brandRoot, path);
  }
  for (const font of brand.fonts) {
    if (font.file) {
      await inputFile(brandRoot, font.file);
    }
  }
  return { campaign, brand, campaignRoot, brandRoot };
}
