import { fetchJson } from '../src/api/http';

const respond = (body: string) =>
  (globalThis.fetch = jest.fn().mockResolvedValue({
    ok: true,
    text: () => Promise.resolve(body),
  } as unknown as Response) as typeof fetch);

describe('fetchJson', () => {
  it('parses JSON', async () => {
    respond('{"a":1}');
    await expect(fetchJson('http://x')).resolves.toEqual({ a: 1 });
  });

  it('surfaces the message from an XML error body', async () => {
    respond(
      '<RESULT><CODE>INFO-100</CODE><MESSAGE><![CDATA[인증키가 유효하지 않습니다.]]></MESSAGE></RESULT>',
    );
    await expect(fetchJson('http://x')).rejects.toThrow(
      '인증키가 유효하지 않습니다.',
    );
  });
});
