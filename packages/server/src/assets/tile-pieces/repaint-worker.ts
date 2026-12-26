import { parentPort, workerData } from 'node:worker_threads';
import { writeTilePieces, type TileLook } from './write.ts';

// Makes one look's tile pieces away from the game's own thread: some twenty
// seconds of drawing that players should not feel.

parentPort!.postMessage(await writeTilePieces(workerData as TileLook));
