import { capitalize, formatDateTime, timeAgo } from '../utils/format';

function describe(entry) {
  switch (entry.type) {
    case 'created':
      return 'reported the incident';
    case 'status_change':
      return (
        <>
          changed status <b>{capitalize(entry.from)}</b> → <b>{capitalize(entry.to)}</b>
        </>
      );
    case 'severity_change':
      return (
        <>
          changed severity <b>{entry.from}</b> → <b>{entry.to}</b>
        </>
      );
    case 'comment':
      return 'posted an update';
    default:
      return entry.type;
  }
}

/** Newest-first audit log of everything that happened to an incident. */
export function Timeline({ entries = [] }) {
  const sorted = [...entries].sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  return (
    <ol className="timeline">
      {sorted.map((entry) => (
        <li key={entry._id} className={`tl-item tl-${entry.type}`}>
          <span className="tl-dot" aria-hidden="true" />
          <div className="tl-content">
            <div className="tl-head">
              <strong>{entry.author?.name ?? 'Unknown user'}</strong> {describe(entry)}
              <time dateTime={entry.createdAt} title={formatDateTime(entry.createdAt)}>
                {timeAgo(entry.createdAt)}
              </time>
            </div>
            {entry.message && entry.type !== 'created' && <p className="tl-message">{entry.message}</p>}
          </div>
        </li>
      ))}
    </ol>
  );
}
