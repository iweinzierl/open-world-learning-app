// Passwörter nur als Argon2id-Hash (Issue #13). Standardwerte von @node-rs/argon2 (m=19 MiB, t=2, p=1)
// entsprechen der OWASP-Empfehlung.
import { hash, verify, Algorithm } from '@node-rs/argon2';

export const PASSWORT_MIN = 4; // kurz genug für ein Kind, das Tablet bleibt ja angemeldet
export const PASSWORT_MAX = 200;

export function hashePasswort(passwort) {
  return hash(passwort, { algorithm: Algorithm.Argon2id });
}

// Vergleichs-Hash für unbekannte Namen: Die Antwort dauert gleich lang, ob es den Namen gibt oder nicht
let attrappe = null;

export async function pruefePasswort(passwortHash, passwort) {
  if (!passwortHash) {
    attrappe ??= await hashePasswort('attrappe-fuer-unbekannte-namen');
    await verify(attrappe, passwort).catch(() => false);
    return false;
  }
  try {
    return await verify(passwortHash, passwort);
  } catch {
    return false; // kein gültiger Hash
  }
}
