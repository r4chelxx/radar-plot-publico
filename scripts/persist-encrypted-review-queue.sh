#!/usr/bin/env bash
set -euo pipefail
umask 077
retained_path=${1:?retained review file is required}
if [ ! -s "$retained_path" ]; then echo 'No retained review records'; exit 0; fi
if [ -z "${RADAR_REVIEW_QUEUE_KEY:-}" ]; then echo '::warning::Encrypted review queue is not configured; full records are not retained between runs.'; exit 0; fi
: "${GITHUB_REPOSITORY:?GITHUB_REPOSITORY is required}"
for attempt in 1 2 3; do
  git fetch --no-tags origin radar-state
  queue_sha=''
  rm -f /tmp/radar-review-encrypted-current.json
  if git cat-file -e FETCH_HEAD:state/deferred-review.enc.json 2>/dev/null; then
    git show FETCH_HEAD:state/deferred-review.enc.json > /tmp/radar-review-encrypted-current.json
    queue_sha=$(git rev-parse FETCH_HEAD:state/deferred-review.enc.json)
  fi
  node scripts/merge-encrypted-review-queue.js /tmp/radar-review-encrypted-current.json "$retained_path" /tmp/radar-review-encrypted-next.json
  QUEUE_SHA="$queue_sha" node - <<'NODE'
const fs=require('node:fs');
const body={branch:'radar-state',message:'Persist encrypted editorial review queue',content:fs.readFileSync('/tmp/radar-review-encrypted-next.json').toString('base64')};
if(process.env.QUEUE_SHA)body.sha=process.env.QUEUE_SHA;
fs.writeFileSync('/tmp/radar-review-encrypted-update.json',JSON.stringify(body),{mode:0o600});
NODE
  if gh api --method PUT "repos/${GITHUB_REPOSITORY}/contents/state/deferred-review.enc.json" --input /tmp/radar-review-encrypted-update.json --silent; then
    echo "Encrypted review queue saved on attempt $attempt"; exit 0
  fi
done
echo 'Could not persist encrypted review queue after three attempts' >&2
exit 1
