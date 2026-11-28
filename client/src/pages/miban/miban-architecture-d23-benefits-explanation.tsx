import {
  MIBAN_D23_POLICY, mibanD23PolicyNotes, mibanD23RuleExplanation, mibanD23RuleNote,
  readMibanD23FrozenExplanation, type MibanD23Rule,
} from "../../../../shared/miban-architecture-d23";

/** No data fetching, hand-selected coupon, additional guard or alternate price.
 * Caller supplies only its already authenticated, actual rule/quote/snapshot. */
export function MibanD23BenefitsExplanation({ explanation, historical = false }: {
  explanation?: unknown;
  historical?: boolean;
}) {
  const frozen = readMibanD23FrozenExplanation(explanation);
  if (historical && !frozen) return <p data-d23-policy-unknown className="mt-1 text-[11px] leading-5 text-gray-500">本单未留存优惠说明版本，原退券政策待核对；不按当前规则回改旧核销。</p>;
  const notes = frozen?.notes ?? mibanD23PolicyNotes();
  return <details data-d23-benefits-explanation className="mt-1 min-w-0 text-[11px] leading-5 text-gray-500">
    <summary className="cursor-pointer py-1 text-gray-600">优惠互斥、门槛与退券说明</summary>
    <ul className="space-y-1 pb-1 pl-3">
      {notes.map(note => <li key={note} className="break-words">{note}</li>)}
      {frozen?.rules.map(rule => <li key={rule.ruleId} className="break-words">{mibanD23RuleNote(rule)}</li>)}
    </ul>
    {frozen && <p className="break-words text-gray-400">以上覆盖范围金额属于原整次结算，不代表当前单个子单金额。</p>}
    <p className="break-words text-gray-400">{historical ? "成交时说明" : "当前算法说明"}版本：{frozen?.policyVersion ?? MIBAN_D23_POLICY.version}</p>
  </details>;
}

export function MibanD23RuleExplanation({ rule, scopeLabel }: { rule: MibanD23Rule; scopeLabel?: string }) {
  try {
    const explanation = mibanD23RuleExplanation(rule);
    if (scopeLabel) explanation.scope = scopeLabel;
    return <p data-d23-rule-explanation className="mt-1 break-words text-[11px] leading-5 text-gray-500">{mibanD23RuleNote(explanation)}</p>;
  } catch {
    return <p data-d23-rule-unknown className="text-[11px] leading-5 text-gray-500">该优惠规则说明资料不完整，需核对。</p>;
  }
}
