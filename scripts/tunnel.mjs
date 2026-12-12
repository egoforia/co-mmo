// Turns the game's public address (a named Cloudflare tunnel, docs/hosting.md)
// on and off from the laptop: `npm run tunnel`, `npm run tunnel:stop`,
// `npm run tunnel:status`. The tunnel only forwards to the game server on
// port 3001, so start the game (`npm run dev`) as well.

import { spawn, spawnSync } from 'node:child_process';
import { closeSync, existsSync, openSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

const home = homedir();
/** The tunnel's run token: from the Cloudflare dashboard, kept out of the repo. */
const tokenFile = process.env.TUNNEL_TOKEN_FILE ?? join(home, '.config/cloudflared/hush.token');
const log = process.env.TUNNEL_LOG ?? join(home, 'cloudflared-hush.log');
const local = join(home, '.local/bin/cloudflared');
const bin = existsSync(local) ? local : 'cloudflared';
/** Matches only the named tunnel's process, not a quick tunnel. */
const pattern = 'cloudflared.*tunnel.*run --token-file';

/** Process ids of running tunnel connectors. */
function running() {
  const out = spawnSync('pgrep', ['-f', pattern], { encoding: 'utf8' }).stdout ?? '';
  return out.split('\n').map((s) => s.trim()).filter(Boolean);
}

const command = process.argv[2] ?? 'start';
if (command === 'start') {
  const pids = running();
  if (pids.length) {
    console.info(`The tunnel is already on (process ${pids.join(', ')}).`);
  } else if (!existsSync(tokenFile)) {
    console.error(`No tunnel token at ${tokenFile}. Copy it from Cloudflare > Zero Trust > Networks > Tunnels > hush, or set TUNNEL_TOKEN_FILE.`);
    process.exitCode = 1;
  } else {
    const out = openSync(log, 'a');
    const child = spawn(bin, ['tunnel', '--no-autoupdate', 'run', '--token-file', tokenFile], { detached: true, stdio: ['ignore', out, out] });
    child.on('error', (err) => {
      console.error(`Could not start cloudflared (${err.message}). Install it as docs/hosting.md says.`);
      process.exitCode = 1;
    });
    child.unref();
    closeSync(out);
    console.info(`Tunnel starting (process ${child.pid}). Log: ${log}`);
    console.info('Give it a few seconds, then open PUBLIC_URL. Stop it with: npm run tunnel:stop');
  }
} else if (command === 'stop') {
  const pids = running();
  if (!pids.length) console.info('The tunnel is already off.');
  else {
    spawnSync('pkill', ['-f', pattern]);
    console.info(`Tunnel stopped (process ${pids.join(', ')}). The public address is offline until: npm run tunnel`);
  }
} else if (command === 'status') {
  const pids = running();
  console.info(pids.length ? `The tunnel is on (process ${pids.join(', ')}). Log: ${log}` : 'The tunnel is off. Turn it on with: npm run tunnel');
} else {
  console.error('Use: npm run tunnel | npm run tunnel:stop | npm run tunnel:status');
  process.exitCode = 1;
}
