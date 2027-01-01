"""Fetch only the reviews you don't have yet. Run it every 15 to 60 minutes.

python sync_reviews.py
"""

from pathlib import Path

from reviewlake import ReviewLake

STATE = Path(".last_review_id")


def sync(client, save, state=STATE):
    last = state.read_text() if state.exists() else None
    count = 0
    for review in client.reviews.sync(last):
        save(review)
        state.write_text(review["review_id"])
        count += 1
    return count


def save_review(review):
    """Replace this with an upsert into your database, keyed on review_id."""
    print(review["posted_at"], review["publisher"], review["rating"], review["text"])


if __name__ == "__main__":
    print(sync(ReviewLake(), save_review), "new reviews")
