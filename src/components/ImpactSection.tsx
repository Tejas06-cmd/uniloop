'use client';

import { formatMinorMoney } from '@/lib/money';
import type { ImpactMetrics } from '@/lib/types';

export function ImpactSection({
  impact,
  loading,
}: {
  impact: ImpactMetrics | null;
  loading: boolean;
}) {
  const stats: [string, string | number][] = impact
    ? [
        ['Confirmed purchases', impact.confirmedPurchases],
        ['Items collected', impact.collectedItems],
        ['Estimated student savings', formatMinorMoney(impact.estimatedSavingsMinor, impact.currency)],
      ]
    : [
        ['Confirmed purchases', loading ? '…' : 0],
        ['Items collected', loading ? '…' : 0],
        ['Estimated student savings', loading ? '…' : '₹0'],
      ];

  return (
    <section className="impact">
      <h2>Campus Impact</h2>
      <div className="stats">
        {stats.map(([label, value]) => (
          <div className="stat" key={label}>
            <b>{value}</b>
            {label}
          </div>
        ))}
      </div>
      <p className="mute" style={{ marginTop: 12, fontSize: 13 }}>
        {impact?.note ||
          'Estimated savings are calculated from confirmed paid orders where an original price was provided.'}
      </p>
    </section>
  );
}

export function ActivityCharts({ impact }: { impact: ImpactMetrics | null }) {
  const renderBars = (title: string, data: [string, number][]) => {
    const max = Math.max(1, ...data.map((d) => d[1]));
    return (
      <div className="panel">
        <h3>{title}</h3>
        <div className="bars">
          {data.map(([k, v]) => (
            <div key={k}>
              <b>{v}</b>
              <i style={{ height: (v / max) * 90 + 2 }} />
              <span>{k}</span>
            </div>
          ))}
        </div>
      </div>
    );
  };

  const catData: [string, number][] = (impact?.popularCategories || []).map((c) => [
    c.category,
    c.count,
  ]);
  const weekData: [string, number][] = (impact?.recentActivity || []).map((d) => [d.label, d.count]);

  return (
    <section>
      <div className="info">
        {renderBars('Popular categories', catData.length ? catData : [['No data', 0]])}
        {renderBars('Recent 7 days', weekData.length ? weekData : [['Today', 0]])}
      </div>
      {impact && impact.confirmedPurchases === 0 && (
        <p className="mute" style={{ marginTop: 10, fontSize: 13 }}>
          No confirmed orders yet. Complete a Stripe test checkout to populate Campus Impact.
        </p>
      )}
    </section>
  );
}
