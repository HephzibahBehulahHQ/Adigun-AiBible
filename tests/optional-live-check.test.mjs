import {test} from 'node:test';
import assert from 'node:assert/strict';
import {runOptionalAILiveCheck} from '../scripts/optional-live-check.mjs';
test('routine releases never invoke an optional AI callback without explicit true opt-in',async()=>{
 let calls=0;for(const flag of [undefined,'','false','1','yes','TRUE'])assert.deepEqual(await runOptionalAILiveCheck(flag,async()=>{calls++;}),{status:'paused-unverified',invoked:false});assert.equal(calls,0);
 assert.deepEqual(await runOptionalAILiveCheck('true',async()=>{calls++;}),{status:'verified',invoked:true});assert.equal(calls,1);
});
test('an explicitly resumed optional assertion still fails when its original check fails',async()=>{
 await assert.rejects(runOptionalAILiveCheck('true',async()=>{throw Error('original optional assertion failed');}),/original optional assertion failed/);
});
