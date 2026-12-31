import { loadProject } from "./contracts.ts";
import { doctor } from "./doctor.ts";
import { searchCommand, searchUsage } from "./google-local.ts";
import { metaUsage, metaCommand } from "./meta-local.ts";

const usage = `pnpm content doctor
${metaUsage}
${searchUsage}
pnpm content validate <campaign.json> <brand.json>
pnpm content stills <campaign.json> <brand.json> <preview|final>
pnpm content ingest <campaign.json> <brand.json> <asset-id> [modelo-local]
pnpm content video <campaign.json> <brand.json> <preview|final>
pnpm content capture <campaign.json> <brand.json>
pnpm content package <campaign.json> <brand.json>`;

async function main(args: string[]) {
  const [command, campaignFile, brandFile, mode] = args;
  if (command === "meta") {
    console.log(JSON.stringify(await metaCommand(args.slice(1)), null, 2));
    return;
  }
  if (command === "search") {
    console.log(JSON.stringify(await searchCommand(args.slice(1)), null, 2));
    return;
  }
  if (command === "doctor" && args.length === 1) {
    const report = doctor();
    console.log(JSON.stringify(report, null, 2));
    if (!report.node.supported || !report.ffmpeg || !report.ffprobe) {
      process.exitCode = 1;
    }
    return;
  }
  if (command === "validate" && campaignFile && brandFile && args.length === 3) {
    const { campaign, brand } = await loadProject(campaignFile, brandFile);
    console.log(
      `Campaña ${campaign.id}, marca ${brand.id}, ${campaign.outputs.length} perfiles de salida válidos.`,
    );
    return;
  }
  if (command === "stills" && args.length === 4 && (mode === "preview" || mode === "final")) {
    const { stills } = await import("./stills.ts");
    console.log(await stills(campaignFile, brandFile, mode));
    return;
  }
  if (command === "ingest" && campaignFile && brandFile && mode && args.length <= 5) {
    const { ingest } = await import("./ingest.ts");
    console.log(await ingest(campaignFile, brandFile, mode, args[4]));
    return;
  }
  if (command === "video" && args.length === 4 && (mode === "preview" || mode === "final")) {
    const { video } = await import("./video.ts");
    console.log(await video(campaignFile, brandFile, mode));
    return;
  }
  if (command === "capture" && campaignFile && brandFile && args.length === 3) {
    const { capture } = await import("./capture.ts");
    console.log(await capture(campaignFile, brandFile));
    return;
  }
  if (command === "package" && campaignFile && brandFile && args.length === 3) {
    const { packageDelivery } = await import("./delivery.ts");
    console.log(await packageDelivery(campaignFile, brandFile));
    return;
  }
  if (!command || command === "--help" || command === "-h") {
    console.log(usage);
    return;
  }
  throw new Error(usage);
}

main(process.argv.slice(2)).catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
