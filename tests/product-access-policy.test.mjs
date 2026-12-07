import {test} from 'node:test';
import assert from 'node:assert/strict';
import {isProductWorkspace,remainingLease} from '../src/product-access-policy.mjs';
test('landing remains public while every native study route starts the workspace lease',()=>{
 for(const hash of ['','#/','#/home','#home','#/about','#main','#unknown','#/support'])assert.equal(isProductWorkspace(hash),false,hash);
 for(const hash of ['#studio','#/studio','#/read/JHN/3?edition=eng-web','#/compare','#/saved','#/settings'])assert.equal(isProductWorkspace(hash),true,hash);
});
test('a reused absolute lease never extends on reload or duplicate-tab entry',()=>{
 const expiry=1_000_000;assert.equal(remainingLease(expiry,expiry-240000),240000);assert.equal(remainingLease(expiry,expiry-1),1);assert.equal(remainingLease(expiry,expiry),0);assert.equal(remainingLease(expiry,expiry+60000),0);assert.equal(remainingLease(NaN),0);
});
