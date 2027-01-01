// Fetch only the reviews you don't have yet. Run it every 15 to 60 minutes.
//
// node sync-reviews.js

import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { ReviewLake } from "reviewlake";

export async function sync(client, save, stateFile = ".last_review_id") {
  const last = existsSync(stateFile) ? readFileSync(stateFile, "utf8") : undefined;
  let count = 0;
  for await (const review of client.reviews.sync(last)) {
    await save(review);
    writeFileSync(stateFile, review.review_id);
    count++;
  }
  return count;
}

// Replace this with an upsert into your database, keyed on review_id.
async function saveReview(review) {
  console.log(review.posted_at, review.publisher, review.rating, review.text);
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  console.log(await sync(new ReviewLake(), saveReview), "new reviews");
}
