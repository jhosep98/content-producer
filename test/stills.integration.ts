import assert from "node:assert/strict";
import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { stills } from "../src/stills.ts";

test("exporta post, carrusel y portada, protege las revisiones y entrega los PNG aprobados", async (t) => {
  const dir = await mkdtemp(join(tmpdir(), "producer-stills-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const project = join(dir, "project");
  const sources = join(dir, "sources");
  await Promise.all([mkdir(project), mkdir(sources)]);
  const brand = join(dir, "brand.json");
  const manifest = join(dir, "campaign.json");
  const write = (path: string, value: unknown) => writeFile(path, JSON.stringify(value));
  await write(brand, {
    version: 1,
    id: "nexo",
    name: "Nexo",
    tone: "Directo",
    palette: { background: "#112233", foreground: "#FFFFFF", accent: "#2288FF" },
  });
  const approval = (revision: string) => ({ revision, on: "2026-12-01" });
  const campaign = {
    version: 1,
    id: "demo",
    brand: "nexo",
    brief: {
      objective: "Mostrar valor",
      audience: "Estudios",
      market: "AR",
      language: "es",
      feature: "Exportación",
      cta: "Ver demo",
      destination: "https://example.com/demo",
    },
    direction: {
      revision: "rev-1",
      file: "direction.md",
      evidence: [],
      approval: approval("rev-1"),
    },
    preview: { revision: "proof-1", directionRevision: "rev-1" },
    outputs: [
      { id: "post", kind: "post", width: 1080, height: 1350 },
      { id: "carousel", kind: "carousel", width: 1080, height: 1350 },
      { id: "cover", kind: "cover", width: 1080, height: 1920 },
    ].map((profile) => ({
      ...profile,
      platform: "instagram",
      placement: "Feed",
      copy: "Ver demo",
    })),
  };
  await write(manifest, campaign);
  await writeFile(join(dir, "direction.md"), "# Demo de exportación");
  const contents = {
    post: "Tené los informes del estudio listos para enviar",
    first: "Cada informe empieza en el mismo lugar",
    second: "Descargá los movimientos del mes en un CSV",
    cover: "Del tablero al informe",
  };
  await writeFile(
    join(sources, "original.svg"),
    '<svg xmlns="http://www.w3.org/2000/svg" width="300" height="160"><rect width="300" height="160" rx="12" fill="#2288FF"/></svg>',
  );
  for (const [name, headline] of Object.entries(contents)) {
    const html = `<!doctype html><meta charset="utf-8"><style>
       body {box-sizing:border-box;margin:0;padding:9vw;background:#112233;color:white;font:24px Arial}
       h1 {max-width:800px;font-size:84px;margin:52px 0 22px} p {font-size:44px}
       img {display:block;margin-top:100px;width:60%}
       </style><h1 data-fit>${headline}</h1><p data-fit>Nexo · Ver demo</p><img src="../sources/original.svg" alt="">`;
    await writeFile(join(project, `${name}.html`), html);
  }
  await write(join(project, "stills.json"), {
    version: 1,
    pieces: {
      post: ["project/post.html"],
      carousel: ["project/first.html", "project/second.html"],
      cover: ["project/cover.html"],
    },
  });
  const preview = await stills(manifest, brand, "preview");
  const quality = JSON.parse(await readFile(join(preview, "quality.json"), "utf8"));
  assert.deepEqual(
    quality.map((row: { file: string }) => row.file),
    ["post-01.png", "carousel-01.png", "carousel-02.png", "cover-01.png"],
  );
  await assert.rejects(stills(manifest, brand, "final"), /aprobación explícita/);

  await write(manifest, { ...campaign, preview: { ...campaign.preview, revision: "proof-2" } });
  const earlierPng = await readFile(join(preview, "post-01.png"));
  const original = await readFile(join(sources, "original.svg"));
  const second = join(project, "second.html");
  const valid = await readFile(second);
  await writeFile(second, '<h1 data-fit style="margin-left:2000px">Texto fuera del cuadro</h1>');
  await assert.rejects(stills(manifest, brand, "preview"), /Texto desbordado/);
  assert.deepEqual(await readdir(join(dir, "previews", "proof-2")), []);
  await writeFile(second, valid);
  await stills(manifest, brand, "preview");
  assert.deepEqual(await readFile(join(preview, "post-01.png")), earlierPng);
  assert.deepEqual(await readFile(join(sources, "original.svg")), original);

  await write(manifest, {
    ...campaign,
    preview: { ...campaign.preview, approval: approval("proof-1") },
  });
  await writeFile(second, "<h1 data-fit>Texto diferente después de la aprobación</h1>");
  await assert.rejects(stills(manifest, brand, "final"), /recurso cambió después de la revisión/);
  await writeFile(second, valid);
  const delivery = await stills(manifest, brand, "final");
  assert.deepEqual(await readFile(join(delivery, "post-01.png")), earlierPng);
  await assert.rejects(stills(manifest, brand, "final"), /Ya existe una salida/);
});
