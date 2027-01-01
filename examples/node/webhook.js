// Receive new Tripadvisor reviews by webhook.
//
// export REVIEWLAKE_WEBHOOK_SECRET="rl_whsec_…"
// node webhook.js

import { pathToFileURL } from "node:url";
import express from "express";
import { parseEvent, ReviewLake } from "reviewlake";

export function createApp({ client, secret, save }) {
  const app = express();
  // An event carries up to 100 reviews, which can be more than Express's default limit of 100 KB.
  const body = express.raw({ type: "application/json", limit: "5mb" });
  app.post("/hooks/reviewlake", body, (req, res) => {
    let event;
    try {
      event = parseEvent(req.body, req.get("ReviewLake-Signature"), secret);
    } catch {
      return res.sendStatus(400);
    }
    res.sendStatus(200); // answer within 10 seconds, then do the work
    handle(event).catch(console.error);
  });

  async function handle(event) {
    for await (const review of client.events.reviews(event)) await save(review);
  }
  return app;
}

// Replace this with an upsert into your database, keyed on review_id.
async function saveReview(review) {
  console.log(review.posted_at, review.publisher, review.rating, review.text);
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const secret = process.env.REVIEWLAKE_WEBHOOK_SECRET;
  if (!secret) throw new Error("Set REVIEWLAKE_WEBHOOK_SECRET.");
  createApp({ client: new ReviewLake(), secret, save: saveReview }).listen(process.env.PORT ?? 8000);
}
