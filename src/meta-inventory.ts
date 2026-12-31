import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { z } from "zod";
import { assetId, AuthorizationError, get, time } from "./meta.ts";
import type { Account, Network, resolvePage } from "./meta.ts";

const text = z.string().nullish();
const total = z.number().int().nonnegative().nullish();
const image = z.object({ url: text }).nullish();
const more = z.object({ next: z.string().optional() }).optional();

const pageProfile = z.object({
  name: text,
  username: text,
  about: text,
  description: text,
  category: text,
  website: text,
  phone: text,
  emails: z.array(z.string()).nullish(),
  link: text,
  followers_count: total,
  cover: z.object({ source: text }).nullish(),
  picture: z.object({ data: image }).nullish(),
});
const instagramProfile = z.object({
  name: text,
  username: text,
  biography: text,
  website: text,
  followers_count: total,
  follows_count: total,
  media_count: total,
  profile_picture_url: text,
});
const attached = z.object({
  media: z.object({ image: z.object({ src: text }).nullish() }).nullish(),
});
const pagePosts = z.object({
  data: z.array(
    z.object({
      id: z.string().regex(/^\d+(?:_\d+)?$/),
      created_time: time,
      message: text,
      permalink_url: text,
      status_type: text,
      is_hidden: z.boolean().nullish(),
      full_picture: text,
      attachments: z
        .object({
          data: z.array(
            z.object({ subattachments: z.object({ data: z.array(attached) }).nullish() }),
          ),
        })
        .nullish(),
      shares: z.object({ count: total }).nullish(),
    }),
  ),
  paging: more,
});
const pageVideos = z.object({
  data: z.array(
    z.object({
      id: assetId,
      created_time: time,
      description: text,
      permalink_url: text,
      picture: text,
      source: text,
      length: z.number().nullish(),
    }),
  ),
  paging: more,
});
const visual = z.object({ media_type: text, media_url: text, thumbnail_url: text });
const instagramPosts = z.object({
  data: z.array(
    visual.extend({
      id: assetId,
      timestamp: time,
      caption: text,
      permalink: text,
      media_product_type: text,
      like_count: total,
      comments_count: total,
      children: z.object({ data: z.array(visual) }).nullish(),
    }),
  ),
  paging: more,
});
const lifetime = z.object({
  data: z.array(
    z.object({ name: z.string(), values: z.array(z.object({ value: z.number() })).min(1) }),
  ),
});

const postMetrics = {
  facebook: ["post_media_view", "post_total_media_view_unique", "post_clicks"],
  feed: ["reach", "views", "saved", "shares", "total_interactions", "profile_visits", "follows"],
  reels: ["reach", "views", "saved", "shares", "total_interactions", "ig_reels_avg_watch_time"],
};

type Page = Awaited<ReturnType<typeof resolvePage>>;

export async function inventory(
  account: Account,
  userToken: string,
  page: Page,
  dir: string,
  request: typeof fetch,
  now: number,
) {
  const warnings: string[] = [];
  const attempt = async <T>(label: string, read: () => Promise<T>): Promise<T | null> => {
    try {
      return await read();
    } catch (error) {
      if (error instanceof AuthorizationError) throw error;
      const reason = error instanceof z.ZodError ? "Formato inesperado." : (error as Error).message;
      warnings.push(`${label}: ${reason}`);
      return null;
    }
  };

  const download = async (
    url: string | null | undefined,
    name: string,
    kind: "image" | "video" = "image",
  ) => {
    if (!url) return null;
    const folder = kind === "image" ? "imagenes" : "videos";
    return attempt(`${kind === "image" ? "imagen" : "video"} ${name}`, async () => {
      const { protocol, hostname } = new URL(url);
      if (protocol !== "https:" || !/\.(fbcdn\.net|cdninstagram\.com)$/.test(hostname))
        throw new Error("Origen de archivo no admitido.");
      // La URL firmada puede aparecer en los errores de red.
      const response = await request(url, {
        redirect: "error",
        signal: AbortSignal.timeout(kind === "image" ? 30000 : 300000),
      }).catch(() => {
        throw new Error("No se pudo descargar.");
      });
      const allowed = kind === "image" ? /^image\/(jpeg|png|webp)/ : /^video\/(mp4)/;
      const type = allowed.exec(response.headers.get("content-type") ?? "")?.[1];
      if (!response.ok || !type) throw new Error("Tipo de archivo inesperado.");
      const file = `${name}.${type === "jpeg" ? "jpg" : type}`;
      const bytes = Buffer.from(await response.arrayBuffer());
      await mkdir(join(dir, folder), { recursive: true, mode: 0o700 });
      await writeFile(join(dir, folder, file), bytes, { mode: 0o600 });
      return `${folder}/${file}`;
    });
  };

  const insights = async (network: Network, id: string, token: string, names: string[]) =>
    attempt(`${network} · métricas de ${id}`, async () => {
      const body = await get(`${id}/insights?metric=${names.join(",")}`, token, request);
      const found = lifetime.parse(body).data;
      return Object.fromEntries(
        names.map((name) => [
          name,
          found.find((item) => item.name === name)?.values[0].value ?? null,
        ]),
      );
    });
  const complete = (network: Network, paging: z.infer<typeof more>) => {
    if (paging?.next)
      warnings.push(`${network}: hay más publicaciones que las incluidas en este inventario.`);
  };

  const facebookProfile = await attempt("facebook · perfil", async () => {
    const fields =
      "name,username,about,description,category,website,phone,emails,link,followers_count,cover{source},picture.type(large){url}";
    const { cover, picture, ...profile } = pageProfile.parse(
      await get(`${account.pageId}?fields=${fields}`, page.pageToken, request),
    );
    return {
      ...profile,
      picture: await download(picture?.data?.url, "facebook-perfil"),
      cover: await download(cover?.source, "facebook-portada"),
    };
  });
  const facebookPosts = await attempt("facebook · publicaciones", async () => {
    const fields =
      "id,created_time,message,permalink_url,status_type,is_hidden,full_picture,shares,attachments{subattachments.limit(50){media}}";
    const { data, paging } = pagePosts.parse(
      await get(
        `${account.pageId}/published_posts?limit=50&fields=${fields}`,
        page.pageToken,
        request,
      ),
    );
    complete("facebook", paging);
    const posts = [];
    for (const { full_picture, attachments, created_time, shares, ...post } of data) {
      const album = attachments?.data.flatMap((item) => item.subattachments?.data ?? []) ?? [];
      const urls = album.length ? album.map((item) => item.media?.image?.src) : [full_picture];
      const files = [];
      for (const [index, url] of urls.entries())
        files.push(await download(url, `facebook-${post.id}-${index + 1}`));
      posts.push({
        ...post,
        publishedAt: created_time,
        shares: shares?.count ?? null,
        images: files.filter((x) => x !== null),
        metrics: await insights("facebook", post.id, page.pageToken, postMetrics.facebook),
      });
    }
    return posts;
  });

  // published_posts no garantiza incluir los Reels.
  const facebookReels = await attempt("facebook · reels", async () => {
    const fields = "id,created_time,description,permalink_url,picture,source,length";
    const { data, paging } = pageVideos.parse(
      await get(`${account.pageId}/video_reels?limit=50&fields=${fields}`, page.pageToken, request),
    );
    complete("facebook", paging);
    const reels = [];
    for (const { picture, source, created_time, ...reel } of data) {
      reels.push({
        ...reel,
        publishedAt: created_time,
        images: [await download(picture, `facebook-reel-${reel.id}`)].filter((x) => x !== null),
        videos: [await download(source, `facebook-reel-${reel.id}`, "video")].filter(
          (x) => x !== null,
        ),
      });
    }
    return reels;
  });

  const { instagramId } = account;
  let instagram = null;
  if (instagramId) {
    const profile = await attempt("instagram · perfil", async () => {
      const fields =
        "name,username,biography,website,followers_count,follows_count,media_count,profile_picture_url";
      const { profile_picture_url, ...rest } = instagramProfile.parse(
        await get(`${instagramId}?fields=${fields}`, userToken, request),
      );
      return { ...rest, picture: await download(profile_picture_url, "instagram-perfil") };
    });
    const posts = await attempt("instagram · publicaciones", async () => {
      const fields =
        "id,timestamp,caption,permalink,media_type,media_product_type,media_url,thumbnail_url,like_count,comments_count,children{media_type,media_url,thumbnail_url}";
      const { data, paging } = instagramPosts.parse(
        await get(`${instagramId}/media?limit=50&fields=${fields}`, userToken, request),
      );
      complete("instagram", paging);
      const items = [];
      for (const { children, media_url, thumbnail_url, timestamp, ...post } of data) {
        const slides = children?.data ?? [
          { media_type: post.media_type, media_url, thumbnail_url },
        ];
        const files = [];
        const videos = [];
        for (const [index, slide] of slides.entries()) {
          const name = `instagram-${post.id}-${index + 1}`;
          const isVideo = slide.media_type === "VIDEO";
          files.push(await download(isVideo ? slide.thumbnail_url : slide.media_url, name));
          if (isVideo) videos.push(await download(slide.media_url, name, "video"));
        }
        const names = post.media_product_type === "REELS" ? postMetrics.reels : postMetrics.feed;
        items.push({
          ...post,
          publishedAt: timestamp,
          images: files.filter((x) => x !== null),
          videos: videos.filter((x) => x !== null),
          metrics: await insights("instagram", post.id, userToken, names),
        });
      }
      return items;
    });
    instagram = { profile, posts };
  }

  const result = {
    account,
    checkedAt: new Date(now).toISOString(),
    warnings,
    facebook: { profile: facebookProfile, posts: facebookPosts, reels: facebookReels },
    instagram,
  };
  await mkdir(dir, { recursive: true, mode: 0o700 });
  const file = join(dir, "inventario.json");
  await writeFile(file, JSON.stringify(result, null, 2) + "\n", { mode: 0o600 });
  return { file, ...result };
}
