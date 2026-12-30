// Extract pp_er_calcs from the policy zip.
// Usage: node extract-engine.js ../SMEC-v4.0.policy ./pp_er_calcs.js
const fs = require('fs');
const { execSync } = require('child_process');
const policy = process.argv[2];
const out = process.argv[3] || './pp_er_calcs.js';
const json = execSync(`unzip -p ${JSON.stringify(policy)} policy.json`, { encoding: 'utf8', maxBuffer: 20e6 });
const p = JSON.parse(json);
function find(node) {
  if (!node || typeof node !== 'object') return null;
  if (node.tag === 'pp_er_calcs') return node;
  for (const v of Object.values(node)) {
    const r = find(v);
    if (r) return r;
  }
  return null;
}
const block = find(p.config);
if (!block) { console.error('pp_er_calcs not found'); process.exit(1); }
fs.writeFileSync(out, block.expression);
console.log('wrote', out);
