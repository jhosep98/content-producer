import assert from "node:assert/strict";
import { mkdir, mkdtemp, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { loadProject } from "../src/contracts.ts";

test("valida una campaña y rechaza referencias y revisiones inválidas", async (t) => {
  const dir = await mkdtemp(join(tmpdir(), "producer-contracts-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const root = join(dir, "campaign");
  await mkdir(join(root, "sources"), { recursive: true });
  const brand = join(dir, "brand.json");
  const manifest = join(root, "campaign.json");
  const write = (path: string, value: unknown) => writeFile(path, JSON.stringify(value));
  await write(brand, {
    version: 1,
    id: "nexo",
    name: "Nexo",
    tone: "Directo",
    palette: { background: "#112233", foreground: "#FFFFFF", accent: "#2288FF" },
  });
  const campaign = {
    version: 1,
    id: "demo",
    brand: "nexo",
    brief: {
      objective: "Obtener pruebas",
      audience: "Estudios",
      market: "AR",
      language: "es",
      feature: "Exportación",
      cta: "Ver demo",
      destination: "https://example.com/demo",
    },
    assets: [{ id: "camera", path: "sources/clip.mp4", kind: "camera", rights: "Propio" }],
    outputs: [
      {
        id: "reel",
        platform: "instagram",
        placement: "Reels",
        kind: "video",
        width: 1080,
        height: 1920,
        copy: "Probá Nexo",
      },
    ],
  };
  await writeFile(join(root, "sources", "clip.mp4"), "fixture");
  await write(manifest, campaign);
  assert.equal((await loadProject(manifest, brand)).brand.id, "nexo");

  await write(manifest, { ...campaign, version: 2 });
  await assert.rejects(loadProject(manifest, brand), /version/);

  await write(manifest, { ...campaign, brand: "otra" });
  await assert.rejects(loadProject(manifest, brand), /requiere la marca/);

  await write(manifest, {
    ...campaign,
    assets: [{ ...campaign.assets[0], path: "sources/missing.mp4" }],
  });
  await assert.rejects(loadProject(manifest, brand), /missing\.mp4/);

  await write(manifest, {
    ...campaign,
    assets: [{ ...campaign.assets[0], path: "../brand.json" }],
  });
  await assert.rejects(loadProject(manifest, brand), /assets\.0\.path/);

  await symlink(brand, join(root, "sources", "escape.json"));
  await write(manifest, {
    ...campaign,
    assets: [{ ...campaign.assets[0], path: "sources/escape.json" }],
  });
  await assert.rejects(loadProject(manifest, brand), /fuera de su carpeta/);

  await write(manifest, {
    ...campaign,
    direction: { revision: "rev-2", file: "direction.md", evidence: [] },
    preview: { revision: "preview-1", directionRevision: "rev-1" },
  });
  await assert.rejects(loadProject(manifest, brand), /dirección vigente aprobada/);
});
