import type { ProviderAccount, Runner } from "@diwan/contracts";

type InventoryResult<T> = { status: "ready"; items: T[] } | { status: "error" };

interface InventorySource {
  runners: () => Promise<Runner[]>;
  accounts: () => Promise<ProviderAccount[]>;
}

interface InventoryUpdates {
  onRunners: (result: InventoryResult<Runner>) => void;
  onAccounts: (result: InventoryResult<ProviderAccount>) => void;
}

interface InventoryRefresh {
  load(): Promise<void>;
  recordRunner(runner: Runner): Promise<void>;
  recordAccount(account: ProviderAccount): void;
}

function createInventoryList<T extends { id: string }>(
  fetchItems: () => Promise<T[]>,
  onResult: (result: InventoryResult<T>) => void,
) {
  let pending: Map<string, T> | undefined;

  async function load(): Promise<void> {
    const received = new Map<string, T>();
    pending = received;
    const items = await fetchItems().catch(() => null);
    if (pending !== received) return;
    pending = undefined;
    if (items === null) {
      onResult({ status: "error" });
      return;
    }
    const merged = new Map(items.map((item) => [item.id, item]));
    for (const [id, item] of received) merged.set(id, item);
    onResult({ status: "ready", items: [...merged.values()] });
  }

  return {
    load,
    record: (item: T) => {
      pending?.set(item.id, item);
    },
  };
}

/** Keep both lists independent and preserve updates that arrive while a request is pending. */
export function createInventoryRefresh(
  source: InventorySource,
  updates: InventoryUpdates,
): InventoryRefresh {
  const runners = createInventoryList(source.runners, updates.onRunners);
  const accounts = createInventoryList(source.accounts, updates.onAccounts);
  return {
    load: async () => {
      await Promise.all([runners.load(), accounts.load()]);
    },
    recordRunner: async (runner) => {
      // The event reports both disconnections and revocations as offline.
      if (runner.state === "offline") {
        await runners.load();
      } else {
        runners.record(runner);
      }
    },
    recordAccount: accounts.record,
  };
}
