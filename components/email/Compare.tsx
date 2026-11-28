import { Icon } from '@/components/Icon';
import { COMPARISON, TIER_INFO, TIERS, type Tier } from '@/lib/email/titan-plans';
import c from './compare.module.css';

/** Feature-by-feature comparison of the three Titan tiers. Only tiers we sell are shown. */
export function EmailCompare({ tiers = TIERS, names }: { tiers?: Tier[]; names?: Partial<Record<Tier, string>> }) {
  const cols = TIERS.map((t, i) => ({ tier: t, i })).filter((x) => tiers.includes(x.tier));
  return (
    <div className={c.wrap}>
      <table className={c.table}>
        <thead>
          <tr>
            <th scope="col"><span className="sr-only">Feature</span></th>
            {cols.map(({ tier }) => <th key={tier} scope="col">{names?.[tier] ?? TIER_INFO[tier].name}</th>)}
          </tr>
        </thead>
        {COMPARISON.map((g) => (
          <tbody key={g.group}>
            <tr className={c.group}><th colSpan={cols.length + 1} scope="colgroup">{g.group}</th></tr>
            {g.rows.map((r) => (
              <tr key={r.label}>
                <th scope="row">{r.label}</th>
                {cols.map(({ tier, i }) => {
                  const v = r.values[i];
                  return (
                    <td key={tier}>
                      {v === true ? <Icon name="check" size={16} strokeWidth={2.4} stroke="var(--green)" aria-label="Included" />
                        : v === false ? <span className={c.no} aria-label="Not included">—</span>
                        : <span className={c.value}>{v}</span>}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        ))}
      </table>
    </div>
  );
}
