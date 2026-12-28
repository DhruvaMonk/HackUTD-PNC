/**
 * Takes private details out of a chat message before it is saved or sent anywhere.
 *
 * Plain pattern matching, on purpose: a model that had to read the message to clean it would
 * already have seen it. It runs in the browser first, so the original never leaves the page,
 * and again on our server in case something reaches it another way. It catches things with a
 * shape (numbers, emails, addresses). It can't recognise a name, so the message box still asks
 * people to leave names out.
 */

type Rule = { label: string; plural: string; find: RegExp; ok?: (match: string) => boolean };

const digits = (s: string) => s.replace(/\D/g, "");

/** The check digit every real card number passes, so an ordinary long number isn't called a card. */
function isCard(s: string): boolean {
  const d = digits(s);
  if (d.length < 13 || d.length > 19) return false;
  let sum = 0;
  for (let i = 0; i < d.length; i++) {
    let n = Number(d[d.length - 1 - i]);
    if (i % 2) n = n > 4 ? n * 2 - 9 : n * 2;
    sum += n;
  }
  return sum % 10 === 0;
}

// order matters: the most specific shape claims its digits first
const RULES: Rule[] = [
  { label: "email", plural: "emails", find: /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g },
  { label: "secret key", plural: "secret keys", find: /\b(?:nvapi|sk|pk|ghp|xoxb)[-_][\w-]{16,}/g },
  { label: "card number", plural: "card numbers", find: /(?<![\d$.])\d(?:[ -]?\d){12,18}(?![\d.]\d)/g, ok: isCard },
  { label: "Social Security number", plural: "Social Security numbers", find: /(?<![\d-])\d{3}[- ]\d{2}[- ]\d{4}(?![\d-])/g },
  { label: "phone number", plural: "phone numbers", find: /(?<![\d$])(?:\+?1[ .-]?)?(?:\(\d{3}\) ?|\d{3}[ .-])\d{3}[ .-]\d{4}(?!\d)/g },
  // eight or more digits in a row that isn't money: an account, routing or ID number
  { label: "account number", plural: "account numbers", find: /(?<![\d$,.-])\d{8,17}(?![\d,-]|\.\d)/g },
  {
    label: "street address",
    plural: "street addresses",
    find: /\b\d{1,5} (?:[NSEW]\.? )?(?:[A-Z][\w'-]* ){1,3}(?:Street|St|Avenue|Ave|Road|Rd|Drive|Dr|Lane|Ln|Boulevard|Blvd|Court|Ct|Way|Place|Pl|Circle|Cir|Parkway|Pkwy)\b\.?/g,
  },
];

export type Redaction = {
  text: string;
  /** What was taken out, in words ("1 card number"). Never the values. */
  removed: string[];
};

export function redact(input: string): Redaction {
  let text = input;
  const removed: string[] = [];
  for (const r of RULES) {
    let n = 0;
    text = text.replace(r.find, (m) => {
      if (r.ok && !r.ok(m)) return m;
      n++;
      return `[${r.label} removed]`;
    });
    if (n) removed.push(`${n} ${n === 1 ? r.label : r.plural}`);
  }
  return { text, removed };
}

/** The line the chat shows afterwards, or null when there was nothing to remove. */
export function redactionNotice(removed: string[]): string | null {
  if (!removed.length) return null;
  const list = removed.length === 1 ? removed[0] : `${removed.slice(0, -1).join(", ")} and ${removed[removed.length - 1]}`;
  return `Took out ${list} before sending.`;
}
