#!/usr/bin/env python3
"""Validate Pathfinders listings before they are deployed. Uses only Python stdlib."""
import json
import re
import sys
from datetime import date
from pathlib import Path
from urllib.parse import urlparse

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / "jobs.json"
ELIGIBILITY = {"eligible", "check", "restricted", "not_eligible"}
STATUSES = {"draft", "published", "archived"}
WORK_MODES = {"Remote", "Hybrid", "On-site"}

def validate(data):
    errors, warnings = [], []
    jobs = data.get("jobs") if isinstance(data, dict) else None
    if not isinstance(jobs, list):
        return ["jobs.json must contain a top-level jobs array"], warnings

    seen_ids, seen_urls = set(), set()
    for i, job in enumerate(jobs, start=1):
        prefix = f"Job #{i}"
        if not isinstance(job, dict):
            errors.append(f"{prefix}: record must be an object")
            continue

        for field in ("id", "title", "organisation", "employment_type", "location",
                      "deadline", "application_url", "description"):
            if not str(job.get(field, "")).strip():
                errors.append(f"{prefix}: missing required field '{field}'")

        job_id = str(job.get("id", "")).strip()
        if job_id and job_id in seen_ids:
            errors.append(f"{prefix} ({job_id}): duplicate id")
        seen_ids.add(job_id)

        url = str(job.get("application_url", "")).strip()
        parsed = urlparse(url)
        if parsed.scheme != "https" or not parsed.netloc:
            errors.append(f"{prefix} ({job_id}): application_url must be a valid HTTPS URL")
        if url and url in seen_urls:
            errors.append(f"{prefix} ({job_id}): duplicate application URL")
        seen_urls.add(url)

        deadline = str(job.get("deadline", "")).strip()
        try:
            if date.fromisoformat(deadline).isoformat() != deadline:
                raise ValueError()
        except ValueError:
            errors.append(f"{prefix} ({job_id}): deadline must be a real YYYY-MM-DD date")

        status = job.get("status")
        if status not in STATUSES:
            errors.append(f"{prefix} ({job_id}): status must be draft, published or archived")

        eligibility = job.get("nigeria_eligibility", "check")
        if eligibility not in ELIGIBILITY:
            errors.append(f"{prefix} ({job_id}): invalid nigeria_eligibility '{eligibility}'")
        if eligibility in ELIGIBILITY and not str(job.get("eligibility_notes", "")).strip():
            errors.append(f"{prefix} ({job_id}): add eligibility_notes for applicant clarity")

        if job.get("work_mode") and job["work_mode"] not in WORK_MODES:
            warnings.append(f"{prefix} ({job_id}): non-standard work_mode '{job['work_mode']}'")

        if status == "published" and deadline:
            try:
                if date.fromisoformat(deadline) < date.today():
                    warnings.append(f"{prefix} ({job_id}): published listing has an expired deadline")
            except ValueError:
                pass

        if status == "published" and eligibility == "check":
            warnings.append(f"{prefix} ({job_id}): Nigerian eligibility still needs checking")

    return errors, warnings

def main():
    try:
        data = json.loads(DATA.read_text(encoding="utf-8"))
    except Exception as exc:
        print(f"FAIL: Could not read jobs.json: {exc}")
        return 1

    errors, warnings = validate(data)
    for warning in warnings:
        print(f"WARNING: {warning}")
    if errors:
        for error in errors:
            print(f"ERROR: {error}")
        print(f"\nValidation failed: {len(errors)} error(s), {len(warnings)} warning(s).")
        return 1

    print(f"PASS: {len(data['jobs'])} opportunity record(s) passed structural validation.")
    print(f"Review warnings: {len(warnings)}. Warnings do not block deployment.")
    return 0

if __name__ == "__main__":
    sys.exit(main())
