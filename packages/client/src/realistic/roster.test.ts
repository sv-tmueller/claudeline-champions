import { expect, it } from 'vitest';
import { HARGRIM } from './profile-hargrim';
import { profilesFor } from './roster';

it('requires an offline opt-in and a champion slot', () => {
  expect(profilesFor('?hargrim=realistic', false, ['hargrim', 'hargrim'])).toEqual([HARGRIM]);
  expect(profilesFor('?hargrim=realistic', true, ['hargrim'])).toEqual([]);
  expect(profilesFor('', false, ['hargrim'])).toEqual([]);
  expect(profilesFor('?hargrim=realistic', false, ['ysmeer'])).toEqual([]);
});
