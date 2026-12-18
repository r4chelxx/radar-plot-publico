#!/usr/bin/env bash
set -euo pipefail
incoming=${1:?source decision file required}
temp=$(mktemp -d)
trap 'rm -rf "$temp"' EXIT
target=state/source-pending-approvals.json
for attempt in 1 2 3; do
  git fetch --no-tags origin radar-state
  sha=''
  if git cat-file -e "FETCH_HEAD:$target" 2>/dev/null; then
    git show "FETCH_HEAD:$target" > "$temp/current.json"
    sha=$(git rev-parse "FETCH_HEAD:$target")
  else
    printf '{"schemaVersion":1,"decisions":[]}\n' > "$temp/current.json"
  fi
  node scripts/merge-pending-source-decisions.js "$temp/current.json" "$incoming" "$temp/next.json"
  if cmp -s "$temp/current.json" "$temp/next.json"; then exit 0; fi
  node - "$temp/next.json" "$sha" > "$temp/body.json" <<'NODE'
const fs=require('node:fs');
const [file,sha]=process.argv.slice(2);
console.log(JSON.stringify({branch:'radar-state',message:'Stage source decisions for publication checks',content:fs.readFileSync(file).toString('base64'),...(sha?{sha}:{})}));
NODE
  if gh api --method PUT "repos/${GITHUB_REPOSITORY}/contents/$target" --input "$temp/body.json" --silent; then
    echo "Source decisions staged on attempt $attempt."
    exit 0
  fi
done
echo 'Could not stage source decisions' >&2
exit 1
