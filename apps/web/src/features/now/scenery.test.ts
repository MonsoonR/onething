import { expect, it } from 'vitest';
import { FINDS } from './finds';
import { SCENERY, readHidden } from './scenery';

it('shows everything until something is put away', () => {
  expect(SCENERY).toHaveLength(FINDS.length + 3);
  expect(readHidden(null).size).toBe(0);
  expect(readHidden('broken').size).toBe(0);
  expect(readHidden('{"boat":true}').size).toBe(0);
  expect([...readHidden('["boat","gone","seal"]')]).toEqual(['seal', 'boat']);
});
