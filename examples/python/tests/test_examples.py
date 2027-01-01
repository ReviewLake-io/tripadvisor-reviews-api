import hashlib
import hmac
import io
import json
import time
from types import SimpleNamespace

import httpx
import pytest
from fastapi.testclient import TestClient
from reviewlake import ReviewLake

import webhook
from get_reviews import add_business, write_csv
from sync_reviews import sync

SECRET = "test-secret"
LINK = "https://www.tripadvisor.com/Hotel_Review-g1-d2-Reviews-x.html"


def review(id, **changes):
    return {
        "review_id": id,
        "publisher": "tripadvisor.com",
        "rating": 5.0,
        "text": "Lovely stay",
        "author_name": "Anita R.",
        "posted_at": "2026-11-21T09:14:03Z",
        "owner_responses": [],
        **changes,
    }


def page(reviews, cursor=None):
    return {"data": reviews, "has_more": cursor is not None, "next_cursor": cursor}


@pytest.fixture
def api():
    """A client answered from `replies`, with what it asked in `requests`."""

    fake = SimpleNamespace(replies=[], requests=[])

    def answer(request):
        fake.requests.append(request)
        return httpx.Response(200, json=fake.replies.pop(0))

    http = httpx.Client(transport=httpx.MockTransport(answer))
    fake.client = ReviewLake("test", http_client=http)
    return fake


def test_adds_a_business_by_its_tripadvisor_link(api):
    api.replies = [{"location_id": "loc_1"}]
    add_business(api.client, "hotel-042", LINK, "Harbour View Hotel", "1 Harbour Road", "Lisbon", "PT")
    assert json.loads(api.requests[0].content) == {
        "client_reference_id": "hotel-042",
        "name": "Harbour View Hotel",
        "address": {"line1": "1 Harbour Road", "city": "Lisbon", "country": "PT"},
        "listings": [{"publisher": "tripadvisor.com", "url": LINK}],
        "history_months": 12,
    }


def test_exports_every_page_as_csv(api):
    reply = [{"text": "Thank you!"}]
    api.replies = [page([review("rev_1", owner_responses=reply)], "next"), page([review("rev_2", text=None)])]
    out = io.StringIO()
    assert write_csv(api.client, "hotel-042", out) == 2
    lines = out.getvalue().splitlines()
    assert lines[1] == "rev_1,2026-11-21T09:14:03Z,5.0,Anita R.,Lovely stay,Thank you!"
    assert lines[2] == "rev_2,2026-11-21T09:14:03Z,5.0,Anita R.,,"
    assert api.requests[0].url.params["publisher"] == "tripadvisor.com"
    assert api.requests[1].url.params["cursor"] == "next"


def test_sync_continues_after_the_last_review(api, tmp_path):
    state, saved = tmp_path / "last", []
    api.replies = [page([review("rev_1"), review("rev_2")]), page([])]
    assert sync(api.client, saved.append, state) == 2
    assert sync(api.client, saved.append, state) == 0
    assert "starting_after" not in api.requests[0].url.params
    assert api.requests[1].url.params["starting_after"] == "rev_2"


@pytest.fixture
def saved(monkeypatch):
    reviews = []
    monkeypatch.setenv("REVIEWLAKE_API_KEY", "test")
    monkeypatch.setenv("REVIEWLAKE_WEBHOOK_SECRET", SECRET)
    monkeypatch.setattr(webhook, "save_review", reviews.append)
    return reviews


def post(event, secret=SECRET):
    body, now = json.dumps(event).encode(), str(int(time.time()))
    digest = hmac.new(secret.encode(), f"{now}.".encode() + body, hashlib.sha256).hexdigest()
    headers = {"ReviewLake-Signature": f"t={now},v1={digest}"}
    return TestClient(webhook.app).post("/hooks/reviewlake", content=body, headers=headers)


def test_webhook_saves_new_reviews(saved):
    event = {"event_type": "reviews.new", "data": {"reviews": [review("rev_1")], "has_more": False}}
    assert post(event).status_code == 200
    assert [r["review_id"] for r in saved] == ["rev_1"]


def test_webhook_accepts_events_without_reviews(saved):
    assert post({"event_type": "ping", "data": {}}).status_code == 200
    assert saved == []


def test_webhook_refuses_a_wrong_signature(saved):
    event = {"event_type": "reviews.new", "data": {"reviews": [review("rev_1")], "has_more": False}}
    assert post(event, secret="wrong").status_code == 400
    assert saved == []
