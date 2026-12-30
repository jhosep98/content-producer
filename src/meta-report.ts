import { z } from "zod";
import {
  accountSchema,
  AccountChanged,
  AuthorizationError,
  daily,
  metrics,
  pointSchema,
  publicationSchema,
  recent,
  resolvePage,
} from "./meta.ts";
import type { Account, Network, Point } from "./meta.ts";

const day = 86400000;
const freshness = 6 * 3600000;
const timestamp = z.iso.datetime();
const snapshot = z.object({
  daily: z.object({ checkedAt: timestamp, values: z.array(pointSchema) }).optional(),
  posts: z.object({ checkedAt: timestamp, items: z.array(publicationSchema) }).optional(),
});
export const historySchema = z.object({
  account: accountSchema,
  instagram: snapshot.optional(),
  facebook: snapshot.optional(),
});
type History = z.infer<typeof historySchema>;
type Snapshot = z.infer<typeof snapshot>;
export type Mode = "auto" | "refresh" | "offline";

export function sameAccount(a: Account, b: Account) {
  return a.pageId === b.pageId && a.instagramId === b.instagramId;
}

function merge(previous: Point[], incoming: Point[], now: number) {
  const byClose = new Map<string, Point>();
  for (const point of [...previous, ...incoming]) {
    if (Date.parse(point.end_time) > now - 90 * day) byClose.set(point.end_time, point);
  }
  return [...byClose.values()].sort((a, b) => a.end_time.localeCompare(b.end_time));
}

function isFresh(time: string | undefined, now: number) {
  if (!time) return false;
  const age = now - Date.parse(time);
  return age >= 0 && age < freshness;
}

function message(error: unknown) {
  return error instanceof Error ? error.message : "Consulta fallida.";
}

function describe(network: Network, data: Snapshot, now: number, mode: Mode, updated: Set<string>) {
  const status = (section: keyof Snapshot, at?: string) => {
    if (!at) return "sin datos";
    if (updated.has(`${network}.${section}`)) return "actualizado";
    return mode === "auto" && isFresh(at, now) ? "caché" : "histórico";
  };
  const cutoff = data.daily ? Math.min(now, Date.parse(data.daily.checkedAt)) : now;
  return {
    metric: metrics[network],
    period: "day",
    status: status("daily", data.daily?.checkedAt),
    checkedAt: data.daily?.checkedAt ?? null,
    values:
      data.daily?.values.filter((point) => Date.parse(point.end_time) > cutoff - 28 * day) ?? [],
    lastAvailable: data.daily?.values.at(-1)?.end_time ?? null,
    posts: {
      status: status("posts", data.posts?.checkedAt),
      checkedAt: data.posts?.checkedAt ?? null,
      items: data.posts?.items ?? [],
    },
  };
}

export async function report(
  account: Account,
  history: History,
  mode: Mode,
  readToken: () => string | null,
  request = fetch,
  now = Date.now(),
  verifiedPage?: Awaited<ReturnType<typeof resolvePage>>,
) {
  if (!sameAccount(account, history.account))
    throw new Error("El historial pertenece a otra cuenta.");
  const warnings: string[] = [];
  const networks: Network[] = account.instagramId ? ["facebook", "instagram"] : ["facebook"];
  const needs = (at?: string) => mode === "refresh" || !isFresh(at, now);
  const stale = networks.some(
    (n) => needs(history[n]?.daily?.checkedAt) || needs(history[n]?.posts?.checkedAt),
  );
  const checkedAt = new Date(now).toISOString();
  const updated = new Set<string>();
  let reconnect = false;

  if (mode !== "offline" && stale) {
    try {
      const user = readToken();
      if (!user) throw new AuthorizationError("Falta la autorización local.");
      const page = verifiedPage ?? (await resolvePage(account.pageId, user, request));
      if (!sameAccount(account, page.account)) {
        throw new AccountChanged(
          "Cambió la cuenta vinculada. Verifica los activos antes de consultar.",
        );
      }
      for (const network of networks) {
        const id = network === "instagram" ? account.instagramId! : account.pageId;
        const token = network === "instagram" ? user : page.pageToken;
        const series = history[network] ?? {};
        history[network] = series;
        if (needs(series.daily?.checkedAt)) {
          try {
            const values = await daily(network, id, token, now, request);
            series.daily = { checkedAt, values: merge(series.daily?.values ?? [], values, now) };
            updated.add(`${network}.daily`);
          } catch (error) {
            if (error instanceof AuthorizationError) throw error;
            warnings.push(`${network} · estadísticas: ${message(error)}`);
          }
        }
        if (needs(series.posts?.checkedAt)) {
          try {
            const items = await recent(network, id, token, request);
            series.posts = { checkedAt, items };
            updated.add(`${network}.posts`);
          } catch (error) {
            if (error instanceof AuthorizationError) throw error;
            warnings.push(`${network} · publicaciones: ${message(error)}`);
          }
        }
      }
    } catch (error) {
      reconnect = error instanceof AuthorizationError;
      warnings.push(message(error));
    }
  }
  return {
    updated: updated.size > 0,
    result: {
      account,
      asOf: checkedAt,
      mode,
      reconnect,
      warnings,
      facebook: describe("facebook", history.facebook ?? {}, now, mode, updated),
      instagram: account.instagramId
        ? describe("instagram", history.instagram ?? {}, now, mode, updated)
        : null,
    },
  };
}
