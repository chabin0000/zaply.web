export const GEOMETRY_DASH_ONLINE_PATH = "/games/ports/geometry-dash/online";

const databaseEndpoints = new Set([
  "getGJLevels21.php",
  "downloadGJLevel22.php",
  "getGJSongInfo.php",
  "getGJDailyLevel.php",
  "getGJLevelScores211.php",
  "getGJComments21.php",
  "getGJGauntlets21.php",
  "getGJMapPacks21.php",
  "getGJLevelLists.php",
]);
const assetHosts = new Set([
  "geometrydashcontent.com",
  "geometrydashcontent.b-cdn.net",
  "geometrydashfiles.b-cdn.net",
]);
const cors = {
  "Access-Control-Allow-Origin": "*",
  "Cross-Origin-Resource-Policy": "cross-origin",
  "X-Content-Type-Options": "nosniff",
};

async function fetchDatabase(fetcher, url, body) {
  const post = (target, data, timeout) => fetcher(target, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded", "User-Agent": "" },
    body: data,
    redirect: "manual",
    signal: AbortSignal.timeout(timeout),
  });
  const direct = await post(url, body, 3000).catch(() => null);
  if (direct?.ok) return direct;
  await direct?.body?.cancel().catch(() => {});

  // Boomlings rejects requests from some cloud networks. Reuse the port's
  // existing fallback for anonymous reads from those networks.
  const fallback = new URL("https://api.sngdu.com/");
  fallback.searchParams.set("b", url.pathname.slice(1) + url.search);
  const params = new URLSearchParams(body);
  for (const key of ["accountID", "gjp", "gjp2", "password", "udid", "uuid"]) params.delete(key);
  return post(fallback, params.toString(), 5000);
}

function resolveTarget(raw) {
  let url;
  try {
    url = new URL(raw);
  } catch {
    return null;
  }
  if (!["http:", "https:"].includes(url.protocol) || url.username || url.password || url.port || url.hash) return null;

  const endpoint = url.pathname.slice("/database/".length);
  if (/^(www\.)?(boomlings\.com|robtopgames\.org)$/.test(url.hostname)
      && url.pathname.startsWith("/database/") && databaseEndpoints.has(endpoint)) {
    return { url: new URL(url.pathname + url.search, "https://www.boomlings.com"), database: true };
  }
  if (!(assetHosts.has(url.hostname) && /^\/(?:music|songs|sfx)\/[\w./-]+\.(?:mp3|ogg|wav|dat|zip)$/i.test(url.pathname))
      && !(url.hostname === "audio.ngfiles.com" && /^\/\d+\/[\w.%+()-]+\.mp3$/i.test(url.pathname))) return null;
  url.protocol = "https:";
  return { url, database: false };
}

export async function handleGeometryDashOnline(request, fetcher = fetch) {
  const reply = (status, body = null, headers = {}) => new Response(body, {
    status,
    headers: { ...cors, "Cache-Control": "no-store", ...headers },
  });
  const target = resolveTarget(new URL(request.url).searchParams.get("url"));
  if (!target) return reply(404);
  const methods = target.database ? "POST" : "GET, HEAD";
  if (request.method === "OPTIONS") return reply(204, null, {
    "Access-Control-Allow-Methods": methods,
    "Access-Control-Allow-Headers": "Content-Type",
  });
  if (!(target.database ? request.method === "POST" : ["GET", "HEAD"].includes(request.method))) {
    return reply(405, null, { Allow: methods });
  }

  try {
    let body;
    if (target.database) {
      const reader = request.body?.getReader();
      if (!reader) return reply(400);
      const decoder = new TextDecoder();
      let size = 0;
      body = "";
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        size += value.length;
        if (size > 8192) {
          await reader.cancel();
          return reply(413);
        }
        body += decoder.decode(value, { stream: true });
      }
      body += decoder.decode();
    }
    const upstream = target.database ? await fetchDatabase(fetcher, target.url, body) : await fetcher(target.url, {
      method: request.method,
      redirect: "manual",
      signal: AbortSignal.timeout(6500),
    });
    if (!upstream.ok) {
      await upstream.body?.cancel().catch(() => {});
      return reply(upstream.status === 404 ? 404 : 502);
    }
    const audio = /\.(?:mp3|ogg|wav)$/i.test(target.url.pathname);
    const contentType = target.database ? "text/plain; charset=utf-8" :
      audio ? "audio/" + (target.url.pathname.endsWith(".mp3") ? "mpeg" : target.url.pathname.split(".").pop().toLowerCase()) :
        "application/octet-stream";
    return reply(upstream.status, upstream.body, { "Content-Type": contentType });
  } catch {
    return reply(502);
  }
}
