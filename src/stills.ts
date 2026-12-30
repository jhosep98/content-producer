import { copyFile, readFile, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { extname, join } from "node:path";
import { chromium } from "playwright";
import { z } from "zod";
import { inputFile, loadProject } from "./contracts.ts";
import { approvedRevision, writeRevision } from "./revisions.ts";
import type { RenderMode } from "./revisions.ts";

const origin = "https://content-producer.invalid";
const mime: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".svg": "image/svg+xml",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
  ".ttf": "font/ttf",
};
const planSchema = z.strictObject({
  version: z.literal(1),
  pieces: z.record(z.string(), z.array(z.string().endsWith(".html")).min(1)),
});

const checksum = (buffer: Buffer) => createHash("sha256").update(buffer).digest("hex");
const reportSchema = z.array(
  z.strictObject({
    profile: z.string(),
    file: z.string(),
    width: z.number(),
    height: z.number(),
    copy: z.string(),
    sha256: z.string(),
  }),
);
const inputsSchema = z.strictObject({
  plan: z.string(),
  files: z.array(
    z.strictObject({
      scope: z.enum(["campaign", "brand"]),
      path: z.string(),
      sha256: z.string(),
    }),
  ),
});

function checkPng(buffer: Buffer, width: number, height: number) {
  if (
    buffer.length < 24 ||
    !buffer.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])) ||
    buffer.readUInt32BE(16) !== width ||
    buffer.readUInt32BE(20) !== height
  )
    throw new Error(`PNG inválido o de dimensiones distintas a ${width} × ${height}`);
  return checksum(buffer);
}

export async function stills(campaignFile: string, brandFile: string, mode: RenderMode) {
  const { campaign, brand, campaignRoot, brandRoot } = await loadProject(campaignFile, brandFile);
  const revision = approvedRevision(campaign, mode);
  const planPath = await inputFile(campaignRoot, "project/stills.json");
  const { pieces } = planSchema.parse(JSON.parse(await readFile(planPath, "utf8")));
  const outputs = campaign.outputs.filter((output) => output.kind !== "video");
  if (!outputs.length) throw new Error("La campaña carece de perfiles de imagen");
  for (const output of outputs) {
    const slides = pieces[output.id];
    if (!slides || (output.kind === "carousel" ? slides.length < 2 : slides.length !== 1)) {
      throw new Error(`Cantidad de láminas inválida para ${output.id}`);
    }
    for (const slide of slides) {
      if (!slide.startsWith("project/"))
        throw new Error(`Guarda el HTML editable en project/: ${slide}`);
      await inputFile(campaignRoot, slide);
    }
  }
  for (const id of Object.keys(pieces)) {
    if (!outputs.some((output) => output.id === id))
      throw new Error(`Perfil de imagen desconocido: ${id}`);
  }

  const frames = outputs.flatMap((output) =>
    pieces[output.id].map((slide, index) => ({
      profile: output.id,
      slide,
      file: `${output.id}-${String(index + 1).padStart(2, "0")}.png`,
      width: output.width,
      height: output.height,
      copy: output.copy,
    })),
  );
  const planHash = checksum(Buffer.from(JSON.stringify({ pieces, outputs, brand })));
  const brandStyle = Buffer.from(`<style>:root {
    --brand-background: ${brand.palette.background};
    --brand-foreground: ${brand.palette.foreground};
    --brand-accent: ${brand.palette.accent};
  }</style>`);

  return writeRevision(
    campaignRoot,
    [mode === "preview" ? "previews" : "deliveries", revision],
    "stills",
    async (directory) => {
      const report: z.infer<typeof reportSchema> = [];
      const inputs: z.infer<typeof inputsSchema> = { plan: planHash, files: [] };
      if (mode === "final") {
        const source = join("previews", revision, "stills");
        const reportPath = await inputFile(campaignRoot, join(source, "quality.json"));
        const approved = reportSchema.parse(JSON.parse(await readFile(reportPath, "utf8")));
        const snapshotPath = await inputFile(campaignRoot, join(source, "inputs.json"));
        const snapshot = inputsSchema.parse(JSON.parse(await readFile(snapshotPath, "utf8")));
        if (approved.length !== frames.length || snapshot.plan !== planHash) {
          throw new Error("El plan, sus perfiles o la marca cambiaron después de la revisión");
        }
        for (const entry of snapshot.files) {
          const root = entry.scope === "brand" ? brandRoot : campaignRoot;
          const path = await inputFile(root, entry.path);
          if (checksum(await readFile(path)) !== entry.sha256) {
            throw new Error(`El recurso cambió después de la revisión: ${entry.path}`);
          }
        }
        inputs.files = snapshot.files;
        for (const frame of frames) {
          const file = await inputFile(campaignRoot, join(source, frame.file));
          const sha256 = checkPng(await readFile(file), frame.width, frame.height);
          const { slide: _slide, ...row } = frame;
          const entry = approved.find((item) => item.file === frame.file);
          if (
            !entry ||
            entry.sha256 !== sha256 ||
            entry.profile !== row.profile ||
            entry.copy !== row.copy
          ) {
            throw new Error(`La pieza cambió después de la revisión: ${frame.file}`);
          }
          await copyFile(file, join(directory, frame.file));
          report.push({ ...row, sha256 });
        }
      } else {
        const browser = await chromium.launch({ args: ["--disable-dev-shm-usage"] });
        try {
          const context = await browser.newContext({
            javaScriptEnabled: false,
            serviceWorkers: "block",
          });
          const failures: string[] = [];
          const resources = new Map<string, (typeof inputs.files)[number]>();
          await context.route("**/*", async (route) => {
            try {
              const url = new URL(route.request().url());
              if (url.origin !== origin) throw new Error("recurso externo");
              const [, scope, ...segments] = decodeURIComponent(url.pathname).split("/");
              if (scope !== "campaign" && scope !== "brand") throw new Error("origen inválido");
              const path = segments.join("/");
              const extension = extname(path).toLowerCase();
              const contentType = mime[extension];
              if (!contentType) throw new Error("tipo de recurso inválido");
              const file = await inputFile(scope === "brand" ? brandRoot : campaignRoot, path);
              const body = await readFile(file);
              const sha256 = checksum(body);
              const prior = resources.get(url.pathname);
              if (prior && prior.sha256 !== sha256)
                throw new Error("El recurso cambió durante el render");
              resources.set(url.pathname, { scope, path, sha256 });
              await route.fulfill({
                contentType,
                body: extension === ".html" ? Buffer.concat([body, brandStyle]) : body,
              });
            } catch {
              failures.push(route.request().url());
              await route.abort();
            }
          });
          const page = await context.newPage();
          for (const { slide, ...frame } of frames) {
            failures.length = 0;
            await page.setViewportSize({ width: frame.width, height: frame.height });
            const url = slide.split("/").map(encodeURIComponent).join("/");
            await page.goto(`${origin}/campaign/${url}`, { waitUntil: "load" });
            const problem = await page.evaluate(async () => {
              await document.fonts.ready;
              const failedFont = [...document.fonts].find((font) => font.status === "error");
              if (failedFont) return `No se cargó la fuente ${failedFont.family}`;
              for (const image of document.images) {
                await image.decode();
              }
              const fit = [...document.querySelectorAll<HTMLElement>("[data-fit]")];
              if (!fit.length) return "Marca al menos un bloque de texto con data-fit";
              for (const element of fit) {
                const rect = element.getBoundingClientRect();
                const line = document.createRange();
                line.selectNodeContents(element);
                const text = line.getBoundingClientRect();
                let cropped = false;
                for (let box: HTMLElement | null = element; box; box = box.parentElement) {
                  const style = getComputedStyle(box);
                  const bounds = box.getBoundingClientRect();
                  const left = bounds.left + box.clientLeft;
                  const top = bounds.top + box.clientTop;
                  if (
                    (style.overflowX !== "visible" &&
                      (text.left < left - 1 || text.right > left + box.clientWidth + 1)) ||
                    (style.overflowY !== "visible" &&
                      (text.top < top - 1 || text.bottom > top + box.clientHeight + 1))
                  ) {
                    cropped = true;
                    break;
                  }
                }
                if (
                  cropped ||
                  !rect.width ||
                  !rect.height ||
                  Math.min(rect.left, text.left) < -1 ||
                  Math.min(rect.top, text.top) < -1 ||
                  Math.max(rect.right, text.right) > window.innerWidth + 1 ||
                  Math.max(rect.bottom, text.bottom) > window.innerHeight + 1
                ) {
                  return `Texto desbordado: ${element.textContent?.trim().slice(0, 80)}`;
                }
              }
              return null;
            });
            if (problem || failures.length)
              throw new Error(`${slide}: ${problem || failures.join(", ")}`);
            const buffer = await page.screenshot({ animations: "disabled", scale: "css" });
            const sha256 = checkPng(buffer, frame.width, frame.height);
            await writeFile(join(directory, frame.file), buffer);
            report.push({ ...frame, sha256 });
          }
          inputs.files = [...resources.values()];
        } finally {
          await browser.close();
        }
      }
      await writeFile(join(directory, "quality.json"), JSON.stringify(report, null, 2) + "\n");
      await writeFile(join(directory, "inputs.json"), JSON.stringify(inputs, null, 2) + "\n");
      const images = report
        .map(
          (item) =>
            `<figure><img src="${item.file}" alt="${item.profile}"><figcaption>${item.file}</figcaption></figure>`,
        )
        .join("\n");
      await writeFile(
        join(directory, "review.html"),
        `<!doctype html><meta charset="utf-8"><title>Revisión de piezas</title><style>body{display:flex;flex-wrap:wrap;align-items:start;gap:16px;font:16px sans-serif}figure{margin:0}img{width:min(84vw,320px);height:auto}</style>${images}`,
      );
    },
  );
}
