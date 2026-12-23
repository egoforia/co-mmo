import { parentPort, workerData } from 'node:worker_threads';
import { bakeAndWrite, type BakeJob } from './bake-job.ts';

// Bakes one look's houses away from the game's own thread: a minute or so of
// 3D drawing that players should not feel.

parentPort!.postMessage(await bakeAndWrite(workerData as BakeJob));
