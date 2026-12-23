#!/bin/sh
# Deploy datum-legal: check, then upload, and refuse the upload if the check fails.
#
#   sh tools/deploy.sh
#
# Two places run the title check, and this is the second one. The workflow in
# .github/workflows/legal-titles.yml runs it on every push; that stops a bad title being committed
# but not a bad title being published, because this project has no git integration - a deploy is a
# command someone runs from a laptop, and a laptop can have a tree that was never pushed, or a
# check that was skipped. So the check runs here too, immediately before the upload, and a
# non-zero exit from it stops the script before anything leaves the machine.
#
# The check's three exits all stop the deploy, including 3 ("could not run"). A check that cannot
# run has not passed, and publishing on it is how a gate becomes decoration.
#
# CLOUDFLARE_API_TOKEN must be in the environment. The account and project are read from
# .wrangler/cache/pages.json, which wrangler wrote when the project was first deployed.
set -eu
cd "$(dirname "$0")/.."

# WHAT THE CHECKS READ IS WHAT SHIPS. The two checks below read the tree and the upload publishes the tree, and
# the window between them is where a page can be half-written, replaced, or swapped for a renamed copy - the
# failure this guard was written for is a file called "index (3).html" sitting where "index.html" should be.
# The entry page's digest is taken here, before either check reads anything, and compared at the door: a tree
# that changed after it was checked cannot be uploaded as if it had not.
ENTRY_SHA=$(sha256sum index.html | cut -d' ' -f1)

# The scan runs here as well as in CI, for the same reason the title check does: a push that skips
# CI still cannot publish, and this repository is public, so a credential is permanent the moment
# it is committed.
echo "== no secrets"
node tools/check-no-secrets.mjs
rc=$?
if [ "$rc" -ne 0 ]; then
  echo "DEPLOY REFUSED: the secret scan exited $rc, so nothing was uploaded"
  exit "$rc"
fi

echo "== legal titles"
node tools/check-legal-titles.mjs
rc=$?
if [ "$rc" -ne 0 ]; then
  echo "DEPLOY REFUSED: the legal title check exited $rc, so nothing was uploaded"
  exit "$rc"
fi

# The guard is the last thing before the upload and the only thing between the checks and wrangler: exit 0 pass,
# 1 refuse (it prints why, one line per reason). It refuses rather than warns, so a refusal here is the deploy
# not happening, which is the direction this project's other checks already take.
echo "== handoff"
if ! node tools/handoff-guard.mjs "sha256:$ENTRY_SHA" index.html; then
  echo "DEPLOY REFUSED: the handoff guard refused, so nothing was uploaded"
  exit 1
fi

echo "== upload"
COMMIT=$(git rev-parse HEAD)
DIRTY=$([ -z "$(git status --porcelain)" ] && echo false || echo true)
npx --yes wrangler@latest pages deploy . --project-name=datum-legal --branch=main \
  --commit-hash "$COMMIT" --commit-dirty="$DIRTY"
rc=$?
[ "$rc" -eq 0 ] || { echo "DEPLOY FAILED: wrangler exited $rc, so this run cannot say what it published"; exit "$rc"; }
# The host's own record of what it just took. A deployment that cannot name its commit, or that says the
# tree was dirty, is not evidence of what it published. This line and the flag above are one change:
# until 2026-12-14 these scripts told the host the tree was dirty whatever was true, so no readback could
# have caught anything, and the fix without this check would be the same defect with better manners.
REC=$(curl -sS -H "Authorization: Bearer $CLOUDFLARE_API_TOKEN" \
  "https://api.cloudflare.com/client/v4/accounts/958e5017e0e74e6858938ea978382ae9/pages/projects/datum-legal/deployments?per_page=1")
python3 - "$REC" "$COMMIT" <<'PYCHK'
import json, sys
d = json.loads(sys.argv[1])
m = (d["result"][0]["deployment_trigger"]["metadata"] if d.get("result") else {})
bad = []
if (m.get("commit_hash") or "") != sys.argv[2]:
    bad.append("the host records commit %s and this tree is %s" % (m.get("commit_hash") or "none", sys.argv[2]))
if m.get("commit_dirty") not in (False, "false"):
    bad.append("the host says the tree this deployment published was dirty (%s)" % (m.get("commit_dirty"),))
if bad:
    sys.exit("DEPLOY RECORD FAILED: " + "; ".join(bad))
print("host record: commit %s, tree clean" % sys.argv[2])
PYCHK

