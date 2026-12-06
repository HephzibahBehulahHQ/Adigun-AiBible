import test from 'node:test';
import assert from 'node:assert/strict';
import { parseRoute, routeHref } from '../src/routing.ts';

test('Law Diary sections preserve the reader passage and edition in their query', () => {
  const ref = {bookId:'JHN',chapter:3,verse:16,endVerse:18,editionId:'eng-bsb'};
  const link = routeHref('law-diary', ref).replace('/timeline?', '/social?');
  assert.deepEqual(parseRoute(link), {view:'law-diary',ref});
  assert.equal(parseRoute('#/law-diary/second-coming').ref.bookId, 'GEN');
});

test('new tools and existing reader routes retain exact source selections', () => {
  const ref = {bookId:'PSA',chapter:23,verse:1,editionId:'yor'};
  for (const view of ['read','compare','widget','ministry','speakers','editorial-workbench', 'linguistics', 'time-travel', 'nearby', 'interpretation', 'concordance', 'hebrew-study', 'greek-study','support','tools']) {
    assert.deepEqual(parseRoute(routeHref(view, ref)), {view,ref});
  }
});

test('invalid passage values are not silently changed to a different verse', () => {
  assert.equal(parseRoute('#/read/JHN/3?verse=-1').ref.verse, -1);
  assert.ok(Number.isNaN(parseRoute('#/law-diary/money?chapter=invalid').ref.chapter));
  assert.equal(parseRoute('#/unknown').view,'home');
});

test('historical query links retain their Bible context without treating historical locators as Bible chapters', () => {
  assert.deepEqual(parseRoute('#/library?book=JHN&chapter=3&verse=16&edition=eng-web&historical=didache-lightfoot&hchapter=16&hunit=17'), {
    view: 'library', ref: { bookId: 'JHN', chapter: 3, verse: 16, editionId: 'eng-web' },
  });
  assert.equal(parseRoute('#/library/PSA/23?book=JHN&chapter=3&verse=1').ref.bookId, 'PSA');
});

test('studio alias opens the real reader and preserves explicit passage/source context', () => {
  assert.deepEqual(parseRoute('#studio'), {view:'read',ref:{bookId:'GEN',chapter:1,verse:1}});
  assert.deepEqual(parseRoute('#/studio/JHN/3?verse=16&end=18&edition=eng-bsb'), {
    view:'read',ref:{bookId:'JHN',chapter:3,verse:16,endVerse:18,editionId:'eng-bsb'},
  });
  assert.deepEqual(parseRoute('#studio?book=PSA&chapter=23&verse=1&edition=yor'), {
    view:'read',ref:{bookId:'PSA',chapter:23,verse:1,editionId:'yor'},
  });
});
