# Interview Questions

Static practice site for interview questions. GitHub Pages serves the `main` branch from the repository root:

https://zachwich.github.io/pa_interview_questions/

There is no server. The pages are plain HTML.

## Home and sections

The home page lists every practice section. The list comes from [`sections.json`](sections.json). Each entry has:

- `id` — short slug used in the practice link (`practice.html?section=pa`)
- `title` — card heading
- `description` — short text on the card
- `file` — question bank under `questions/`, such as `questions/pa.json`

Adding a section later (for example IT Technical) is a new `questions/<id>.json` file plus one object in `sections.json`. The home page and practice page pick it up without a code change.

| Section | File | Questions |
| --- | --- | --- |
| PA Interviews | `questions/pa.json` | 63 |
| General Phone Screening | `questions/phone-screen.json` | 25 |

Each question is `{ "cat", "q", "tip" }`. Category chips on the practice page are built from the categories in that file.

The practice page fetches the section file with a cache-busting query on every visit. A saved copy in this browser is only an offline fallback, and it is stored separately per section (`paQuestionsSharedCache:<section id>`). Mark-for-review is also per section (`paInterviewReview:<section id>`).

`index.html?section=pa` sends you to that section’s practice page. `admin.html` is still the editor.

## Admin login and publish

`admin.html` is linked from the home page. The editor stays hidden until sign-in succeeds.

Sign-in uses a **fine-grained GitHub personal access token**. The token is not stored in this repository and there is no password in the JavaScript.

1. Open [Create a fine-grained token](https://github.com/settings/personal-access-tokens/new).
2. Name it (for example `Interview questions admin`) and set an expiration.
3. Resource owner: **zachwich**.
4. Repository access: **Only select repositories** → **pa_interview_questions**.
5. Repository permissions:
   - **Contents: Read and write** (read and commit `sections.json` and the files in `questions/`)
   - **Metadata: Read-only** (GitHub adds this automatically; it is required)
6. Generate the token, copy it (`github_pat_…`), and paste it on the admin sign-in screen.

The page checks the token with the GitHub API: it must be valid, and the account must have **push** access to `zachwich/pa_interview_questions`.

The token is stored in `sessionStorage` for the tab. **Remember me on this device** also stores it in `localStorage`. **Sign out** clears both. Revoke a token at [Fine-grained tokens](https://github.com/settings/tokens?type=beta).

Choose a section to edit its questions. Add, edit, delete, import, and export stay in the browser until **Publish to GitHub**, which commits that section’s file to `main` using the file SHA from the last load. If the file changed first, the publish is rejected, the latest copy is loaded, and unpublished edits can be restored. **Save section details** commits title and description changes to `sections.json`. **New section** commits an empty `questions/<id>.json` and adds the entry to `sections.json`. After a publish, GitHub Pages usually shows the update in about a minute.

## Preview locally

From the repository root:

```bash
python3 -m http.server 8000
```

Open http://localhost:8000/ . The admin GitHub calls need a real token and network access to `api.github.com`. The home and practice pages only need `sections.json` and the files in `questions/`.
