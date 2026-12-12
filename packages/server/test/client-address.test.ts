import type { IncomingMessage } from 'node:http';
import { describe, expect, it } from 'vitest';
import { clientAddress } from '../src/http.ts';

/** A request as far as clientAddress looks at it. */
function req(remoteAddress: string, headers: Record<string, string> = {}): IncomingMessage {
  return { socket: { remoteAddress }, headers } as unknown as IncomingMessage;
}

describe('clientAddress', () => {
  it('uses the address Cloudflare reports when the tunnel runs on this machine', () => {
    expect(clientAddress(req('127.0.0.1', { 'cf-connecting-ip': '200.1.2.3' }))).toBe('200.1.2.3');
    expect(clientAddress(req('::1', { 'cf-connecting-ip': '200.1.2.4' }))).toBe('200.1.2.4');
  });

  it('uses the last forwarded address from a local proxy such as Caddy', () => {
    expect(clientAddress(req('::ffff:127.0.0.1', { 'x-forwarded-for': '6.6.6.6, 200.1.2.3' }))).toBe('200.1.2.3');
  });

  it('ignores those headers when they come straight from the internet', () => {
    expect(clientAddress(req('200.9.9.9', { 'cf-connecting-ip': '1.1.1.1', 'x-forwarded-for': '1.1.1.1' }))).toBe('200.9.9.9');
  });

  it('falls back to the socket address without a proxy header', () => {
    expect(clientAddress(req('127.0.0.1'))).toBe('127.0.0.1');
  });
});
