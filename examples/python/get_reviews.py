r"""Add a hotel, restaurant or attraction by its Tripadvisor link, then export its reviews as CSV.

python get_reviews.py add hotel-042 "https://www.tripadvisor.com/Hotel_Review-…" \
    "Harbour View Hotel" "1 Harbour Road" Lisbon PT
python get_reviews.py read hotel-042 > reviews.csv
"""

import csv
import sys

from reviewlake import APIError, ReviewLake

TRIPADVISOR = "tripadvisor.com"
COLUMNS = ["review_id", "posted_at", "rating", "author_name", "text", "owner_reply"]


def add_business(client, reference, url, name, street, city, country):
    return client.locations.create(
        client_reference_id=reference,
        name=name,
        address={"line1": street, "city": city, "country": country},  # two-letter country code
        listings=[{"publisher": TRIPADVISOR, "url": url}],
        history_months=12,  # included; older years have a one-off price
    )


def write_csv(client, reference, out):
    writer = csv.DictWriter(out, COLUMNS, extrasaction="ignore")
    writer.writeheader()
    count = 0
    for review in client.reviews.iterate(client_reference_id=reference, publisher=TRIPADVISOR):
        replies = review["owner_responses"]
        writer.writerow({**review, "owner_reply": replies[0]["text"] if replies else ""})
        count += 1
    return count


def main(args):
    match args:
        case ["add", reference, url, name, street, city, country]:
            location = add_business(ReviewLake(), reference, url, name, street, city, country)
            print(f"Added {location['location_id']}. Its reviews load in the background.")
        case ["read", reference]:
            count = write_csv(ReviewLake(), reference, sys.stdout)
            print(f"{count} reviews", file=sys.stderr)
        case _:
            sys.exit(__doc__)


if __name__ == "__main__":
    try:
        main(sys.argv[1:])
    except APIError as error:  # e.g. no business with that ID yet
        sys.exit(str(error))
