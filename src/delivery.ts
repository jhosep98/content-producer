import { copyFile, readFile, readdir, realpath, writeFile } from "node:fs/promises";
import { basename, dirname, join } from "node:path";
import { z } from "zod";
import { inputFile, loadProject } from "./contracts.ts";
import { fileHash } from "./media.ts";
import { approvedRevision, ensureDirectory, writeRevision } from "./revisions.ts";

async function copyContained(source: string, file: string, target: string) {
  const from = await inputFile(source, file);
  const folders = dirname(file) === "." ? [] : dirname(file).split("/");
  await ensureDirectory(target, folders);
  await copyFile(from, join(target, file));
}

async function copyProject(source: string, target: string, folder: string) {
  if ((await realpath(join(source, folder))) !== join(source, folder)) {
    throw new Error(`La carpeta editable apunta a otro directorio: ${folder}`);
  }
  const files = await readdir(join(source, folder), { withFileTypes: true });
  for (const entry of files) {
    const path = join(folder, entry.name);
    if (entry.isDirectory()) await copyProject(source, target, path);
    else if (entry.isFile()) await copyContained(source, path, target);
    else throw new Error(`La carpeta editable contiene una entrada no regular: ${path}`);
  }
}

export async function packageDelivery(campaignFile: string, brandFile: string) {
  const { campaign, brand, campaignRoot, brandRoot } = await loadProject(campaignFile, brandFile);
  const revision = approvedRevision(campaign, "final");
  const root = join("deliveries", revision);
  const kinds = [
    ...new Set(campaign.outputs.map(({ kind }) => (kind === "video" ? "video" : "stills"))),
  ];

  async function readReport(kind: string) {
    const path = await inputFile(campaignRoot, join(root, kind, "quality.json"));
    return JSON.parse(await readFile(path, "utf8")) as unknown;
  }

  async function verifyArtifact(kind: string, filename: string, sha256: string) {
    const file = await inputFile(campaignRoot, join(root, kind, filename));
    if ((await fileHash(file)) !== sha256) throw new Error(`El archivo final cambió: ${filename}`);
  }
  if (kinds.includes("video")) {
    const { videos } = z
      .object({
        videos: z.array(
          z.object({
            id: z.string(),
            copy: z.string(),
            sha256: z.string(),
            subtitlesSha256: z.string(),
          }),
        ),
      })
      .parse(await readReport("video"));
    for (const output of campaign.outputs.filter((output) => output.kind === "video")) {
      const row = videos.find((item) => item.id === output.id && item.copy === output.copy);
      if (!row) throw new Error(`Falta el informe de ${output.id} para el texto vigente`);
      await verifyArtifact("video", `${output.id}.mp4`, row.sha256);
      await verifyArtifact("video", `${output.id}.srt`, row.subtitlesSha256);
    }
  }
  if (kinds.includes("stills")) {
    const images = z
      .array(
        z.object({
          profile: z.string(),
          file: z.string(),
          copy: z.string(),
          sha256: z.string(),
        }),
      )
      .parse(await readReport("stills"));
    await inputFile(campaignRoot, join(root, "stills", "review.html"));
    for (const output of campaign.outputs.filter((output) => output.kind !== "video")) {
      const rows = images.filter(
        (image) => image.profile === output.id && image.copy === output.copy,
      );
      if (output.kind === "carousel" ? rows.length < 2 : rows.length !== 1) {
        throw new Error(`Falta el informe de ${output.id} para el texto vigente`);
      }
      for (const [index, row] of rows.entries()) {
        const filename = `${output.id}-${String(index + 1).padStart(2, "0")}.png`;
        if (row.file !== filename) throw new Error(`Orden de láminas inválido: ${output.id}`);
        await verifyArtifact("stills", filename, row.sha256);
      }
    }
  }

  return writeRevision(campaignRoot, ["deliveries", revision], "editable", async (dir) => {
    const localCampaign = await ensureDirectory(dir, ["campaign"]);
    const localBrand = await ensureDirectory(dir, ["brand"]);
    const campaignName = basename(await realpath(campaignFile));
    const brandName = basename(await realpath(brandFile));
    await copyContained(campaignRoot, campaignName, localCampaign);
    await copyContained(brandRoot, brandName, localBrand);
    await copyContained(campaignRoot, campaign.direction!.file, localCampaign);
    await copyProject(campaignRoot, localCampaign, "project");
    const allowedAssets = campaign.assets.filter((asset) => asset.packageCopy);
    const excludedAssets = campaign.assets.filter((asset) => !asset.packageCopy);
    for (const asset of allowedAssets) {
      await copyContained(campaignRoot, asset.path, localCampaign);
    }
    const brandFiles = [
      ...new Set([
        ...brand.logos,
        ...brand.fonts.flatMap((font) => (font.file ? [font.file] : [])),
      ]),
    ];
    for (const file of brandFiles) {
      await copyContained(brandRoot, file, localBrand);
    }

    const destinations = campaign.outputs
      .map((output) =>
        [
          `## ${output.id}`,
          "",
          `Destino · ${output.platform} / ${output.placement}`,
          "",
          output.copy,
          "",
          output.kind === "video"
            ? `[MP4](../video/${output.id}.mp4) · [SRT](../video/${output.id}.srt)`
            : "[Vista de piezas](../stills/review.html)",
          "",
          output.verified
            ? `Especificación consultada el ${output.verified.on}. [Fuente](${output.verified.url})`
            : "Especificación del destino pendiente de confirmación.",
          "",
        ].join("\n"),
      )
      .join("\n");
    await writeFile(
      join(dir, "delivery.md"),
      [
        `# Entrega ${campaign.id} · ${revision}`,
        "",
        ...kinds.map((kind) => `- [Validación técnica de ${kind}](../${kind}/quality.json)`),
        "",
        "El proyecto y los manifiestos editables se encuentran en campaign/ y brand/. El motor se ejecuta desde content-producer con el lockfile de la versión usada. Para generar una nueva previsualización, asigna una revisión nueva y valida las rutas de los archivos autorizados.",
        "",
        `- Campaña · campaign/${campaignName}`,
        `- Marca · brand/${brandName}`,
        ...(excludedAssets.length
          ? [
              "",
              "Recursos de origen que se recuperan desde la carpeta de trabajo autorizada",
              "",
              ...excludedAssets.map((asset) => `- ${asset.path}`),
            ]
          : []),
        "",
        destinations,
      ].join("\n"),
    );
  });
}
