/**
 * A software passkey (WebAuthn authenticator) for tests: ES256 keys from WebCrypto, "none" attestation, user verified.
 * Works in Node and in a browser (it only uses globalThis.crypto). Takes and returns the JSON shapes that
 * @simplewebauthn/browser hands to and gets from the server.
 */
type Bytes = Uint8Array;
const enc = new TextEncoder();
const b64u = (b: Bytes) => btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64u = (s: string) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4)), (c) => c.charCodeAt(0));
const concat = (...parts: Bytes[]) => { const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0)); let o = 0; for (const p of parts) { out.set(p, o); o += p.length; } return out; };
const u32 = (n: number) => new Uint8Array([(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255]);
const sha256 = async (b: Bytes) => new Uint8Array(await crypto.subtle.digest('SHA-256', b as BufferSource));

/* Minimal CBOR: unsigned/negative ints, byte and text strings, maps */
type Cbor = number | string | Bytes | Map<Cbor, Cbor> | { [k: string]: Cbor };
function head(major: number, n: number) {
  if (n < 24) return new Uint8Array([(major << 5) | n]);
  if (n < 256) return new Uint8Array([(major << 5) | 24, n]);
  if (n < 65536) return new Uint8Array([(major << 5) | 25, n >> 8, n & 255]);
  return concat(new Uint8Array([(major << 5) | 26]), u32(n));
}
function cbor(v: Cbor): Bytes {
  if (typeof v === 'number') return v >= 0 ? head(0, v) : head(1, -1 - v);
  if (typeof v === 'string') { const b = enc.encode(v); return concat(head(3, b.length), b); }
  if (v instanceof Uint8Array) return concat(head(2, v.length), v);
  const entries = v instanceof Map ? [...v.entries()] : Object.entries(v);
  return concat(head(5, entries.length), ...entries.flatMap(([k, x]) => [cbor(k), cbor(x)]));
}

/** DER-encodes a raw r||s ECDSA signature (WebCrypto gives raw; WebAuthn wants DER). */
function der(raw: Bytes) {
  const int = (x: Bytes) => { let i = 0; while (i < x.length - 1 && x[i] === 0) i++; x = x.slice(i); if (x[0] & 0x80) x = concat(new Uint8Array([0]), x); return concat(new Uint8Array([2, x.length]), x); };
  const body = concat(int(raw.slice(0, 32)), int(raw.slice(32)));
  return concat(new Uint8Array([0x30, body.length]), body);
}

export type SoftPasskey = { credentialId: string; rpId: string; userHandle: string; privateJwk: JsonWebKey; counter: number };

type CreationOptions = { challenge: string; rp: { id?: string }; user: { id: string } };
type RequestOptions = { challenge: string; rpId?: string; allowCredentials?: { id: string }[] };

export async function softCreate(options: CreationOptions, origin: string, opts: { userVerified?: boolean; rpId?: string } = {}) {
  const rpId = opts.rpId ?? options.rp.id ?? new URL(origin).hostname;
  const pair = (await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify'])) as CryptoKeyPair;
  const pub = await crypto.subtle.exportKey('jwk', pair.publicKey);
  const credId = crypto.getRandomValues(new Uint8Array(32));
  const cose = cbor(new Map<Cbor, Cbor>([[1, 2], [3, -7], [-1, 1], [-2, unb64u(pub.x!)], [-3, unb64u(pub.y!)]]));
  const flags = 0x01 | (opts.userVerified === false ? 0 : 0x04) | 0x40; // UP, UV, AT
  const authData = concat(await sha256(enc.encode(rpId)), new Uint8Array([flags]), u32(0), new Uint8Array(16), new Uint8Array([0, credId.length]), credId, cose);
  const clientDataJSON = enc.encode(JSON.stringify({ type: 'webauthn.create', challenge: options.challenge, origin, crossOrigin: false }));
  const attestationObject = cbor({ fmt: 'none', attStmt: new Map(), authData });
  const id = b64u(credId);
  const passkey: SoftPasskey = { credentialId: id, rpId, userHandle: options.user.id, privateJwk: await crypto.subtle.exportKey('jwk', pair.privateKey), counter: 0 };
  const response = {
    id, rawId: id, type: 'public-key', clientExtensionResults: {}, authenticatorAttachment: 'platform',
    response: { clientDataJSON: b64u(clientDataJSON), attestationObject: b64u(attestationObject), transports: ['internal', 'hybrid'] },
  };
  return { response, passkey };
}

export async function softGet(options: RequestOptions, origin: string, passkey: SoftPasskey, opts: { userVerified?: boolean; counter?: number } = {}) {
  passkey.counter = opts.counter ?? passkey.counter + 1;
  const flags = 0x01 | (opts.userVerified === false ? 0 : 0x04);
  const authData = concat(await sha256(enc.encode(passkey.rpId)), new Uint8Array([flags]), u32(passkey.counter));
  const clientDataJSON = enc.encode(JSON.stringify({ type: 'webauthn.get', challenge: options.challenge, origin, crossOrigin: false }));
  const key = await crypto.subtle.importKey('jwk', passkey.privateJwk, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  const sig = new Uint8Array(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, concat(authData, await sha256(clientDataJSON)) as BufferSource));
  return {
    id: passkey.credentialId, rawId: passkey.credentialId, type: 'public-key', clientExtensionResults: {}, authenticatorAttachment: 'platform',
    response: { clientDataJSON: b64u(clientDataJSON), authenticatorData: b64u(authData), signature: b64u(der(sig)), userHandle: passkey.userHandle },
  };
}

/**
 * For browser checks: replaces navigator.credentials with this software passkey (kept in localStorage), so the portal's
 * real passkey buttons can be clicked through without a phone. Not used by the site itself.
 */
export function installInBrowser() {
  const store = 'soft-passkeys';
  const load = (): SoftPasskey[] => JSON.parse(localStorage.getItem(store) ?? '[]');
  const save = (list: SoftPasskey[]) => localStorage.setItem(store, JSON.stringify(list));
  const toB64 = (b: ArrayBuffer | ArrayBufferView) => b64u(new Uint8Array(b instanceof ArrayBuffer ? b : b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)));
  const buf = (s: string) => unb64u(s).buffer;
  const wrap = (json: { id: string; type: string; authenticatorAttachment: string; response: Record<string, unknown> }, kind: 'create' | 'get') => {
    const r = json.response;
    const response = kind === 'create'
      ? { clientDataJSON: buf(r.clientDataJSON as string), attestationObject: buf(r.attestationObject as string), getTransports: () => r.transports }
      : { clientDataJSON: buf(r.clientDataJSON as string), authenticatorData: buf(r.authenticatorData as string), signature: buf(r.signature as string), userHandle: buf(r.userHandle as string) };
    return { id: json.id, rawId: buf(json.id), type: json.type, authenticatorAttachment: json.authenticatorAttachment, response, getClientExtensionResults: () => ({}) };
  };
  const creds = navigator.credentials as unknown as Record<string, unknown>;
  creds.create = async ({ publicKey: o }: { publicKey: { challenge: ArrayBuffer; rp: { id?: string }; user: { id: ArrayBuffer } } }) => {
    const { response, passkey } = await softCreate({ challenge: toB64(o.challenge), rp: o.rp, user: { id: toB64(o.user.id) } }, location.origin);
    save([...load(), passkey]);
    return wrap(response, 'create');
  };
  creds.get = async ({ publicKey: o }: { publicKey: { challenge: ArrayBuffer; rpId?: string; allowCredentials?: { id: ArrayBuffer }[] } }) => {
    const allowed = o.allowCredentials?.map((c) => toB64(c.id));
    const list = load();
    const pk = list.find((p) => (!allowed?.length || allowed.includes(p.credentialId)) && (!o.rpId || p.rpId === o.rpId));
    if (!pk) throw new DOMException('No passkey', 'NotAllowedError');
    const json = await softGet({ challenge: toB64(o.challenge) }, location.origin, pk);
    save(list);
    return wrap(json, 'get');
  };
  return 'soft passkey installed';
}
