import { SnapshotRequests, type SnapshotOutcome } from "./snapshotRequests";

function setup(outcomes: SnapshotOutcome[]) {
  const calls: string[] = [];
  const requests = new SnapshotRequests((id) => {
    calls.push(id);
    const outcome = outcomes.shift();
    return outcome
      ? Promise.resolve(outcome)
      : Promise.reject(new Error("offline"));
  });
  const changed = jest.fn();
  requests.onChange(changed);
  return { requests, calls, changed };
}

describe("context snapshot requests", () => {
  it("tells listeners only about new snapshots", async () => {
    const { requests, changed } = setup(["stored", "unchanged"]);
    await requests.request("a");
    await requests.request("a");
    expect(changed).toHaveBeenCalledTimes(1);
  });

  it("repeats a failed or thrown call at the next catch-up, once", async () => {
    const { requests, calls } = setup(["failed"]);
    await requests.request("a");
    await requests.request("b"); // no outcome left: the call throws
    await requests.catchUp(["a", "c"]);
    expect(calls).toEqual(["a", "b", "a", "b", "c"]);
  });

  it("drops an entry from the retries once it succeeds", async () => {
    const { requests, calls } = setup(["failed", "stored"]);
    await requests.request("a");
    await requests.catchUp([]);
    await requests.catchUp([]);
    expect(calls).toEqual(["a", "a"]);
  });

  it("calls again for an edit made while a call runs", async () => {
    const { requests, calls } = setup(["stored", "stored"]);
    void requests.request("a");
    void requests.request("a");
    await requests.settled();
    expect(calls).toEqual(["a", "a"]);
  });
});
