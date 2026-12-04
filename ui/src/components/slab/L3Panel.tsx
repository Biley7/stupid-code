// L3 Architecture lens (Requirement 22). All backend text is rendered via PlainText.
// L3 shows no blast radius, impact_score, or mastery indication (22.9).

import type { L3Explanation } from '../../api/types';
import { PlainText } from '../shared/PlainText';

export interface L3PanelProps {
  l3: L3Explanation;
}

function NotApplicable() {
  return (
    <span className="text-muted">
      <span aria-hidden="true">— </span>not applicable
    </span>
  );
}

export function L3Panel({ l3 }: L3PanelProps) {
  return (
    <div className="flex min-w-0 flex-col gap-4">
      <section aria-labelledby="l3-pattern">
        <h3 id="l3-pattern" className="m-0 text-xs font-semibold uppercase text-muted">
          Topology pattern
        </h3>
        <PlainText as="p" className="m-0 mt-1 break-words font-semibold text-bone" text={l3.topology_pattern} />
      </section>

      <section aria-labelledby="l3-why">
        <h3 id="l3-why" className="m-0 text-xs font-semibold uppercase text-muted">
          Why this folder structure
        </h3>
        <PlainText as="p" className="m-0 mt-1 break-words text-bone" text={l3.why_this_folder_structure} />
      </section>

      <section aria-labelledby="l3-evidence">
        <h3 id="l3-evidence" className="m-0 text-xs font-semibold uppercase text-muted">
          Structural evidence
        </h3>
        <ul className="m-0 mt-1 flex list-none flex-col gap-1 p-0">
          {l3.structural_evidence.map((e, i) => (
            <li key={i} className="min-w-0 border border-hairline p-2">
              <PlainText className="break-words text-bone" text={e} />
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="l3-matrix">
        <h3 id="l3-matrix" className="m-0 text-xs font-semibold uppercase text-muted">
          Counterfactual tradeoffs
        </h3>
        {l3.alternatives.length === 0 ? (
          <p className="m-0 mt-1 text-muted">No alternatives were returned</p>
        ) : (
          <table className="mt-2 block w-full text-left text-sm" aria-labelledby="l3-matrix">
            <caption className="sr-only">
              Counterfactual tradeoff matrix comparing the selected pattern with alternatives
            </caption>
            <thead className="sr-only">
              <tr>
                <th scope="col">Pattern</th>
                <th scope="col">Why not selected</th>
                <th scope="col">When to switch</th>
              </tr>
            </thead>
            <tbody className="flex flex-col gap-2">
              <tr className="block border border-hairline bg-obsidian/50 p-2.5">
                <th scope="row" className="flex flex-wrap items-center justify-between gap-2 font-normal text-bone">
                  <PlainText className="break-words font-semibold" text={l3.topology_pattern} />
                  <span className="border border-verified px-1.5 py-0.5 text-xs font-semibold uppercase text-verified">
                    Selected
                  </span>
                </th>
                <td className="mt-1 block text-xs text-muted">
                  Why not selected: <NotApplicable />
                </td>
                <td className="mt-0.5 block text-xs text-muted">
                  When to switch: <NotApplicable />
                </td>
              </tr>
              {l3.alternatives.map((a, i) => (
                <tr key={i} className="block border border-hairline p-2.5">
                  <th scope="row" className="block font-semibold text-bone">
                    <PlainText className="break-words" text={a.pattern_name} />
                  </th>
                  <td className="mt-1.5 block">
                    <span className="block text-xs text-muted">Why not selected</span>
                    <PlainText className="mt-0.5 block break-words text-bone" text={a.why_not_chosen} />
                  </td>
                  <td className="mt-1.5 block">
                    <span className="block text-xs text-muted">When to switch</span>
                    <PlainText className="mt-0.5 block break-words text-bone" text={a.when_to_switch} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      {l3.spec_rationale !== null && (
        <section aria-labelledby="l3-spec">
          <h3 id="l3-spec" className="m-0 text-xs font-semibold uppercase text-muted">
            Spec rationale
          </h3>
          <PlainText as="p" className="m-0 mt-1 text-bone" text={l3.spec_rationale} />
        </section>
      )}
    </div>
  );
}
