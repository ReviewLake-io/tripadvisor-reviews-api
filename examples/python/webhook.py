"""Receive new Tripadvisor reviews by webhook.

export REVIEWLAKE_WEBHOOK_SECRET="rl_whsec_…"
uvicorn webhook:app --port 8000
"""

import os

from fastapi import BackgroundTasks, FastAPI, Request, Response
from reviewlake import ReviewLake, WebhookSignatureError, parse_event

app = FastAPI()


@app.post("/hooks/reviewlake")
async def receive(request: Request, background: BackgroundTasks):
    try:
        event = parse_event(
            await request.body(),
            request.headers.get("ReviewLake-Signature"),
            os.environ["REVIEWLAKE_WEBHOOK_SECRET"],
        )
    except WebhookSignatureError:
        return Response(status_code=400)
    background.add_task(handle, event)  # answer within 10 seconds, then do the work
    return Response(status_code=200)


def handle(event):
    if "reviews" not in event["data"]:
        return
    for review in ReviewLake().events.reviews(event):
        save_review(review)


def save_review(review):
    """Replace this with an upsert into your database, keyed on review_id."""
    print(review["posted_at"], review["publisher"], review["rating"], review["text"])
