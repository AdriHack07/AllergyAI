import {
  consumeWipedFlag,
  deleteEverythingOnDevice,
  wipeAppStorage,
} from "./demoWipe";

function fakeStorage(entries: Record<string, string>) {
  const map = new Map(Object.entries(entries));
  return {
    map,
    get length() {
      return map.size;
    },
    key: (i: number) => [...map.keys()][i] ?? null,
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => {
      map.set(k, v);
    },
    removeItem: (k: string) => {
      map.delete(k);
    },
  };
}

describe("delete everything on the demo build (AAI-033)", () => {
  it("removes every app key and leaves other keys alone", () => {
    const s = fakeStorage({
      "allergyai.demo.v1.episodes": "[]",
      "allergyai.demo.v1.profile": "{}",
      "allergyai.demo.v1.report": "{}",
      "allergyai.outbox.v1": "[]",
      "other-site.key": "keep",
    });
    expect(wipeAppStorage(s)).toBe(4);
    expect([...s.map.keys()]).toEqual(["other-site.key"]);
  });

  it("is idempotent", () => {
    const s = fakeStorage({ "allergyai.demo.v1.episodes": "[]" });
    wipeAppStorage(s);
    expect(wipeAppStorage(s)).toBe(0);
  });

  it("wipes, marks the wipe once and reloads", () => {
    const localStorage = fakeStorage({ "allergyai.demo.v1.episodes": "[]" });
    const sessionStorage = fakeStorage({});
    const location = { reload: jest.fn() };
    const g = { localStorage, sessionStorage, location };
    const restart = () => {
      location.reload();
    };
    expect(deleteEverythingOnDevice(g, restart)).toBe(true);
    expect(localStorage.map.size).toBe(0);
    expect(location.reload).toHaveBeenCalledTimes(1);
    expect(consumeWipedFlag(g)).toBe(true);
    expect(consumeWipedFlag(g)).toBe(false);
  });

  it("reports failure when storage is unavailable", () => {
    const location = { reload: jest.fn() };
    expect(deleteEverythingOnDevice({}, location.reload)).toBe(false);
    expect(location.reload).not.toHaveBeenCalled();
  });

  it("keeps the flag in localStorage on a phone, which has no sessionStorage", () => {
    const localStorage = fakeStorage({ "allergyai.demo.v1.episodes": "[]" });
    const restart = jest.fn();
    expect(deleteEverythingOnDevice({ localStorage }, restart)).toBe(true);
    expect([...localStorage.map.keys()]).toEqual(["allergyai.wiped"]);
    expect(restart).toHaveBeenCalledTimes(1);
    expect(consumeWipedFlag({ localStorage })).toBe(true);
    expect(localStorage.map.size).toBe(0);
  });
});
