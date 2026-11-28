# PA School Interview Flashcards

Static flashcards for practicing physician-assistant school interview questions. The site is hosted by GitHub Pages from the `main` branch (repository root):

https://zachwich.github.io/pa_interview_questions/

There is no server. The public page and the admin page are plain HTML.

## Where the questions live

[`questions.json`](questions.json) is the only shared question bank. Each item is `{ "cat", "q", "tip" }`.

The public page fetches that file on every visit (cache-busted) and uses it immediately. An older copy saved in the browser cannot override a successful load. The last file that loaded successfully is kept in `localStorage` only as an offline fallback. Mark-for-review and other practice state stay in the browser; they are not part of the shared bank.

Category filter chips are built from the categories present in the file. A category added in the admin editor shows up as a chip after the file is published and the page reloads.

## Admin login and publish

`admin.html` is linked from the public page. The editor stays hidden until sign-in succeeds.

Sign-in uses a **fine-grained GitHub personal access token** for the `zachwich` account. The token is not stored in this repository and there is no password in the JavaScript.

1. Open [Create a fine-grained token](https://github.com/settings/personal-access-tokens/new).
2. Name it (for example `PA interview admin`) and set an expiration.
3. Resource owner: **zachwich**.
4. Repository access: **Only select repositories** → **pa_interview_questions**.
5. Repository permissions:
   - **Contents: Read and write** (read `questions.json`, commit updates)
   - **Metadata: Read-only** (GitHub adds this automatically; it is required)
6. Generate the token, copy it (`github_pat_…`), and paste it on the admin sign-in screen.

The page checks the token with the GitHub API: it must be valid, and the account must have **push** access to `zachwich/pa_interview_questions`. It then loads `questions.json` through the Contents API. A bad, expired, or under-scoped token stays on the sign-in screen with an error.

The token is stored in `sessionStorage` for the tab. **Remember me on this device** also stores it in `localStorage` on that browser. **Sign out** clears both. Revoke a token you no longer want at [Fine-grained tokens](https://github.com/settings/tokens?type=beta).

Add, edit, delete, import, and export change the copy open in the editor. **Publish to GitHub** commits `questions.json` to `main`, using the file SHA from the last load. If someone else changed the file first, the publish is rejected, the latest file is loaded, and your unpublished edits can be restored. After a successful publish, GitHub Pages usually shows the update in about a minute.

**Discard unpublished changes** reloads `questions.json` from GitHub and drops edits that were not published.

## Preview locally

From the repository root:

```bash
python3 -m http.server 8000
```

Open http://localhost:8000/ . The admin GitHub calls need a real token and network access to `api.github.com`; the public page only needs `questions.json`.
