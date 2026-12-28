/**
 * A working model of how Orbit would store real people, if it ever had any. It has none today.
 *
 * Two systems that never hold the whole picture. One knows who you are, the other knows your
 * monthly totals, and each is locked with its own key. The only thing they share is a code made
 * from your email with a third, secret key. Everything here is standard Web Crypto, no made-up
 * scrambling: HMAC-SHA-256 for the code, AES-256-GCM for the locking.
 *
 * Why not a plain hash? The same email always gives the same hash, so anyone can hash a list of
 * likely emails and look for a match (FTC, "No, hashing still doesn't make your data anonymous").
 * A keyed hash can't be guessed that way without the key.
 */

const enc = new TextEncoder();
const hex = (b: ArrayBuffer | Uint8Array) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");
const tidy = (email: string) => email.trim().toLowerCase();

export type Locked = { iv: Uint8Array<ArrayBuffer>; data: ArrayBuffer };
export type Keys = { code: CryptoKey; who: CryptoKey; money: CryptoKey };
export type Vault = {
  /** System 1: who someone is, locked, filed under their code. */
  who: { code: string; locked: Locked };
  /** System 2: what they spend, locked with a different key, filed under the same code. */
  money: { code: string; locked: Locked };
};

const newKey = () => crypto.subtle.generateKey({ name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);

/** Three separate keys. They can be used but not read out, and they vanish with the page. */
export async function makeKeys(): Promise<Keys> {
  const [code, who, money] = await Promise.all([
    crypto.subtle.generateKey({ name: "HMAC", hash: "SHA-256" }, false, ["sign"]) as Promise<CryptoKey>,
    newKey() as Promise<CryptoKey>,
    newKey() as Promise<CryptoKey>,
  ]);
  return { code, who, money };
}

/** A plain hash: scrambled, but anyone can make the same one. */
export const plainHash = async (email: string) => hex(await crypto.subtle.digest("SHA-256", enc.encode(tidy(email))));

/** A keyed hash: the same idea, but useless to anyone without the key. */
export const keyedHash = async (key: CryptoKey, email: string) => hex(await crypto.subtle.sign("HMAC", key, enc.encode(tidy(email))));

async function lock(key: CryptoKey, value: unknown): Promise<Locked> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  return { iv, data: await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, enc.encode(JSON.stringify(value))) };
}

/** Opens a record, or returns null: the wrong key gives nothing at all, not a scrambled answer. */
export async function unlock<T>(key: CryptoKey, box: Locked): Promise<T | null> {
  try {
    const open = await crypto.subtle.decrypt({ name: "AES-GCM", iv: box.iv }, key, box.data);
    return JSON.parse(new TextDecoder().decode(open)) as T;
  } catch {
    return null;
  }
}

export async function store(keys: Keys, email: string, totals: Record<string, number>): Promise<Vault> {
  const code = (await keyedHash(keys.code, email)).slice(0, 16);
  const [who, money] = await Promise.all([lock(keys.who, { email: tidy(email) }), lock(keys.money, totals)]);
  return { who: { code, locked: who }, money: { code, locked: money } };
}

/** What a thief who stole a system would be looking at. */
export const lockedText = (box: Locked) => hex(box.data).slice(0, 48);

const NAMES =
  "alex sam taylor morgan casey riley jamie avery quinn chris emma olivia noah liam mia ava ethan lucas maria jose david daniel sarah anna jordan kevin emily james john michael grace chloe ryan tyler jack leo zoe maya nina omar priya wei ana luis carlos sofia isaac aaron adam ben".split(
    " ",
  );

/** Plays the thief: hashes likely emails at the same school and looks for a match. */
export async function guessEmail(hash: string, like: string): Promise<{ tries: number; found: string | null }> {
  const domain = tidy(like).split("@")[1] || "school.edu";
  for (let i = 0; i < NAMES.length; i++) {
    const guess = `${NAMES[i]}@${domain}`;
    if ((await plainHash(guess)) === hash) return { tries: i + 1, found: guess };
  }
  return { tries: NAMES.length, found: null };
}
