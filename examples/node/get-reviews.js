// Add a hotel, restaurant or attraction by its Tripadvisor link, then export its reviews as CSV.
//
// node get-reviews.js add hotel-042 "https://www.tripadvisor.com/Hotel_Review-…" \
//   "Harbour View Hotel" "1 Harbour Road" Lisbon PT
// node get-reviews.js read hotel-042 > reviews.csv

import { pathToFileURL } from "node:url";
import { ReviewLake } from "reviewlake";

const TRIPADVISOR = "tripadvisor.com";
const COLUMNS = ["review_id", "posted_at", "rating", "author_name", "text", "owner_reply"];

export function addBusiness(client, reference, url, name, street, city, country) {
  return client.locations.create({
    client_reference_id: reference,
    name,
    address: { line1: street, city, country }, // two-letter country code
    listings: [{ publisher: TRIPADVISOR, url }],
    history_months: 12, // included; older years have a one-off price
  });
}

export async function* csvRows(client, reference) {
  yield COLUMNS.join(",");
  for await (const review of client.reviews.iterate({ client_reference_id: reference, publisher: TRIPADVISOR })) {
    const row = { ...review, owner_reply: review.owner_responses[0]?.text };
    yield COLUMNS.map((name) => csvCell(row[name])).join(",");
  }
}

function csvCell(value) {
  const text = String(value ?? "");
  return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

async function main([command, reference, ...business]) {
  if (command === "add" && reference && business.length === 5) {
    const location = await addBusiness(new ReviewLake(), reference, ...business);
    console.log(`Added ${location.location_id}. Its reviews load in the background.`);
  } else if (command === "read" && reference) {
    for await (const row of csvRows(new ReviewLake(), reference)) console.log(row);
  } else {
    throw new Error("Usage: node get-reviews.js add <your-id> <link> <name> <street> <city> <country> | read <your-id>");
  }
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  main(process.argv.slice(2)).catch((error) => {
    console.error(error.message); // e.g. no business with that ID yet
    process.exitCode = 1;
  });
}
