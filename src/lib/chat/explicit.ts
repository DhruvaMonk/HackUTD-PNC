import { mergeProfile, validateAdjustment } from "./profile";
import type { Profile, Observation } from "./types";

/** Only complete, unambiguous declarations bypass model extraction. */
export function explicitUpdate(text: string, profile: Profile, months: string[]) {
  const unchanged = (reply: string) => ({ profile, reply });
  if (/^my roommate['’]s rent\b/i.test(text))
    return unchanged("I didn't change your forecast because that's your roommate's rent.");

  const rent = /^my rent (?:goes up to|goes down to|will be|changes to|rises to) \$?(\d{1,3}(?:,\d{3})+|\d+)(?:\.(\d{2}))? (?:in|from|starting) ([a-z]+)(?: (\d{4}))?[.!]?$/i.exec(text);
  if (rent) {
    const month = rent[3].toLowerCase();
    const names = "january february march april may june july august september october november december".split(" ");
    const startMonth = months.find(m => {
      const [abbr, year] = m.toLowerCase().split(" ");
      return (month === abbr || names.find(n => n.startsWith(abbr)) === month) && (!rent[4] || year === rent[4]);
    });
    const amount = Number(rent[1].replaceAll(",", "") + "." + (rent[2] ?? "00"));
    if (!startMonth || amount > 10000000 || !amount)
      return unchanged("I couldn't confirm that amount and month in your forecast.");
    const checked = validateAdjustment({
      category: "housing", kind: "level_shift", mode: "set", direction: "increase",
      amount, startMonth, everyMonths: 1, evidence: text, note: "Rent from " + startMonth,
    }, [text], months, ["housing"]);
    if (!checked.ok) return unchanged("I didn't change your forecast because " + checked.reason + ".");
    const previous = profile.adjustments.filter(a => a.category === "housing" && a.mode === "set");
    if (previous.some(a => a.startOffset === checked.adjustment.startOffset && a.amount === amount))
      return unchanged("That rent is already in your forecast.");
    if (previous.length || profile.adjustments.length >= 24)
      return unchanged("Remove the previous plan in Learned before adding this one.");
    return { profile: mergeProfile(profile, { adjustments: [checked.adjustment] }),
      reply: "I saved your rent change for " + startMonth + ". You can undo it in Learned." };
  }

  if (text.length > 500 || /[?\d$]|\b(?:if|might|maybe|not|never|instead)\b/i.test(text)) return null;
  let kind: Observation["kind"];
  if (/^i(?:['’]m| am) saving (?:for|to) .+/i.test(text)) kind = "goal";
  else if (/^i (?:order|buy|check|spend|eat|shop) .+\b(?:whenever|every|daily|weekly|usually)\b/i.test(text)) kind = "habit";
  else return null;
  const fact = { kind, evidence: text, statement: text, confidence: 1 };
  return { profile: mergeProfile(profile, { newFacts: [fact] }),
    reply: kind === "goal" ? "I saved that goal. When would you like to reach it?"
      : "I saved that habit without changing your forecast. Would you like to explore it?" };
}
