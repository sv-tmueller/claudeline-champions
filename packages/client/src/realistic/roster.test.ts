import { expect, it } from 'vitest';
import { HARGRIM } from './profile-hargrim';
import { LUMETH } from './profile-lumeth';
import { QUILLON } from './profile-quillon';
import { SKERROW } from './profile-skerrow';
import { WRENNA } from './profile-wrenna';
import { profilesFor } from './roster';

const BOTH = ['hargrim', 'quillon', 'hargrim'];
const THREE = ['hargrim', 'quillon', 'lumeth', 'hargrim'];

it('graphics=realistic gives every profile whose champion is in the match', () => {
  expect(profilesFor('?graphics=realistic', false, BOTH)).toEqual([HARGRIM, QUILLON]);
  expect(profilesFor('?graphics=realistic', false, THREE)).toEqual([HARGRIM, QUILLON, LUMETH]);
  expect(profilesFor('?graphics=realistic', false, ['quillon', 'wrenna'])).toEqual([QUILLON, WRENNA]);
  expect(profilesFor('?graphics=realistic', false, ['skerrow', 'hargrim'])).toEqual([HARGRIM, SKERROW]);
  expect(profilesFor('?graphics=realistic', false, ['nobody'])).toEqual([]);
});

it('hargrim=realistic gives Hargrim alone, and no other champion has such a key', () => {
  expect(profilesFor('?hargrim=realistic', false, THREE)).toEqual([HARGRIM]);
  expect(profilesFor('?hargrim=realistic', false, ['wrenna'])).toEqual([]);
  expect(profilesFor('?quillon=realistic', false, BOTH)).toEqual([]);
  expect(profilesFor('?hargrim=realistic&graphics=realistic', false, BOTH)).toEqual([HARGRIM, QUILLON]);
});

it('stays classic without the exact value', () => {
  for (const search of ['', '?graphics=', '?graphics=Realistic', '?graphics=classic', '?hargrim=']) {
    expect(profilesFor(search, false, BOTH), search).toEqual([]);
  }
});

it('online stays classic', () => {
  for (const search of ['?graphics=realistic', '?hargrim=realistic']) expect(profilesFor(search, true, BOTH)).toEqual([]);
});
