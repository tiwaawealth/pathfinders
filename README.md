# Pathfinders — zero-cost Netlify edition

A static global job board. Job seekers browse listings without accounts and apply on the employer's external website. The public site reads `jobs.json`; the administrator publishes by editing that file in the private-control GitHub repository. No Supabase, database, paid API, Netlify Function, or browser-side secret is required.

## Files
- `index.html`: public homepage
- `assets/styles.css`: responsive styling
- `assets/app.js`: search, filtering, expiry handling and job cards
- `jobs.json`: job listing data
- `admin.html`: administrator publishing instructions
- `netlify.toml`: Netlify publish and routing configuration

## Deploy to Netlify for free
1. Create a GitHub account and a repository named `pathfinders`. A public repository is required for this simple workflow if you use Netlify's free Git-based deployment with a public repo. Do not put secrets or private data in it. If your Netlify account supports private-repository deployment on its Free plan, a private repo is preferable.
2. Upload the contents of this folder to the repository root (not the enclosing folder).
3. Sign up at Netlify and select **Add new project** / **Import an existing project**.
4. Connect GitHub, choose the `pathfinders` repository, and authorise access only to that repository if offered.
5. Leave build command blank. Set publish directory to `.`. Deploy.
6. Netlify assigns a free `*.netlify.app` address. No custom domain is required.

## Add a job
Edit `jobs.json` in GitHub. Add an object inside the `jobs` array, separated from other objects by commas. Example:

```json
{
  "jobs": [
    {
      "id": "example-001",
      "title": "Programme Officer",
      "organisation": "Example Organisation",
      "employment_type": "Full-time",
      "category": "Development",
      "location": "Nairobi, Kenya",
      "work_mode": "Hybrid",
      "deadline": "2027-02-28",
      "application_url": "https://example.org/careers/apply",
      "skills": ["Project management", "Reporting", "Communication"],
      "qualifications": "Relevant degree and two years of experience.",
      "description": "Coordinate programme activities and reporting.",
      "featured": false,
      "status": "published",
      "created_at": "2026-12-24"
    }
  ]
}
```

Use ISO dates (`YYYY-MM-DD`). Set `status` to `draft` to keep a listing off the public site. Expired jobs are automatically hidden. Use a real employer-approved application URL. Commit the change; Netlify will rebuild automatically.

## Administrator security
- The administrator workflow is controlled by GitHub repository permissions, not by a password embedded in the website.
- For the simplest free setup, keep repository write access limited to the administrator account. Public repository contents are readable by everyone, so job data must contain only public vacancy information.
- Never commit passwords, access tokens, applicant CVs, email lists, or other personal information.

## Free-plan notes
Netlify and GitHub free-plan limits and terms can change. Monitor the account's usage dashboard and do not enable paid add-ons or billing. A free `netlify.app` subdomain avoids domain registration costs. No third-party database or API is used by this project.

## Test before launch
- Open the Netlify URL on desktop and mobile.
- Add one verified test listing and confirm it appears.
- Test search, location, type and work-mode filters.
- Test the external Apply link.
- Change the listing to `draft` and confirm it disappears.
- Set a past deadline and confirm it disappears.
- Remove the test listing before public launch if it is not a real vacancy.


## Automated vacancy discovery (free draft workflow)

Pathfinders includes an optional GitHub Actions discovery job for recent humanitarian vacancies from the ReliefWeb public Jobs API. It runs daily at 06:17 UTC and can also be started manually from **Actions → Pathfinders vacancy discovery → Run workflow**.

### One-time setup
1. Request an approved API `appname` from ReliefWeb using its [API documentation](https://apidoc.reliefweb.int/). The read API requires an approved appname; it is not an unrestricted anonymous feed.
2. In GitHub, open **Settings → Secrets and variables → Actions → New repository secret**.
3. Name the secret `RELIEFWEB_APPNAME` and paste the approved appname.
4. Open **Actions** and manually run **Pathfinders vacancy discovery** once to test it.

### Review before publishing
- New records are added to `jobs.json` with `status: "draft"`.
- Drafts do not appear on the public website.
- Every discovered record is marked `review_required: true` and `source_verified: false`.
- Review the employer, vacancy page, deadline, location, application instructions and Nigerian applicant eligibility.
- Change `status` to `published` only after checking the official employer vacancy page.
- The workflow deduplicates records by source ID and URL. It does not automatically delete, verify or publish vacancies.

The discovery workflow uses GitHub Actions and Python's standard library. It does not require a paid database, paid API subscription, Netlify Function or billing-enabled service. ReliefWeb API access is subject to its appname approval, terms and usage limits.
