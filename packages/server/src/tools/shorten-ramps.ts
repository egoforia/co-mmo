// Makes the ramp pictures one tile long from the painted ones two long
// (assets/ramp-shorten.ts), without painting anything. Run it after a
// two-long ramp that rises away is repainted:
//
//   npm run shorten-ramps

import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { RAMP_LOOKS } from '@co-mmo/shared';
import { shortenShippedRamps } from '../assets/ramp-shorten.ts';

const dir = resolve(fileURLToPath(new URL('../../../client/public/', import.meta.url)));
const made = await shortenShippedRamps(dir, RAMP_LOOKS.map((l) => l.id));
process.stdout.write(`Made ${made.join(', ')}.\n`);
