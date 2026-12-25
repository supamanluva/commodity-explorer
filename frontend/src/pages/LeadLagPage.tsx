import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ChoiceGroup, ErrorState, LoadingState, PageHeader, Panel } from '../components/UI';
import { getLeadLag } from '../data';
import { formatCorrelation } from '../format';
import { useAsync } from '../hooks';
import type { LeadLagPair, LeadLagStat, Meta } from '../types';

type SortKey = 'strength' | 'corr' | 'p_value' | 'n';
type SortDirection = 'asc' | 'desc';

interface Row {
  pair: LeadLagPair;
  stat: LeadLagStat;
}

export function LeadLagPage({ meta }: { meta: Meta }) {
  const { data, error, loading, retry } = useAsync(getLeadLag, []);
  const [lag, setLag] = useState(String(meta.lags[0] ?? '1'));
  const [sortKey, setSortKey] = useState<SortKey>('strength');
  const [direction, setDirection] = useState<SortDirection>('desc');

  const rows = useMemo<Row[]>(() => {
    if (!data) return [];
    const result = data.pairs.flatMap((pair) => {
      const stat = pair.by_lag[lag];
      return stat ? [{ pair, stat }] : [];
    });
    const multiplier = direction === 'asc' ? 1 : -1;
    return result.sort((a, b) => {
      if (sortKey === 'strength') {
        const difference = (Math.abs(a.stat.corr) - Math.abs(b.stat.corr)) * multiplier;
        return difference || a.pair.leader.localeCompare(b.pair.leader) || a.pair.follower.localeCompare(b.pair.follower);
      }
      return (a.stat[sortKey] - b.stat[sortKey]) * multiplier;
    });
  }, [data, lag, sortKey, direction]);

  const changeSort = (key: SortKey) => {
    if (key === sortKey) {
      setDirection((current) => current === 'desc' ? 'asc' : 'desc');
    } else {
      setSortKey(key);
      setDirection(key === 'p_value' ? 'asc' : 'desc');
    }
  };

  const sortProps = (key: SortKey) => {
    const ariaSort: 'ascending' | 'descending' | 'none' = sortKey === key
      ? (direction === 'asc' ? 'ascending' : 'descending')
      : 'none';
    return { 'aria-sort': ariaSort };
  };

  if (loading) return <LoadingState label="Loading lead-lag statistics" />;
  if (error || !data) return <ErrorState message={error ?? 'Lead-lag statistics are unavailable.'} retry={retry} />;

  return (
    <>
      <PageHeader eyebrow="Lead-lag" title="Does one asset move before another?">
        <p>
          Each row compares a leader’s return on day t with a follower’s return after the selected lag.
          Positive and negative values describe the direction of the historical linear relationship.
        </p>
      </PageHeader>

      <div className="caution-note" role="note">
        <strong>Small effects, many comparisons.</strong>
        <span>These correlations are expected to be small. With this many pairs, some will look statistically significant by chance; a low p-value alone is not evidence of a durable relationship.</span>
      </div>

      <Panel
        title={`Ordered pairs · ${lag}-trading-day lag`}
        description={`${rows.length} ordered pairs, initially ranked by absolute correlation. Select column headings to change the sort.`}
        action={
          <ChoiceGroup
            label="Lag in trading days"
            value={lag}
            options={meta.lags.map((days) => ({ value: String(days), label: `${days}d` }))}
            onChange={setLag}
          />
        }
      >
        <div className="table-scroll leadlag-table">
          <table>
            <thead>
              <tr>
                <th>Leader (day t)</th>
                <th>Follower (t + {lag})</th>
                <th {...sortProps('corr')} className="numeric">
                  <button type="button" onClick={() => changeSort('corr')}>Correlation <span aria-hidden="true">↕</span></button>
                </th>
                <th {...sortProps('strength')} className="numeric">
                  <button type="button" onClick={() => changeSort('strength')}>|Strength| <span aria-hidden="true">↕</span></button>
                </th>
                <th {...sortProps('p_value')} className="numeric">
                  <button type="button" onClick={() => changeSort('p_value')}>p-value <span aria-hidden="true">↕</span></button>
                </th>
                <th {...sortProps('n')} className="numeric">
                  <button type="button" onClick={() => changeSort('n')}>n <span aria-hidden="true">↕</span></button>
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map(({ pair, stat }) => (
                <tr key={`${pair.leader}-${pair.follower}`}>
                  <td><Link to={`/pair/${pair.leader}/${pair.follower}`}>{pair.leader}</Link></td>
                  <td><Link to={`/pair/${pair.leader}/${pair.follower}`}>{pair.follower}</Link></td>
                  <td className={`numeric ${stat.corr > 0 ? 'value-positive' : stat.corr < 0 ? 'value-negative' : ''}`}>
                    {formatCorrelation(stat.corr)}
                  </td>
                  <td className="numeric">{Math.abs(stat.corr).toFixed(4)}</td>
                  <td className="numeric">{stat.p_value.toFixed(4)}</td>
                  <td className="numeric">{stat.n.toLocaleString('en')}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>
    </>
  );
}
