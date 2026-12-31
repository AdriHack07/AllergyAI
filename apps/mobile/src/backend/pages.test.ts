import { allRows } from "./pages";

const rows = Array.from({ length: 2500 }, (_, i) => i);
/** A server that gives at most `limit` rows per request. */
const server = (limit: number) => (from: number, to: number) =>
  Promise.resolve({
    data: rows.slice(from, Math.min(to + 1, from + limit)),
    error: null,
    count: rows.length,
  });

describe("allRows", () => {
  it("reads every page, also when the server's limit is lower", async () => {
    expect((await allRows(server(1000))).data).toEqual(rows);
    expect((await allRows(server(700))).data).toEqual(rows);
  });

  it("stops at the first error", async () => {
    const reply = await allRows(() =>
      Promise.resolve({ data: null, error: "down", count: null }),
    );
    expect(reply).toEqual({ data: null, error: "down" });
  });
});
