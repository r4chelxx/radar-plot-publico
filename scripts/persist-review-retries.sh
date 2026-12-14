#!/usr/bin/env bash
# Persist hashed retry pointers only. Never upload the retained record or email text.
set -euo pipefail
retained_path=${1:?retained review file is required}
if [ ! -s "$retained_path" ]; then echo 'No retained records to index'; exit 0; fi
: "${GITHUB_REPOSITORY:?GITHUB_REPOSITORY is required}"
for attempt in 1 2 3; do
  git fetch --no-tags origin radar-state
  retry_sha=''
  if git cat-file -e FETCH_HEAD:state/review-retry-index.json 2>/dev/null; then
    git show FETCH_HEAD:state/review-retry-index.json > /tmp/radar-retry-current.json
    retry_sha=$(git rev-parse FETCH_HEAD:state/review-retry-index.json)
  else
    printf '{"schemaVersion":1,"items":[]}' > /tmp/radar-retry-current.json
  fi
  retry_queue_snapshot=$(mktemp)
  if ! git show FETCH_HEAD:intake/editorial-queue.json > "$retry_queue_snapshot" 2>/dev/null || ! node -e 'const q=JSON.parse(require("fs").readFileSync(process.argv[1],"utf8"));if(!Array.isArray(q.candidates))process.exit(1)' "$retry_queue_snapshot" 2>/dev/null; then
    printf '{"candidates":[]}' > "$retry_queue_snapshot"
  fi
  node scripts/review-retry-index.js /tmp/radar-retry-current.json "$retained_path" /tmp/radar-retry-next.json "$retry_queue_snapshot"
  rm -f "$retry_queue_snapshot"
  if cmp -s /tmp/radar-retry-current.json /tmp/radar-retry-next.json; then echo 'Retry index unchanged'; exit 0; fi
  RETRY_SHA="$retry_sha" node - <<'NODE'
const fs=require('node:fs');
const body={branch:'radar-state',message:'Persist privacy-safe review retry pointers',content:fs.readFileSync('/tmp/radar-retry-next.json').toString('base64')};
if(process.env.RETRY_SHA)body.sha=process.env.RETRY_SHA;
fs.writeFileSync('/tmp/radar-retry-update.json',JSON.stringify(body));
NODE
  if gh api --method PUT "repos/${GITHUB_REPOSITORY}/contents/state/review-retry-index.json" --input /tmp/radar-retry-update.json --silent; then
    echo "Retry index saved on attempt $attempt"; exit 0
  fi
done
echo 'Could not persist review retry pointers after three attempts' >&2
exit 1
