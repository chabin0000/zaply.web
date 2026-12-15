import { createHash } from "node:crypto";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { promisify } from "node:util";
import { execFile } from "node:child_process";

const curl = promisify(execFile);
const destination = "public/games/ports";
const staged = ".local/catalog-ports";
const ports = {
  "block-blast": ["reunbozdo/reunbozdo.github.io", "bf09e9482f5fa5968e891b89288f0ee436b5bfae", ""],
  "plants-vs-zombies-goty": ["web-ports/pvz", "e3b5ddce5a318df69698d906a6d78313e327f965", ""],
  raft: ["genizy/web-port", "a8bea5fd11f88e5a9192857f434e299c40efe7e6", "raft/"],
  "scp-containment-breach": ["larpinguser/q8j", "db4fc57d357e7112b1fec84f0c1428cd78214910", ""],
};

async function download(url, file) {
  await mkdir(dirname(file), { recursive: true });
  await curl(process.platform === "win32" ? "curl.exe" : "curl", [
    "--fail", "--silent", "--show-error", "--location", "--connect-timeout", "20",
    "--retry", "3", "--max-time", "240", "--output", file, url,
  ]);
}

async function writeLauncher(directory, transform) {
  const file = join(directory, "index.html");
  await writeFile(file, transform(await readFile(file, "utf8")));
}

async function installGithubPort(id, [repository, commit, prefix]) {
  const directory = join(staged, id);
  const treeFile = join(staged, id + "-tree.json");
  await download(`https://api.github.com/repos/${repository}/git/trees/${commit}?recursive=1`, treeFile);
  const { tree, truncated } = JSON.parse(await readFile(treeFile, "utf8"));
  const files = tree.filter(file => file.type === "blob" && file.path.startsWith(prefix)
    && (id !== "block-blast" || /^(?:Build\/|TemplateData\/|index\.html$)/.test(file.path)));
  if (truncated || !files.length) throw Error(`Incomplete Git tree for ${id}`);
  for (let offset = 0; offset < files.length; offset += 4) {
    await Promise.all(files.slice(offset, offset + 4).map(async file => {
      const path = join(directory, file.path.slice(prefix.length));
      await download(`https://raw.githubusercontent.com/${repository}/${commit}/${file.path}`, path);
      const bytes = await readFile(path);
      const hash = createHash("sha1").update(`blob ${bytes.length}\0`).update(bytes).digest("hex");
      if (hash !== file.sha) throw Error(`Git blob verification failed for ${file.path}`);
    }));
  }

  if (id === "block-blast") {
    await writeLauncher(directory, html => html
      .replace(/<script\b[^>]*src="https?:[^"]+"[^>]*><\/script>/gi, "")
      .replace(/<script>\s*window\.dataLayer[\s\S]*?<\/script>/i, "")
      .replace(/<link[^>]*rel="manifest"[^>]*>/i, "")
      .replace(/\s*window\.addEventListener\("load", function \(\) \{[\s\S]*?\}\);/, "")
      .replace(/<!-- Banner test -->[\s\S]*?<\/script>/i, "")
      .replace('streamingAssetsUrl: "StreamingAssets"', 'streamingAssetsUrl: new URL("StreamingAssets", document.baseURI).href'));
  }
  if (id === "raft" || id === "plants-vs-zombies-goty") {
    await writeLauncher(directory, html => html.replace(/<base\s[^>]*>/i, ""));
  }
  if (id === "plants-vs-zombies-goty") {
    await writeLauncher(directory, html => html.replace("<html>", '<html lang="en"><head><meta charset="utf-8"><title>Plants vs Zombies: GOTY Edition</title></head>'));
  }
  if (id === "scp-containment-breach") {
    await writeLauncher(directory, html => html.replace(/<script[^>]*static\.cloudflareinsights\.com[^>]*><\/script>/i, ""));
  }
  await finish(id, directory, { repo: `https://github.com/${repository}`, commit, prefix });
}

async function installMinecraft() {
  const id = "minecraft-0-6-1";
  const directory = join(staged, id);
  const page = "https://rgc.zone/ports/minecraft061/index.html";
  const assets = "https://s3.regru.cloud/rgc-zone/ports/minecraft061/";
  const names = ["index.js", "index.wasm", "index.data"];
  await Promise.all([
    download(page, join(directory, "index.html")),
    ...names.map(name => download(assets + name, join(directory, name))),
  ]);
  await writeLauncher(directory, html => html
    .replace(/<base\s[^>]*>/i, "")
    .replace(/<script src="\/assets\/[^"]+"[^>]*><\/script>/gi, "")
    .replace(/            if \("serviceWorker" in navigator\) \{[\s\S]*?\n            window\.onerror/, "\n            window.onerror"));
  await finish(id, directory, { page, assets: names.map(name => assets + name) });
}

async function finish(id, directory, source) {
  await writeFile(join(directory, "SOURCE.json"), JSON.stringify(source, null, 2) + "\n");
  await rename(directory, join(destination, id));
  console.log(`Installed ${id}`);
}

const ids = process.argv.slice(2);
for (const id of ids) {
  if (id !== "minecraft-0-6-1" && !Object.hasOwn(ports, id)) throw Error(`Unknown catalog port: ${id}`);
}
const selected = ids.length ? ids : [...Object.keys(ports), "minecraft-0-6-1"];
const results = await Promise.allSettled(selected.map(id =>
  id === "minecraft-0-6-1" ? installMinecraft() : installGithubPort(id, ports[id])
));
const failures = results.filter(result => result.status === "rejected");
if (failures.length) throw new AggregateError(failures.map(result => result.reason), "Catalog port installation failed");
