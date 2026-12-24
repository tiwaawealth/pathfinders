#!/usr/bin/env python3
"""Discover recent humanitarian vacancies and queue them as unpublished drafts.

Requires RELIEFWEB_APPNAME (approved by ReliefWeb). No paid API is used.
The workflow never publishes discoveries automatically.
"""
from __future__ import annotations

import json
import os
import re
import sys
import urllib.error
import urllib.parse
import urllib.request
from datetime import date, datetime, timedelta, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
JOBS_FILE = ROOT / "jobs.json"
API_URL = "https://api.reliefweb.int/v2/jobs"
APPNAME = os.environ.get("RELIEFWEB_APPNAME", "").strip()


def clean_text(value: object) -> str:
    if not isinstance(value, str):
        return ""
    value = re.sub(r"<[^>]+>", " ", value)
    value = re.sub(r"!\[[^]]*\]\([^)]*\)", " ", value)
    value = re.sub(r"\[([^]]+)\]\([^)]+\)", r"\1", value)
    value = re.sub(r"[#*_\x60>]", "", value)
    return re.sub(r"\s+", " ", value).strip()


def iso_date(value: object) -> str:
    if not isinstance(value, str) or not value:
        return ""
    try:
        return datetime.fromisoformat(value.replace("Z", "+00:00")).date().isoformat()
    except ValueError:
        return ""


def names(value: object) -> list[str]:
    if not isinstance(value, list):
        return []
    return [str(item.get("name", "")).strip() for item in value
            if isinstance(item, dict) and item.get("name")]


def fetch_recent_jobs() -> list[dict]:
    if not APPNAME:
        raise RuntimeError(
            "RELIEFWEB_APPNAME is not configured. Request an approved appname "
            "from ReliefWeb, then add it as a GitHub Actions secret."
        )

    cutoff = (date.today() - timedelta(days=30)).isoformat()
    payload = {
        "limit": 50,
        "sort": ["date.created:desc"],
        "filter": {
            "operator": "AND",
            "conditions": [
                {"field": "status", "value": "current"},
                {"field": "date.created", "value": {"from": cutoff}},
            ],
        },
        "fields": {
            "include": [
                "id", "title", "url", "body", "how_to_apply",
                "date.created", "date.closing", "status",
                "country.name", "city.name", "source.name",
                "career_categories.name", "type.name", "experience.name",
            ]
        },
    }
    url = API_URL + "?" + urllib.parse.urlencode({"appname": APPNAME})
    request = urllib.request.Request(
        url,
        data=json.dumps(payload).encode("utf-8"),
        headers={
            "Content-Type": "application/json",
            "User-Agent": "PathfindersJobDiscovery/1.0 (vacancy discovery)",
        },
        method="POST",
    )
    try:
        with urllib.request.urlopen(request, timeout=40) as response:
            data = json.loads(response.read().decode("utf-8"))
    except urllib.error.HTTPError as exc:
        detail = exc.read().decode("utf-8", errors="replace")[:1000]
        raise RuntimeError(f"ReliefWeb API returned HTTP {exc.code}: {detail}") from exc

    return data.get("data", [])


def to_draft(record: dict) -> dict | None:
    fields = record.get("fields", {})
    title = clean_text(fields.get("title"))
    url = fields.get("url", "")
    closing = iso_date((fields.get("date") or {}).get("closing"))
    created = iso_date((fields.get("date") or {}).get("created"))
    if not title or not url.startswith("https://") or not closing:
        return None
    if closing < date.today().isoformat():
        return None

    country_names = names(fields.get("country"))
    city_names = names(fields.get("city"))
    source_names = names(fields.get("source"))
    categories = names(fields.get("career_categories"))
    types = names(fields.get("type"))
    experience = names(fields.get("experience"))

    location_parts = city_names + country_names
    location = ", ".join(dict.fromkeys(location_parts)) or "See original vacancy"
    body = clean_text(fields.get("body"))[:1800]
    apply_notes = clean_text(fields.get("how_to_apply"))
    description = body or "Review the original vacancy for the full role description."
    if apply_notes:
        description += " Application instructions: " + apply_notes[:500]

    searchable = (title + " " + description).lower()
    work_mode = "Remote" if re.search(r"\b(remote|home-based|home based)\b", searchable) else "On-site"
    category = categories[0] if categories else "Humanitarian and International Development"
    skills = categories[:6] or ["Humanitarian Work", "Research", "Programme Support"]

    return {
        "id": f"reliefweb-{record.get('id')}",
        "title": title,
        "organisation": source_names[0] if source_names else "See original vacancy",
        "employment_type": types[0] if types else "Job",
        "category": category,
        "location": location,
        "work_mode": work_mode,
        "deadline": closing,
        "application_url": url,
        "skills": skills,
        "qualifications": "Review the official vacancy for required qualifications"
            + (": " + ", ".join(experience) if experience else "."),
        "description": description,
        "featured": False,
        "status": "draft",
        "created_at": created or date.today().isoformat(),
        "nigeria_eligibility": "check",
        "eligibility_notes": "Automatically discovered. A reviewer must confirm nationality, location, visa and work-authorisation requirements.",
        "discovery_source": "ReliefWeb",
        "source_verified": False,
        "review_required": True,
    }


def main() -> int:
    current = json.loads(JOBS_FILE.read_text(encoding="utf-8"))
    jobs = current.get("jobs", [])
    existing_ids = {job.get("id") for job in jobs}
    existing_urls = {job.get("application_url") for job in jobs}
    discovered = fetch_recent_jobs()

    additions = []
    for record in discovered:
        draft = to_draft(record)
        if not draft:
            continue
        if draft["id"] in existing_ids or draft["application_url"] in existing_urls:
            continue
        additions.append(draft)
        existing_ids.add(draft["id"])
        existing_urls.add(draft["application_url"])

    if additions:
        current["jobs"] = additions + jobs
        JOBS_FILE.write_text(
            json.dumps(current, ensure_ascii=False, indent=2) + "\n",
            encoding="utf-8",
        )

    print(f"ReliefWeb records checked: {len(discovered)}")
    print(f"New draft vacancies queued: {len(additions)}")
    print("Public listings were not changed: all discoveries remain status=draft.")
    return 0


if __name__ == "__main__":
    try:
        sys.exit(main())
    except Exception as error:
        print(f"Discovery failed: {error}", file=sys.stderr)
        sys.exit(1)
