/** Passwortverschlüsselung mit AES-256-GCM und PBKDF2-SHA-256 (Web Crypto). */
export const ITERATIONS = 600_000

const b64 = (b: Uint8Array) => {
  let s = ''
  for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000))
  return btoa(s)
}
const unb64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0))

async function deriveKey(password: string, salt: Uint8Array<ArrayBuffer>, iterations: number) {
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(password.normalize('NFC')), 'PBKDF2', false, ['deriveKey'])
  return crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt'])
}

export interface Encrypted { salt: string; iv: string; iterations: number; data: string }

export async function encrypt(text: string, password: string, iterations = ITERATIONS): Promise<Encrypted> {
  const salt = crypto.getRandomValues(new Uint8Array(16))
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const key = await deriveKey(password, salt, iterations)
  const data = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(text))
  return { salt: b64(salt), iv: b64(iv), iterations, data: b64(new Uint8Array(data)) }
}

/** Wirft bei falschem Passwort oder veränderten Daten. */
export async function decrypt(e: Encrypted, password: string): Promise<string> {
  const key = await deriveKey(password, unb64(e.salt), e.iterations)
  const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(e.iv) }, key, unb64(e.data))
  return new TextDecoder().decode(plain)
}
