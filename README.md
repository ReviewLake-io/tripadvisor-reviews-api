# Tripadvisor Reviews API: get Tripadvisor reviews in Python and Node (no scraping)

[![CI](https://github.com/ReviewLake-io/tripadvisor-reviews-api/actions/workflows/ci.yml/badge.svg)](https://github.com/ReviewLake-io/tripadvisor-reviews-api/actions/workflows/ci.yml)
[![PyPI](https://img.shields.io/pypi/v/reviewlake?label=PyPI&color=2f5bea)](https://pypi.org/project/reviewlake/)
[![npm](https://img.shields.io/npm/v/reviewlake?label=npm&color=2f5bea)](https://www.npmjs.com/package/reviewlake)

Send the Tripadvisor link of a hotel, restaurant or attraction. You get its public reviews as JSON, then each new one
as it's found. There's no scraper to run. The examples use the
[ReviewLake reviews API](https://reviewlake.io/sources/tripadvisor-reviews-api?utm_source=github&utm_medium=tripadvisor-reviews-api).

**[Get an API key](https://reviewlake.io/contact?utm_source=github&utm_medium=tripadvisor-reviews-api)** · [Docs](https://docs.reviewlake.io/?utm_source=github&utm_medium=tripadvisor-reviews-api) · [Python examples](examples/python) · [Node examples](examples/node)

30 days free, on up to 5 locations across 3 review sites. No card needed.

## What you get

- **Any public Tripadvisor listing**, not only ones you manage.
- **Past reviews first**: the last 12 months are included, and older years can be added.
- **Then only what's new**: new reviews, edits and owner replies, by API or signed webhook.
- **One format for 50+ review sites**, so Google or Booking.com needs no new code.

## Quick start

```sh
export REVIEWLAKE_API_KEY="your key"
```

### Python

```sh
pip install reviewlake
```

```python
from reviewlake import ReviewLake

client = ReviewLake()  # reads REVIEWLAKE_API_KEY

client.locations.create(
    client_reference_id="hotel-042",  # your own ID
    name="Harbour View Hotel",
    address={"line1": "1 Harbour Road", "city": "Lisbon", "country": "PT"},
    listings=[{"publisher": "tripadvisor.com", "url": "https://www.tripadvisor.com/Hotel_Review-…"}],
    history_months=12,
)

# Past reviews load in the background: minutes, or up to 40 for a large hotel. Then:
for review in client.reviews.iterate(client_reference_id="hotel-042", publisher="tripadvisor.com"):
    print(review["posted_at"], review["rating"], review["text"])
```

### Node.js

```sh
npm install reviewlake
```

```js
import { ReviewLake } from "reviewlake";

const client = new ReviewLake(); // reads REVIEWLAKE_API_KEY

await client.locations.create({
  client_reference_id: "hotel-042", // your own ID
  name: "Harbour View Hotel",
  address: { line1: "1 Harbour Road", city: "Lisbon", country: "PT" },
  listings: [{ publisher: "tripadvisor.com", url: "https://www.tripadvisor.com/Hotel_Review-…" }],
  history_months: 12,
});

// Past reviews load in the background: minutes, or up to 40 for a large hotel. Then:
const reviews = client.reviews.iterate({ client_reference_id: "hotel-042", publisher: "tripadvisor.com" });
for await (const review of reviews) {
  console.log(review.posted_at, review.rating, review.text);
}
```

## Tripadvisor review fields

```json
{
  "review_id": "rev_0356Kq2xV9mTnB4pLw7RcZ",
  "publisher": "tripadvisor.com",
  "publisher_review_id": "1000000001",
  "client_reference_id": "hotel-042",
  "rating": 4.0,
  "text": "Lovely stay. Breakfast on the terrace was the best part.",
  "author_name": "Helen W.",
  "posted_at": "2026-11-21T09:14:03Z",
  "owner_responses": [
    { "author_name": "Harbour View Hotel", "text": "Thank you, Helen!", "posted_at": "2026-11-22T08:00:00Z" }
  ],
  "updated_at": "2026-11-23T06:00:12Z"
}
```

This is a made-up review with the main fields.

| Field | What it is |
|---|---|
| `review_id` | Stays the same when the review is edited. Save reviews by it. |
| `publisher_review_id` | Tripadvisor's own ID for the review. |
| `rating` | 1 to 5, as Tripadvisor shows it. Every site is on the same 0 to 5 scale. |
| `text` | The review as Tripadvisor shows it. |
| `author_name` | The reviewer's display name. |
| `posted_at` | When it was posted, in UTC. |
| `owner_responses` | The business's replies, with their dates. |
| `updated_at` | When we last saw it change. |

You also get your own metadata: see [Review data](https://docs.reviewlake.io/guides/review-data?utm_source=github&utm_medium=tripadvisor-reviews-api). Review titles, sub-ratings, travel dates, photos and reviewer profiles aren't included.

## Pagination

`reviews.iterate` fetches every page for you. To page yourself, send `next_cursor` back as `cursor`:

```python
cursor = None
while True:
    page = client.reviews.list(client_reference_id="hotel-042", limit=500, cursor=cursor)
    save(page.data)  # your own code
    if not page.has_more:
        break
    cursor = page.next_cursor
```

To fetch only reviews you don't have yet, pass the last `review_id` you saved to `reviews.sync`. See
[`sync_reviews.py`](examples/python/sync_reviews.py) and [`sync-reviews.js`](examples/node/sync-reviews.js).

## Get new Tripadvisor reviews by webhook

```python
webhook = client.webhooks.create(
    "https://your-app.example/hooks/reviewlake",
    ["listing.history_loaded", "reviews.new", "reviews.updated"],
)
print(webhook["secret"])  # shown once: store it next to your API key
```

[`webhook.py`](examples/python/webhook.py) (FastAPI) and [`webhook.js`](examples/node/webhook.js) (Express) check the
signature, answer, then handle the reviews. More in
[Review delivery](https://docs.reviewlake.io/guides/webhooks?utm_source=github&utm_medium=tripadvisor-reviews-api).

## FAQ

### How do I scrape Tripadvisor reviews with Python?

You don't have to. A Tripadvisor scraper is code you have to run, and fix when the page changes. With an API you send
the listing's link and read JSON, as in the [quick start](#quick-start).

### Does Tripadvisor have its own reviews API?

Yes, called Terra. It draws from a limited pool of each location's recent reviews, and by default you can't store them.
It replaced the Content API, whose keys were deprecated on 31 August 2026. Our guide covers
[Terra's price, keys and limits](https://reviewlake.io/blog/tripadvisor-api?utm_source=github&utm_medium=tripadvisor-reviews-api).

### Can I get reviews of restaurants and attractions too?

Yes. Send the `Restaurant_Review` or `Attraction_Review` link in the same way as a hotel's.

### Can I reply to Tripadvisor reviews?

Not through this API. You can read the owner's replies, but Tripadvisor reviews are read-only.

### How much does it cost?

From $0.18 a month for a listing checked once a day, less from 1,000 listings, with a $49 monthly minimum. Reviews are
free. Older history is a one-off $0.50 per listing per extra year. Tax is extra. See
[Pricing](https://docs.reviewlake.io/guides/pricing?utm_source=github&utm_medium=tripadvisor-reviews-api).

### Can I export Tripadvisor reviews to CSV?

Yes: `python get_reviews.py read hotel-042 > reviews.csv`, or `node get-reviews.js read hotel-042 > reviews.csv`.

## Run the examples

| Example | Python | Node.js |
|---|---|---|
| Add a business and export its reviews | [`get_reviews.py`](examples/python/get_reviews.py) | [`get-reviews.js`](examples/node/get-reviews.js) |
| Fetch only new reviews | [`sync_reviews.py`](examples/python/sync_reviews.py) | [`sync-reviews.js`](examples/node/sync-reviews.js) |
| Receive new reviews by webhook | [`webhook.py`](examples/python/webhook.py) | [`webhook.js`](examples/node/webhook.js) |

```sh
cd examples/python
pip install -r requirements.txt
python get_reviews.py add hotel-042 "https://www.tripadvisor.com/Hotel_Review-…" "Harbour View Hotel" "1 Harbour Road" Lisbon PT
python get_reviews.py read hotel-042 > reviews.csv
pytest        # offline, no key needed
```

```sh
cd examples/node
npm install
node get-reviews.js add hotel-042 "https://www.tripadvisor.com/Hotel_Review-…" "Harbour View Hotel" "1 Harbour Road" Lisbon PT
node get-reviews.js read hotel-042 > reviews.csv
npm test      # offline, no key needed
```

## More

- [Tripadvisor reviews API](https://reviewlake.io/sources/tripadvisor-reviews-api?utm_source=github&utm_medium=tripadvisor-reviews-api): coverage, limits and costs
- [google-reviews-api](https://github.com/ReviewLake-io/google-reviews-api): the same guide for Google reviews
- [reviewlake-python](https://github.com/ReviewLake-io/reviewlake-python) and [reviewlake-node](https://github.com/ReviewLake-io/reviewlake-node): the SDKs
- Questions? [hello@reviewlake.io](mailto:hello@reviewlake.io)

ReviewLake is not affiliated with Tripadvisor. [MIT licence](LICENSE).
