// The workspace's one log (D71): a code, numbers and short codes. No names, Discord ids, tokens or roster
// fields can reach it, because the type takes nothing else: a string goes in only through `logCode`, which
// keeps a short code (a content type, Discord's error code, a region) and turns anything else into "other".
// lib/private never imports lib/notify* or lib/discord-*.
declare const LOG_CODE: unique symbol;
export type LogCode = string & { readonly [LOG_CODE]: true };

export function logCode(value: string | null | undefined): LogCode {
  return (value && /^[a-z0-9_./+-]{1,40}$/i.test(value) ? value : "other") as LogCode;
}

export function privateLog(code: string, fields: Record<string, number | LogCode> = {}): void {
  console.info(JSON.stringify({ code, ...fields }));
}
