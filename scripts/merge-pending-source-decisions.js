'use strict';

const fs = require('node:fs');

function mergePending(previous, incoming, now = Date.now()) {
  const entries = new Map();
  for (const decision of [...previous.decisions, ...incoming.decisions]) {
    const proof = decision.publicationReviewV1;
    const checked = Date.parse(proof?.checkedAt || '');
    const key = decision.category + ':' + decision.record?.id;
    if (decision.status !== 'approved' || proof?.decision !== 'approved' ||
        proof.reviewPolicyVersion !== 'radar-evidence-v1' || !decision.record?.id ||
        !Number.isFinite(checked) || checked > now || now - checked > 7 * 86400000) continue;
    const existing = entries.get(key);
    if (!existing || checked >= Date.parse(existing.publicationReviewV1.checkedAt)) entries.set(key, decision);
  }
  return {schemaVersion: 1, decisions: [...entries.values()]};
}
if (require.main === module) {
  const [before, added, out] = process.argv.slice(2);
  const read = file => JSON.parse(fs.readFileSync(file,'utf8'));
  fs.writeFileSync(out, JSON.stringify(mergePending(read(before),read(added)), null, 2)+'\n');
}
module.exports = {mergePending};
