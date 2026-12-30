import assert from 'node:assert/strict';
import handler from '../api/liquidation.ts';

const fixtures = {
  residentialModules: ',,,MFG,Part #\n,,,A,B',
  ciModules: 'MFG,Part #\nA,B',
  inverters: ',,,Brand,Model\n,,,A,B',
  batteries: ',Brand,Model\n,A,B',
  accessories: ',Brand,Model\n,A,B',
};
async function check(failed, malformed = false) {
  let index = 0;
  globalThis.fetch = async (_, { signal }) => {
    assert.ok(signal);
    const key = Object.keys(fixtures)[index++];
    if (failed.includes(key)) return malformed ? new Response('invalid') : new Response('', { status: 400 });
    return new Response(fixtures[key]);
  };
  const res = {
    setHeader() {},
    status(code) { this.code = code; return this; },
    json(body) { this.body = body; },
  };
  await handler({ method: 'GET' }, res);
  if (failed.length === 5) return assert.equal(res.code, 503);
  assert.equal(res.code, 200);
  assert.deepEqual(res.body.unavailable ?? [], failed);
  for (const key of Object.keys(fixtures)) assert.equal(res.body[key].length, failed.includes(key) ? 0 : 1);
}
for (const key of Object.keys(fixtures)) await check([key]);
await check(['batteries'], true);
await check(Object.keys(fixtures));
await check([]);
console.log('Liquidation isolation and recovery passed');
