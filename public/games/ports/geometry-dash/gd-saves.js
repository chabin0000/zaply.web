(() => {
  const storeName = "files";
  const primaryFiles = new Set(["CCGameManager.dat", "CCLocalLevels.dat"]);
  let saveInFlight;
  let receiveSaveWrite;

  function saveFileName(path) {
    const name = String(path).replaceAll("\\", "/").split("/").at(-1);
    const match = /^CC(GameManager|LocalLevels)([23]?)\.dat(\.bak)?$/i.exec(name);
    if (!match) return null;
    const base = match[1].toLowerCase() === "gamemanager" ? "CCGameManager" : "CCLocalLevels";
    return base + match[2] + ".dat" + (match[3] ? ".bak" : "");
  }

  function openDatabase() {
    return new Promise((resolve, reject) => {
      const request = indexedDB.open("gdwasm_saves", 1);
      request.onupgradeneeded = () => request.result.createObjectStore(storeName);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
      request.onblocked = () => reject(new Error("지오메트리 대시 저장소를 열 수 없어요."));
    });
  }

  async function withStore(mode, operation) {
    const db = await openDatabase();
    try {
      return await new Promise((resolve, reject) => {
        const transaction = db.transaction(storeName, mode);
        const result = operation(transaction.objectStore(storeName));
        transaction.oncomplete = () => resolve(result);
        transaction.onabort = () => reject(transaction.error || new Error("지오메트리 대시 저장에 실패했어요."));
      });
    } finally {
      db.close();
    }
  }

  async function restore(fs) {
    const { keys, values } = await withStore("readonly", store => ({
      keys: store.getAllKeys(),
      values: store.getAll(),
    }));
    const saves = new Map();
    keys.result.forEach((key, index) => {
      const name = saveFileName(key);
      if (!name || values.result[index] == null) return;
      if (!saves.has(name) || key === "AppData/" + name) saves.set(name, values.result[index]);
    });
    for (const [name, value] of saves) {
      const bytes = ArrayBuffer.isView(value)
        ? new Uint8Array(value.buffer, value.byteOffset, value.byteLength)
        : new Uint8Array(value);
      // The native callback names files under AppData, but Cocos reads and
      // rotates them in the /Resources working directory in this web build.
      fs.writeFile("/Resources/" + name, bytes);
    }
  }

  function write(path, bytes) {
    const transaction = withStore("readwrite", store => store.put(bytes, path));
    const name = saveFileName(path);
    if (primaryFiles.has(name)) receiveSaveWrite?.(name, transaction);
    void transaction.catch(error => console.warn("Geometry Dash save failed.", error));
  }

  function flush() {
    const engine = window.Module;
    if (!window.__gdGameStarted || !engine?._gd_frames_get?.()) return Promise.resolve();
    if (saveInFlight) return saveInFlight;

    // The request posts work to the next game frame. Both native callbacks
    // and their separate IndexedDB transactions must finish before exit.
    let timeout;
    saveInFlight = new Promise((resolve, reject) => {
      const writes = new Map();
      timeout = setTimeout(() => reject(new Error("지오메트리 대시 저장 응답을 받지 못했어요.")), 6000);
      receiveSaveWrite = (name, transaction) => {
        writes.set(name, transaction);
        if (writes.size === primaryFiles.size) {
          receiveSaveWrite = undefined;
          Promise.all(writes.values()).then(resolve, reject);
        }
      };
      Promise.resolve(engine._gd_request_save()).catch(reject);
    }).finally(() => {
      clearTimeout(timeout);
      receiveSaveWrite = undefined;
      saveInFlight = undefined;
    });
    return saveInFlight;
  }

  window.zaplyGeometryDashSaves = { restore, write, flush };
  window.zaplyPortSaves?.register(flush);
})();
