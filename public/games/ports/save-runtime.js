(() => {
  const callbacks = new Set();
  const SAVE_INTERVAL_MS = 10_000;
  let pending;

  function register(save) {
    callbacks.add(save);
    return () => callbacks.delete(save);
  }

  function flush() {
    if (!callbacks.size) return Promise.resolve();
    // An exit requested during an autosave gets a fresh pass before the iframe closes.
    const writing = (pending || Promise.resolve()).catch(() => {}).then(async () => {
      const results = await Promise.allSettled([...callbacks].map(save => Promise.resolve().then(save)));
      const failure = results.find(result => result.status === "rejected");
      if (failure) throw failure.reason;
    });
    pending = writing;
    return writing.finally(() => { if (pending === writing) pending = undefined; });
  }

  function keepUnitySave(path, id) {
    if (typeof path !== "string" || !path.startsWith("/idbfs/")) return false;
    const [, , , name] = path.split("/");
    if (["Unity", "AssetBundles", "AssetBundleVersion"].includes(name)) return false;
    if (name === "SavedGames") return id === "raft";
    if (/^playerdata\.\d+$/.test(name || "")) return id === "subway-surfers-las-vegas";
    return true;
  }

  function seedUnitySaves(destination, legacy, id, marker) {
    return new Promise((resolve, reject) => {
      const source = legacy.transaction("FILE_DATA").objectStore("FILE_DATA");
      const entries = [];
      const keys = source.openKeyCursor();
      keys.onsuccess = () => {
        const cursor = keys.result;
        if (!cursor) return;
        const path = cursor.primaryKey;
        if (keepUnitySave(path, id)) {
          const read = source.get(path);
          read.onsuccess = () => entries.push([path, read.result]);
        }
        cursor.continue();
      };
      source.transaction.onabort = () => reject(source.transaction.error);
      source.transaction.oncomplete = () => {
        const transaction = destination.transaction("FILE_DATA", "readwrite");
        const files = transaction.objectStore("FILE_DATA");
        const count = files.count();
        count.onsuccess = () => {
          if (count.result) return;
          entries.forEach(([path, value]) => files.add(value, path));
        };
        transaction.onabort = () => reject(transaction.error);
        transaction.oncomplete = () => {
          try { localStorage.setItem(marker, "1"); } catch {}
          resolve();
        };
      };
    });
  }

  function isolateUnityDatabase(type, path, id) {
    const getDB = type.getDB.bind(type);
    const open = name => new Promise((resolve, reject) => getDB(name, (error, db) => error ? reject(error) : resolve(db)));
    const marker = `zaply.portSave.migrated.${id}`;
    let initialization;
    type.getDB = (name, callback) => {
      if (name !== path) return getDB(name, callback);
      initialization ??= (async () => {
        const destination = await open(`zaply-port-save:${id}`);
        let migrated;
        try { migrated = localStorage.getItem(marker) === "1"; } catch {}
        if (!migrated) await seedUnitySaves(destination, await open(path), id, marker);
        return destination;
      })().catch(error => { initialization = undefined; throw error; });
      initialization.then(db => callback(null, db), callback);
    };
  }

  function watchMount(fs, path) {
    const mount = fs.lookupPath(path, { follow_mount: true }).node.mount;
    const type = mount.type;
    const sync = type.syncfs;
    if (path === "/idbfs") isolateUnityDatabase(type, path, window.ZAPLY_INSTALLED_GAME.id);
    let queue = Promise.resolve();
    let loadingError;
    let loaded = false;

    // Serialize the engine's own syncs and ZAPLY's flushes for this mount.
    type.syncfs = function (target, populate, done) {
      if (target !== mount) return sync.call(this, target, populate, done);
      const operation = queue.then(async () => {
        if (!populate && loadingError) throw loadingError;
        try {
          await new Promise((resolve, reject) => {
            sync.call(this, target, populate, error => error ? reject(error) : resolve());
          });
          if (populate) {
            loaded = true;
            loadingError = undefined;
          }
        } catch (error) {
          if (populate) loadingError = error;
          throw error;
        }
      });
      queue = operation.catch(() => {});
      operation.then(() => done(null), done);
    };

    return register(async () => {
      await queue;
      if (loadingError) throw loadingError;
      if (loaded) await new Promise((resolve, reject) => {
        type.syncfs(mount, false, error => error ? reject(error) : resolve());
      });
    });
  }

  function autosave() {
    if (!pending && callbacks.size) void flush().catch(error => console.warn("Game storage flush failed.", error));
  }

  window.zaplyPortSaves = { register, watchMount, flush };
  setInterval(() => { if (!document.hidden) autosave(); }, SAVE_INTERVAL_MS);
  document.addEventListener("visibilitychange", () => { if (document.hidden) autosave(); });
  window.addEventListener("pagehide", autosave);
})();
