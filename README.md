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

`cortex`, `eon`, `forge`, `ident`, `lucid`, `nur`, `orion`, `prism`, `redline`. Kelmo and Al-Hayat are
not DATUM's, carry no DATUM credit and have no legal pages here; a directory for either would be a
defect, and `tools/check-legal-titles.mjs` fails on it because its path resolves to no registry entry.
