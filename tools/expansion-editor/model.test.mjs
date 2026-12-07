import assert from 'node:assert/strict';
import test from 'node:test';
import {newDraft, parseDraft, validateDraft} from './model.mjs';

test('a signed plot layout round-trips in a versioned draft', () =>
{
    const draft = newDraft();
    draft.locations.push({id: 'orchard-hill', name: ' Orchard Hill ', plots: [{col: -8, row: 21}]});
    const reopened = parseDraft(JSON.stringify(draft));
    assert.equal(reopened.locations[1].name, 'Orchard Hill');
    assert.deepEqual(reopened.locations[1].plots, [{col: -8, row: 21}]);
});

test('duplicate slugs, invalid coordinates and occupied or warehouse cells are rejected', () =>
{
    const draft = newDraft();
    assert.throws(() => validateDraft({...draft, locations: [...draft.locations, ...draft.locations]}), /already in use/);
    assert.throws(() => validateDraft({...draft, locations: [{id: 'Home Farm', name: 'Home Farm', plots: []}]}), /lowercase/);
    assert.throws(() => validateDraft({...draft, locations: [{id: 'hill', name: 'Hill', plots: [{col: 1.3, row: 4}]}]}), /whole numbers/);
    assert.throws(() => validateDraft({...draft, locations: [{id: 'hill', name: 'Hill', plots: [{col: 1, row: -4}, {col: 1, row: -4}]}]}), /already has a plot/);
    assert.throws(() => validateDraft({...draft, locations: [{id: 'home', name: 'Home Farm', plots: [{col: 1, row: 0}]}]}), /warehouse/);
});

test('malformed and unknown-version files are rejected', () =>
{
    assert.throws(() => parseDraft('bad json'), /not valid JSON/);
    assert.throws(() => parseDraft('{"version":2,"locations":[]}'), /version 1/);
});
