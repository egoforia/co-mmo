import { describe, expect, it, vi } from 'vitest';
import { createMailer } from '../src/auth.ts';
import { StoreError } from '../src/store.ts';

describe('createMailer', () => {
  it('turns a refused email into plain words, and logs the reason for the Owner', async () => {
    const refuse = (async () => new Response('{"message":"The egoforia.com.br domain is not verified."}', { status: 403 })) as typeof fetch;
    const logged = vi.spyOn(console, 'error').mockImplementation(() => {});
    const mailer = createMailer({ RESEND_API_KEY: 're_test', MAIL_FROM: 'co-MMO <noreply@egoforia.com.br>' }, refuse);
    const sent = mailer.send({ to: 'mara@example.com', subject: 'Hi', text: 'Hello' });
    await expect(sent).rejects.toBeInstanceOf(StoreError);
    await expect(sent).rejects.toThrow(/could not send the email/);
    expect(String(logged.mock.calls[0]?.[0])).toMatch(/403.*not verified/);
    expect(String(logged.mock.calls[0]?.[0])).not.toMatch(/re_test/);
    logged.mockRestore();
  });
});
