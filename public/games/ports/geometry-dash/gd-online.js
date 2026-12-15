(() => {
  const base = document.baseURI;
  const relay = new URL("online", base);
  const databaseOrigin = "https://www.boomlings.com/";
  const upstreamHosts = new Set([
    "boomlings.com", "www.boomlings.com", "robtopgames.org", "www.robtopgames.org",
    "audio.ngfiles.com", "geometrydashcontent.com",
    "geometrydashfiles.b-cdn.net", "geometrydashcontent.b-cdn.net",
  ]);
  const urlProxies = new Set([
    "boomlings.ale7208.workers.dev", "boomlings.ivan-makarov12341.workers.dev",
    "proxy.corsfix.com", "corsproxy.io", "api.allorigins.win",
  ]);
  const pathProxies = new Set([
    "gd-proxy.webdashers.workers.dev", "webdashers.webdashersdevelopement.workers.dev",
    "fallbackgdproxy.webdashers.workers.dev", "fallback2.webdashers.workers.dev",
  ]);
  const legacyKeys = new Map([
    ["b", databaseOrigin], ["r", "https://robtopgames.org/"],
    ["n", "https://audio.ngfiles.com/"], ["c", "https://geometrydashfiles.b-cdn.net/"],
  ]);

  // The packaged engine still emits URLs for the webport's previous proxies.
  function onlineUrl(input) {
    let current = String(input);
    for (let hop = 0; hop < 5 && current; hop++) {
      if (/^[\w.-]+\.workers\.dev\//i.test(current)) current = "https://" + current;
      let url;
      try {
        url = new URL(current, base);
      } catch {
        return null;
      }
      if (upstreamHosts.has(url.hostname)) {
        relay.searchParams.set("url", url.href);
        return relay.href;
      }
      if (url.pathname === "/__proxy" || urlProxies.has(url.hostname)) {
        current = url.searchParams.get("url");
      } else if (pathProxies.has(url.hostname)) {
        current = url.pathname === "/audio-proxy" ? url.searchParams.get("url") :
          new URL("database" + url.pathname + url.search, databaseOrigin).href;
      } else if (["api.sngdu.com", "api.ixl.college"].includes(url.hostname)) {
        const entry = [...legacyKeys].find(([key]) => url.searchParams.has(key));
        current = entry && new URL(url.searchParams.get(entry[0]).replace(/^\/+/, ""), entry[1]).href;
      } else {
        return null;
      }
    }
    return null;
  }

  const fetchAsset = window.fetch.bind(window);
  window.fetch = (input, init) => {
    const isRequest = input instanceof Request;
    const url = onlineUrl(isRequest ? input.url : input);
    return fetchAsset(url && isRequest ? new Request(url, input) : url ?? input, init);
  };

  const openAsset = XMLHttpRequest.prototype.open;
  XMLHttpRequest.prototype.open = function (method, url, ...options) {
    return openAsset.call(this, method, onlineUrl(url) ?? url, ...options);
  };
})();
