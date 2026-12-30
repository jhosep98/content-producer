import assert from "node:assert/strict";
import test from "node:test";
import { placeScene, videoPlanSchema } from "../src/timeline.ts";

test("recorta y desplaza subtítulos al montaje según el origen de voz", () => {
  const plan = videoPlanSchema.parse({
    version: 1,
    variants: {
      reel: {
        scenes: [
          {
            video: "screen",
            sourceInMs: 1000,
            sourceOutMs: 3000,
            narration: { asset: "voice", inMs: 5000 },
            captions: [
              { startMs: 4300, endMs: 4900, text: "Fuera del corte" },
              { startMs: 4900, endMs: 5500, text: "Inicio" },
              { startMs: 5900, endMs: 8000, text: "Cierre" },
            ],
          },
        ],
      },
    },
  });
  const [scene] = plan.variants.reel.scenes;
  assert.deepEqual(placeScene(scene, 120), {
    from: 120,
    duration: 60,
    trimBefore: 30,
    audioStart: 150,
    captions: [
      { from: 120, until: 135, text: "Inicio" },
      { from: 147, until: 180, text: "Cierre" },
    ],
  });
  assert.equal(placeScene(scene, 105).captions[0].from, 105);
});
