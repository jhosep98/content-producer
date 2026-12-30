import { readFile, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { chromium } from "playwright";
import { z } from "zod";
import { inputFile, loadProject } from "./contracts.ts";
import { probeMedia } from "./media.ts";
import { writeRevision } from "./revisions.ts";

const id = z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
const selector = z.string().trim().min(1);
const state = z.strictObject({
  id,
  visible: selector,
  click: selector.optional(),
  holdMs: z.number().int().min(250).max(5000).default(900),
});
const planSchema = z.strictObject({
  version: z.literal(1),
  id,
  url: z.url({ protocol: /^https?$/ }),
  viewport: z.strictObject({
    width: z.number().int().min(320).max(1920),
    height: z.number().int().min(320).max(1920),
  }),
  states: z.array(state).min(1).max(20),
});

export async function capture(campaignFile: string, brandFile: string) {
  const { campaign, campaignRoot } = await loadProject(campaignFile, brandFile);
  if (!campaign.direction?.approval) throw new Error("La captura requiere una dirección aprobada");
  const path = await inputFile(campaignRoot, "project/capture.json");
  const plan = planSchema.parse(JSON.parse(await readFile(path, "utf8")));
  if (new Set(plan.states.map((state) => state.id)).size !== plan.states.length) {
    throw new Error("Cada estado necesita un identificador único");
  }

  return writeRevision(campaignRoot, ["work", "capture"], plan.id, async (dir) => {
    const recordDir = join(dir, "recording");
    const browser = await chromium.launch();
    try {
      const context = await browser.newContext({
        viewport: plan.viewport,
        deviceScaleFactor: 1,
        acceptDownloads: false,
        recordVideo: { dir: recordDir, size: plan.viewport },
      });
      const page = await context.newPage();
      const recording = page.video();
      const origin = new URL(plan.url).origin;
      await context.route("**/*", async (route) => {
        const request = route.request();
        if (request.isNavigationRequest() && new URL(request.url()).origin !== origin) {
          await route.abort();
          return;
        }
        await route.continue();
      });
      try {
        const response = await page.goto(plan.url, {
          waitUntil: "domcontentloaded",
          timeout: 15_000,
        });
        if (!response?.ok())
          throw new Error(`El entorno de prueba respondió ${response?.status() ?? "sin conexión"}`);
        for (const [index, state] of plan.states.entries()) {
          if (new URL(page.url()).origin !== origin)
            throw new Error("La demo salió del entorno de prueba");
          if (state.click) await page.locator(state.click).click({ timeout: 12_000 });
          await page.locator(state.visible).waitFor({ state: "visible", timeout: 12_000 });
          if (new URL(page.url()).origin !== origin)
            throw new Error("La demo salió del entorno de prueba");
          await page.evaluate(async () => {
            let timer: ReturnType<typeof setTimeout> | undefined;
            try {
              await Promise.race([
                document.fonts.ready,
                new Promise((_, reject) => {
                  timer = setTimeout(
                    () => reject(new Error("No terminaron de cargar las fuentes")),
                    10_000,
                  );
                }),
              ]);
            } finally {
              clearTimeout(timer);
            }
          });
          await page.screenshot({
            path: join(dir, `${String(index + 1).padStart(2, "0")}-${state.id}.png`),
            timeout: 12_000,
          });
          await new Promise((resolve) => setTimeout(resolve, state.holdMs));
        }
      } finally {
        await context.close();
      }
      if (!recording) throw new Error("Playwright no devolvió una grabación");
      await recording.saveAs(join(dir, "screen.webm"));
    } finally {
      await browser.close();
    }
    await rm(recordDir, { recursive: true, force: true });
    const video = await probeMedia(join(dir, "screen.webm"));
    const stream = video.streams.find((stream) => stream.codec_type === "video");
    if (!stream || stream.width !== plan.viewport.width || stream.height !== plan.viewport.height) {
      throw new Error("La grabación de pantalla no coincide con el viewport");
    }
    await writeFile(
      join(dir, "capture.json"),
      JSON.stringify(
        {
          version: 1,
          viewport: plan.viewport,
          states: plan.states.map((state) => state.id),
          video,
        },
        null,
        2,
      ) + "\n",
    );
  });
}
