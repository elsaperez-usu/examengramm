# Advanced Spanish Grammar for Translation: Online Test
Elsa Pérez, PhD · CTIS

## What's in this package

| Folder | What it is | Upload to GitHub? |
|---|---|---|
| `exam-site/` | The test website (registration, 70 items, timer, report sender) | **Yes**: upload the *contents* of this folder |
| `instructor-only/` | Answer key, model translations, rubric, and the editable item bank | **No**: keep private |
| `apps-script/` | Optional Google Apps Script that emails the report *and* logs to a Google Sheet | No (it goes in Google) |

**Test structure:** Part I has 50 multiple-choice items (1–40 EN→ES, 41–50 ES→EN). Part II has 20 translations (1–10 EN→ES, 11–20 ES→EN). Part I is graded automatically. Part II arrives in your email for you to grade.

---

## 1. Put it on GitHub Pages (about 10 minutes)

1. Sign in at github.com and select **New repository**. Name it something neutral (e.g., `ctis-grammar-test`). Choose **Public** (free GitHub Pages requires a public repo), then **Create repository**.
2. Select **uploading an existing file**. Drag in **everything inside `exam-site/`**: `index.html`, `app.js`, `config.js`, `questions.js`, `sha256.js`, `styles.css`, `.nojekyll`, and the `tools` folder. Then select **Commit changes**.
   - Do **not** upload `instructor-only/`.
   - If `.nojekyll` doesn't show in your file browser (hidden file), skip it; the site still works.
3. Open **Settings → Pages**. Under *Build and deployment*, set **Source: Deploy from a branch**, **Branch: main / (root)**, and select **Save**.
4. After 1–2 minutes your test is live at
   `https://<your-github-username>.github.io/ctis-grammar-test/`

## 2. Activate email delivery (one time, required)

Reports are sent through **FormSubmit** (free, no account). It needs a one-time confirmation:

1. Open your test link and register as a test student. Use the access code **CTIS-GRAM-26** and a fake ID like `A99999999`. Answer a few items and submit.
2. FormSubmit emails **elsa.perez@usu.edu** with an **Activate Form** link. Click it. (Check Junk/Quarantine if you don't see it.)
3. Take the test again with a *different* fake ID (e.g., `A99999998`). The full report should now arrive in your inbox. The subject line reads: `Grammar test: Name (A-number): Part I xx/50`.

> Optional: in the activation email, FormSubmit offers a random alias. Replace `elsa.perez@usu.edu` at the end of `formsubmitEndpoint` in `config.js` with it to hide your address from the page source.

If USU's mail filter blocks FormSubmit, use the Google Apps Script option (Section 5).

## 3. Before giving the test

Edit `config.js` on GitHub (click the file, then the pencil icon):

- **Access code:** open `…/tools/make-code.html` on your live site, type a new code, and paste the line it gives you into `accessCodeHashes`. You can list several codes, e.g., one per section. Codes are case-insensitive.
- **Time limit:** `timeLimitMinutes: 120` (use `0` for no limit). The test auto-submits when time runs out, and the clock keeps running if a student closes the page.
- **Show score to students:** `showScoreToStudent: false` (default: students see only a confirmation).
- **Student ID format:** `idPattern` requires a USU A-number (A + 8 digits). Set it to `""` to accept anything.

## 4. What the report contains

Each submission emails you:
- Student name, A-number, email, course/section, start/submit time, time used, and whether time expired
- **Part I scores:** I-A (EN→ES) /40, I-B (ES→EN) /10, total /50 with %
- The list of missed items, with the grammar point each one tests
- Every multiple-choice answer, marked ✔ or ✘
- All 20 translations, each next to its source sentence
- **Integrity log:** times the window lost focus, tab switches, paste/drop attempts (blocked), copy attempts (blocked), full-screen exits, page reloads/resumes, plus a timestamped event list

Grade Part II with `instructor-only/INSTRUCTOR_KEY.md`, which has model translations, a grading focus for each item, and a 5-point-per-item rubric.

## 5. Optional: Google Apps Script (email + spreadsheet log)

This is more reliable than FormSubmit and gives you a Google Sheet with one row per student. Follow the steps at the top of `apps-script/Code.gs`, then set in `config.js`:
```js
appsScriptUrl: "https://script.google.com/macros/s/……/exec",
submitMode: "both",      // or "appsscript"
```

## 6. Limits of the "no help" controls (please read)

In the browser, the test:
- turns off spell-check, autocorrect, and Grammarly/LanguageTool in the answer boxes
- blocks pasting, dragging text in, copying the prompts, and the right-click menu
- requests full screen and logs exits, tab switches, and focus loss
- saves answers on the student's computer so a crash doesn't lose work
- allows one submission per student ID per browser

What a web page **cannot** stop: a phone or second device, another browser, or a student who reads the page source. The answer key is stored only as scrambled hashes, but a technically skilled student could still work it out. For a high-stakes administration, give the test in a proctored lab or use a lockdown browser. The integrity log shows you when something looks unusual.

## 7. Editing items later

The items live in `instructor-only/item_bank.py`. In that file the first option of each multiple-choice item is the correct one. After editing, run:
```
cd instructor-only
python3 build_exam.py
```
This regenerates `exam-site/questions.js` (options shuffled, key hashed) and `INSTRUCTOR_KEY.md`. Upload the new `questions.js` to GitHub. Students also see the options in a different order from one another (the order is fixed per A-number).
