export class BlocksWagers {
  constructor(storage) {
    this.storage = storage;
    this.sql = storage.sql;
    this.sql.exec("CREATE TABLE IF NOT EXISTS money (id TEXT PRIMARY KEY, earned INTEGER NOT NULL, delta INTEGER NOT NULL DEFAULT 0)");
    this.sql.exec("CREATE TABLE IF NOT EXISTS wagers (id TEXT PRIMARY KEY, a TEXT, b TEXT, stake INTEGER, expires INTEGER)");
  }
  wallet(id) {
    return [...this.sql.exec("SELECT earned, delta FROM money WHERE id = ?", id)][0];
  }
  adjust(id, delta) {
    this.sql.exec("UPDATE money SET delta = delta + ? WHERE id = ?", delta, id);
  }
  expire() {
    for (const { id, a, b, stake } of [...this.sql.exec("SELECT * FROM wagers WHERE expires <= ?", Date.now())]) {
      this.adjust(a, stake);
      this.adjust(b, stake);
      this.sql.exec("DELETE FROM wagers WHERE id = ?", id);
    }
  }
  sync(id, earned) {
    return this.storage.transactionSync(() => {
      this.expire();
      this.sql.exec("INSERT INTO money (id, earned) VALUES (?, ?) ON CONFLICT(id) DO UPDATE SET earned = MAX(excluded.earned, money.earned)", id, earned);
      return this.wallet(id);
    });
  }
  reserve(id, [a, b], stake) {
    return this.storage.transactionSync(() => {
      this.expire();
      for (const player of [a, b]) {
        const wallet = this.wallet(player);
        if (!wallet || wallet.earned + wallet.delta < stake) return false;
      }
      this.sql.exec("INSERT INTO wagers VALUES (?, ?, ?, ?, ?)", id, a, b, stake, Date.now() + 2 * 60 * 60 * 1000);
      this.adjust(a, -stake);
      this.adjust(b, -stake);
      return true;
    });
  }
  settle(id, winner) {
    return this.storage.transactionSync(() => {
      const wager = [...this.sql.exec("SELECT * FROM wagers WHERE id = ?", id)][0];
      if (!wager) return;
      if (winner === wager.a || winner === wager.b) this.adjust(winner, 2 * wager.stake);
      else { this.adjust(wager.a, wager.stake); this.adjust(wager.b, wager.stake); }
      this.sql.exec("DELETE FROM wagers WHERE id = ?", id);
    });
  }
}
