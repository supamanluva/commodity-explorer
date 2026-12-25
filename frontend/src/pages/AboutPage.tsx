import { PageHeader, Panel } from '../components/UI';
import { formatDateTime } from '../format';
import type { Meta } from '../types';

export function AboutPage({ meta }: { meta: Meta }) {
  return (
    <>
      <PageHeader eyebrow="About the data" title="Read the history with care">
        <p>
          This explorer describes how selected assets behaved in the past. It does not forecast future
          prices, establish causation, or provide investment advice.
        </p>
      </PageHeader>

      <div className="about-grid">
        <Panel title="Correlation of returns">
          <p>A Pearson correlation summarizes the linear relationship between two series of daily returns. Values near +1 indicate that returns tended to move together; values near −1 indicate opposite movement. Values near 0 indicate little linear co-movement.</p>
          <p>Price levels are not used for these correlations. A shared trend in prices can otherwise create a misleading impression of a close relationship. Quoted price charts can also differ from the statistics because energy and agriculture futures switch-day steps are excluded from returns while metals are not adjusted.</p>
        </Panel>
        <Panel title="Percent and difference returns">
          <p><strong>pct</strong> assets use percent change: today’s close divided by yesterday’s close, minus one, times 100. Their moves are shown in percent.</p>
          <p><strong>diff</strong> assets use the simple difference between closes. This is used for series already expressed as rates, such as a bond yield; their moves are shown in percentage points (pp).</p>
        </Panel>
        <Panel title="Rolling windows and lead-lag">
          <p>Rolling correlations use a moving number of trading days and are sampled weekly. A gap means the window was incomplete or had too little overlapping history.</p>
          <p>Lead-lag statistics compare a leader’s return on day t with a follower’s return after a set number of trading days. The effects are small, and testing many ordered pairs means some low p-values will occur by chance. Correlation and temporal ordering do not establish causation.</p>
        </Panel>
        <Panel title="Event studies and their limits">
          <p>Offset 0 is the last close before an event. Offset 1 is the close on the event date, or the next trading day for a non-trading date. A horizon measures the move from offset 0 to that later offset.</p>
          <p>The baseline is the average move of the same length over the asset’s full history. Multi-day moves compound non-switch steps for adjusted energy and agriculture series, so they do not simply equal quoted close-to-close changes. Event counts vary by asset. Treat n &lt; 10 as a small sample, and remember that events can overlap with other market developments.</p>
        </Panel>
      </div>

      <Panel title="Coverage and sources" description={`Dataset generated ${formatDateTime(meta.generated_at)} · Schema version ${meta.schema_version}`}>
        <div className="table-scroll about-table">
          <table>
            <thead>
              <tr>
                <th>Asset</th>
                <th>Category</th>
                <th>Unit</th>
                <th>Returns</th>
                <th>Coverage</th>
                <th>Source</th>
              </tr>
            </thead>
            <tbody>
              {meta.assets.map((asset) => (
                <tr key={asset.symbol}>
                  <th>{asset.symbol}<span className="asset-name-cell">{asset.name}</span></th>
                  <td>{meta.categories.find((category) => category.id === asset.category)?.label ?? asset.category}</td>
                  <td>{asset.unit}</td>
                  <td><span className="unit-badge">{asset.return_type}</span></td>
                  <td className="date-range">{asset.first_date}<br />to {asset.last_date}</td>
                  <td>{asset.source}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="panel-footnote">Assets can have different start dates and trading calendars. Correlation cells are empty when fewer than 30 overlapping return observations exist. Event studies omit an asset when it has data for fewer than five events of that type.</p>
      </Panel>
    </>
  );
}
