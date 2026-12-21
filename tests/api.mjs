import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
function client() {
  let cookie = "";
  return async (path, body, status = 200) => {
    const response = await fetch("http://127.0.0.1:8080/api/" + path, {
      method: body ? "POST" : "GET",
      headers: { cookie, "X-Market": "1", "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const data = await response.json();
    assert.equal(response.status, status, JSON.stringify(data));
    cookie = response.headers.get("set-cookie")?.split(";")[0] || cookie;
    return data;
  };
}
test("health reports the running release and catalog readiness", async () => {
  const status = await client()("health");
  assert.equal(status.status, "ok");
  assert.equal(status.revision, process.env.REVISION || "local");
});
test("search, filter, sort and compare", async () => {
  const get = client();
  const home = await get("home");
  assert.equal(home.blocks.length, 2);
  assert.equal(home.banners.length, 5);
  for (const banner of home.banners) {
    const game = await get("product/" + banner.id);
    assert.equal(banner.price, game.offers[0].cents);
    assert.equal(banner.title, game.title);
  }
  assert.equal((await get("store?q=elden+rng")).games[0].title, "Elden Ring");
  assert.equal((await get("store?q=cyber")).games[0].title, "Cyberpunk 2077");
  assert.equal((await get("store?q=zzzzzz")).games.length, 0);
  const games = (
    await get("store?platform=Steam&region=GLOBAL&max=10&sort=low")
  ).games;
  assert.ok(games.length >= 2);
  games.forEach((g, i) =>
    assert.ok(
      g.platform === "Steam" &&
        g.region === "GLOBAL" &&
        g.price <= 1000 &&
        (!i || games[i - 1].price <= g.price),
    ),
  );
  assert.equal((await get("product/" + games[0].id)).offers.length, 3);
});
test("card labels, skipped words and unrelated terms", async () => {
  const get = client();
  for (const [q, title] of [
    ["Elden Ring Steam Key", "Elden Ring"],
    ["god war", "God of War"],
    ["red redemption", "Red Dead Redemption 2"],
    ["hads", "Hades"],
  ]) {
    assert.equal(
      (await get("store?q=" + encodeURIComponent(q))).games[0]?.title,
      title,
    );
  }
  for (const q of ["key", "Elden Ring Xbox Key", "god zzzzzz"])
    assert.deepEqual((await get("store?q=" + encodeURIComponent(q))).games, []);
  const { games } = await get("store");
  for (const game of games) {
    const q = game.title + " " + game.platform + " Key";
    assert.equal(
      (await get("store?q=" + encodeURIComponent(q))).games[0]?.id,
      game.id,
      q,
    );
  }
});
test("protected checkout, rollback, retries and ownership", async () => {
  const a = client(),
    b = client();
  const user = { email: randomUUID() + "@example.com", password: randomUUID() };
  const purchase = {
    expectedEmail: user.email,
    token: randomUUID(),
    ids: [10915000, 11453600],
    total: 2698,
  };
  await a("checkout", purchase, 401);
  await a("orders", undefined, 401);
  await a("register", user);
  await b("register", user, 409);
  await a("checkout", { ...purchase, expectedEmail: "other@example.com" }, 409);
  await a("checkout", { ...purchase, expectedEmail: undefined }, 409);
  const conflict = await a("checkout", { ...purchase, total: 1 }, 409);
  assert.deepEqual(conflict.prices, { 10915000: 1899, 11453600: 799 });
  await a("checkout", { ...purchase, token: [] }, 400);
  await a("store?q[]=abc", undefined, 400);
  await a("store?max=abc", undefined, 400);
  await a("login", { email: [] }, 400);
  await a("checkout", { ...purchase, ids: [10915000, 0] }, 409);
  assert.deepEqual(await a("orders"), []);
  const order = await a("checkout", { ...purchase, cents: 1, prices: [1, 1] });
  await a("checkout", { ...purchase, ids: [11453600], total: 799 }, 409);
  await a("checkout", { ...purchase, total: 1 }, 409);
  assert.deepEqual(
    await a("checkout", { ...purchase, ids: [...purchase.ids].reverse() }),
    order,
  );
  assert.deepEqual(await a("checkout", purchase), order);
  const items = await a("orders");
  assert.equal(items.length, 2);
  assert.deepEqual(
    items.map((i) => i.cents).sort((a, b) => a - b),
    [799, 1899],
  );
  assert.ok(items[0].code !== items[1].code);
  await a("logout", {});
  await a("orders", undefined, 401);
  await b("register", { ...user, email: randomUUID() + "@example.com" });
  assert.deepEqual(await b("orders"), []);
  await a("login", user);
  assert.deepEqual(
    (await a("orders")).map((i) => i.code).sort(),
    items.map((i) => i.code).sort(),
  );
});

test("unknown routes do not challenge guests", async () => {
  const request = client();
  await request("nonexistent", undefined, 404);
  await request("nonexistent", {}, 404);
  await request("product/999999", undefined, 404);
  await request("orders", undefined, 401);
});

test("store query contract and seeded search examples", async () => {
  const get = client();
  await get("store?sort=drop", undefined, 400);
  const games = async (query) => (await get("store?" + query)).games;
  const all = await games("sort=relevance");
  assert.equal(all.length, 12);
  for (const [q, title] of [
    ["eldn rng", "Elden Ring"],
    ["cyberpnuk", "Cyberpunk 2077"],
    ["red ded", "Red Dead Redemption 2"],
  ]) {
    assert.equal((await games("q=" + encodeURIComponent(q)))[0]?.title, title);
  }
  assert.deepEqual(await games("q=%25"), []);
  const rpg = await games("genre=RPG");
  assert.ok(rpg.length && rpg.every((g) => g.genre === "RPG"));
  for (const [sort, compare] of [
    ["low", (a, b) => a.price - b.price],
    ["high", (a, b) => b.price - a.price],
    ["title", (a, b) => a.title.localeCompare(b.title, "en")],
  ]) {
    assert.deepEqual(await games("sort=" + sort), [...all].sort(compare));
  }
});

test("response headers, request origin and session cookie removal", async () => {
  const base = "http://127.0.0.1:8080";
  for (const path of ["/", "/api/me", "/missing"]) {
    const headers = (await fetch(base + path)).headers;
    const csp = headers.get("content-security-policy");
    assert.match(csp, /script-src 'self'/);
    assert.match(csp, /frame-ancestors 'none'/);
    assert.equal(headers.get("x-content-type-options"), "nosniff");
  }
  const logout = (headers) =>
    fetch(base + "/api/logout", {
      method: "POST",
      headers,
      body: "{}",
    });
  const valid = {
    "Content-Type": "application/json",
    "X-Market": "1",
    Origin: base,
  };
  assert.equal((await logout({})).status, 403);
  assert.equal(
    (await logout({ ...valid, Origin: "https://other.invalid" })).status,
    403,
  );
  assert.equal(
    (await logout({ ...valid, "Sec-Fetch-Site": "cross-site" })).status,
    403,
  );
  assert.equal(
    (await logout({ ...valid, "Content-Type": "text/plain" })).status,
    415,
  );
  const response = await logout(valid);
  assert.equal(response.status, 200);
  assert.match(response.headers.get("set-cookie"), /Max-Age=0/i);
});

test("registration quota returns a bounded retry delay", async () => {
  const email = randomUUID() + "@example.com";
  const request = () =>
    fetch("http://127.0.0.1:8080/api/register", {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Market": "1" },
      body: JSON.stringify({ email, password: randomUUID() }),
    });
  assert.equal((await request()).status, 200);
  for (let i = 0; i < 3; i++) assert.equal((await request()).status, 409);
  const rejected = await request();
  assert.equal(rejected.status, 429);
  const seconds = Number(rejected.headers.get("retry-after"));
  assert.ok(seconds > 0 && seconds <= 60);
});
