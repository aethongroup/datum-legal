# datum-legal


---

**DATUM site:** https://datumhq.pages.dev/ — products, release downloads and install links: https://datumhq.pages.dev/install/

---

## Names: IDENT was Sentrix

Recorded 2026-12-11 so the next person does not re-derive it.

This site serves one product under an old name. **IDENT was called SENTRIX**, and the old word is
still carried by things that are live:

- `/sentrix/privacy` and `/sentrix/terms` here 301 to `/ident/privacy` and `/ident/terms`.
- datumhq's `/sentrix/` 301s to `/ident/`, and `/install/sentrix/` answers 200, titled
  "IDENT · Install DATUM apps".
- The hub's program entry is `{"slug":"sentrix","name":"IDENT","url":"https://sentrix.aethongroup.workers.dev/"}`,
  so every IDENT "Open the app" click goes to a host named after the old product, which serves
  `<title>IDENT console</title>`.
- The release line moved with the rename but the macOS tag family did not: `sentrix-v2.2.13` is a
  tag with no release published under it, `ident-v2.2.13` is the release "IDENT Desktop v2.2.13"
  (2026-12-07), and IDENT's macOS builds are still tagged `sentrix-mac-v*` - `sentrix-mac-v2.2.16`
  was released 2026-12-08 as "IDENT macOS 2.2.16".

None of that is a mistake to tidy up. The 301s exist for links already in people's hands, and the
app host is where the current product actually runs. Moving either is a project with a redirect
plan, not an edit.

The genuinely odd part: **the retired name now belongs to somebody else's live product.**
https://sentrix.pages.dev/ answers 200, titled "Sentrix - GRC Automation | SOC 2, ISO 27001, Law 25".
It is not ours, it is not in this fleet's repositories, and nothing here serves it - every `/sentrix/`
path on this site is IDENT's. Worth knowing before anyone links the two, and worth not making worse.

## The nine products here

`cortex`, `eon`, `forge`, `ident`, `lucid`, `nur`, `orion`, `prism`, `redline`, and - since 2026-12-22 -
`alhayat`. Kelmo is not DATUM's, carries no DATUM credit and has no legal pages here; a directory for it
would be a defect, and `tools/check-legal-titles.mjs` fails on it because its path resolves to no registry
entry.

Al-Hayat is the exception, and it is an exception on purpose rather than an oversight. It is still not a
DATUM product and its pages carry no DATUM credit - the label on them says الحياة, not DATUM. The Al-Hayat
Centre for Vocational Training commissioned its own privacy policy and terms, written from the room
program's code rather than from a template, and a store listing needs a URL for them. There was nowhere
else for that URL to live, so `/alhayat/` exists here with its entry in `legal-title.js`. The text is the
centre's: it says who stores what, that fourteen of seventeen languages run on the server, and that the
code editor fetches Pyodide from a CDN the first time someone runs Python.

## Two things that look like something else

Both cost time on 2026-12-11; neither is a defect.

**A 403 straight after the repository was made public.** The first `git push` after the visibility
flip was refused with `remote: Please ask the owner to check their account` and a 403. That reads
like an account or billing problem and it is neither: it is the visibility change propagating. The
same push went through on a retry seconds later, with the same token, unchanged.

**A job that never starts because of billing.** On a private repository, a workflow whose account
has a payment problem fails with a job that has zero steps and one annotation: "The job was not
started because recent account payments have failed or your spending limit needs to be increased."
From the run list it is indistinguishable from a broken workflow file - the YAML is fine, the
trigger fired, and nothing ran. If a workflow here fails with no steps, look at the annotation
before the YAML.

## What runs, and where

- `.github/workflows/legal-titles.yml` on every push: `check-no-secrets` first, then
  `check-legal-titles`.
- `tools/deploy.sh` runs both again immediately before the upload and refuses on any non-zero exit,
  including 3 ("could not run"). This project has no git integration, so a deploy is a command
  someone runs from a laptop, and a laptop can hold a tree that was never pushed.
