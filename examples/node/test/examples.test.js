import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { ReviewLake } from "reviewlake";
import { addBusiness, csvRows } from "../get-reviews.js";
import { sync } from "../sync-reviews.js";
import { createApp } from "../webhook.js";

const SECRET = "test-secret";
const LINK = "https://www.tripadvisor.com/Hotel_Review-g1-d2-Reviews-x.html";

const review = (review_id, changes = {}) => ({
  review_id,
  publisher: "tripadvisor.com",
  rating: 5,
  text: "Lovely stay",
  author_name: "Anita R.",
  posted_at: "2026-11-21T09:14:03Z",
  owner_responses: [],
  ...changes,
});

const page = (data, cursor = null) => ({ data, has_more: cursor !== null, next_cursor: cursor });

/** A client answered from `replies`, with what it asked in `requests`. */
function fakeApi(...replies) {
  const requests = [];
  const fetch = async (url, init) => {
    requests.push({ query: Object.fromEntries(new URL(url).searchParams), body: init.body && JSON.parse(init.body) });
    return Response.json(replies.shift());
  };
  return { client: new ReviewLake({ apiKey: "test", fetch }), requests };
}

test("adds a business by its Tripadvisor link", async () => {
  const { client, requests } = fakeApi({ location_id: "loc_1" });
  await addBusiness(client, "hotel-042", LINK, "Harbour View Hotel", "1 Harbour Road", "Lisbon", "PT");
  assert.deepEqual(requests[0].body, {
    client_reference_id: "hotel-042",
    name: "Harbour View Hotel",
    address: { line1: "1 Harbour Road", city: "Lisbon", country: "PT" },
    listings: [{ publisher: "tripadvisor.com", url: LINK }],
    history_months: 12,
  });
});

test("exports every page as CSV", async () => {
  const first = review("rev_1", { text: 'Said "hi", left', owner_responses: [{ text: "Thank you!" }] });
  const { client, requests } = fakeApi(page([first], "next"), page([review("rev_2", { text: null })]));
  const rows = [];
  for await (const row of csvRows(client, "hotel-042")) rows.push(row);
  assert.equal(rows[1], 'rev_1,2026-11-21T09:14:03Z,5,Anita R.,"Said ""hi"", left",Thank you!');
  assert.equal(rows[2], "rev_2,2026-11-21T09:14:03Z,5,Anita R.,,");
  assert.equal(requests[0].query.publisher, "tripadvisor.com");
  assert.equal(requests[1].query.cursor, "next");
});

test("sync continues after the last review", async () => {
  const state = join(mkdtempSync(join(tmpdir(), "reviews-")), "last");
  const { client, requests } = fakeApi(page([review("rev_1"), review("rev_2")]), page([]));
  assert.equal(await sync(client, async () => {}, state), 2);
  assert.equal(await sync(client, async () => {}, state), 0);
  assert.equal(requests[0].query.starting_after, undefined);
  assert.equal(requests[1].query.starting_after, "rev_2");
});

async function post(event, secret = SECRET) {
  const saved = [];
  const { client } = fakeApi();
  const app = createApp({ client, secret: SECRET, save: async (r) => saved.push(r.review_id) });
  const server = app.listen(0);
  await new Promise((resolve) => server.once("listening", resolve));
  const body = JSON.stringify(event);
  const now = Math.floor(Date.now() / 1000);
  const digest = createHmac("sha256", secret).update(`${now}.${body}`).digest("hex");
  try {
    const res = await fetch(`http://127.0.0.1:${server.address().port}/hooks/reviewlake`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "ReviewLake-Signature": `t=${now},v1=${digest}` },
      body,
    });
    await new Promise((resolve) => setImmediate(resolve));
    return { status: res.status, saved };
  } finally {
    server.closeAllConnections();
    server.close();
  }
}

test("webhook saves new reviews", async () => {
  const event = { event_type: "reviews.new", data: { reviews: [review("rev_1")], has_more: false } };
  assert.deepEqual(await post(event), { status: 200, saved: ["rev_1"] });
});

test("webhook takes an event with 100 long reviews", async () => {
  const reviews = Array.from({ length: 100 }, (_, i) => review(`rev_${i}`, { text: "Long review. ".repeat(200) }));
  const { status, saved } = await post({ event_type: "reviews.new", data: { reviews, has_more: false } });
  assert.equal(status, 200);
  assert.equal(saved.length, 100);
});

test("webhook accepts events without reviews", async () => {
  assert.deepEqual(await post({ event_type: "ping", data: {} }), { status: 200, saved: [] });
});

test("webhook refuses a wrong signature", async () => {
  const event = { event_type: "reviews.new", data: { reviews: [review("rev_1")], has_more: false } };
  assert.deepEqual(await post(event, "wrong"), { status: 400, saved: [] });
});
