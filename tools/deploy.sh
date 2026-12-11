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

echo "== upload"
exec npx --yes wrangler@latest pages deploy . --project-name=datum-legal --branch=main --commit-dirty=true
