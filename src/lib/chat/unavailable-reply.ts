/** Fixed educational copy for turns where a generated response cannot be screened. */
export function unavailableReply(text: string, greeting = false): string {
  if (greeting) return "Hi, I’m Pluto. Try asking about cash flow, net worth, or what happens if income stops.";
  if (/\b(?:net worth|assets? and debts?)\b/i.test(text))
    return "Net worth is what you own minus what you owe. Paying a card from checking lowers both cash and debt by the same amount, so the payment itself leaves net worth unchanged.";
  if (/\b(?:lose my (?:job|income)|income stops|paycheck stops|cash buffer|emergency fund)\b/i.test(text))
    return "A cash buffer is money available for bills when income stops. In Galaxy, “What if I lose my income?” shows when the demo accounts would first fall short under the forecast assumptions.";
  if (/\b(?:cash flow|budget|monthly spending|spend less)\b/i.test(text))
    return "Cash flow compares what comes in with what goes out. “Am I okay?” shows that comparison, and “What can I change?” lets you preview a change in monthly spending.";
  return "Pluto’s reply checker is temporarily unavailable. Galaxy’s balance, income-loss and monthly-change tools are still available.";
}
