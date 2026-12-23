import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { incidentsApi, servicesApi } from '../api/client';
import { useFetch } from '../hooks/useFetch';
import { useDebounce } from '../hooks/useDebounce';
import { useToast } from '../context/ToastContext';
import { SeverityBadge, StatusBadge } from '../components/Badges';
import { EmptyState, ErrorBanner, Spinner } from '../components/Feedback';
import { Modal } from '../components/Modal';
import { IncidentForm } from '../components/IncidentForm';
import { Pagination } from '../components/Pagination';
import { Icon } from '../components/Icon';
import { getErrorMessage } from '../utils/errors';
import { capitalize, SEVERITIES, STATUSES, timeAgo } from '../utils/format';

const PAGE_SIZE = 10;

export function IncidentsPage() {
  // Filters live in the URL so they survive refresh and can be shared as links.
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const notify = useToast();

  const status = params.get('status') ?? '';
  const severity = params.get('severity') ?? '';
  const service = params.get('service') ?? '';
  const sort = params.get('sort') ?? 'newest';
  const page = Number(params.get('page')) || 1;
  const showCreate = params.get('new') === '1';

  const [search, setSearch] = useState(params.get('q') ?? '');
  const q = useDebounce(search.trim(), 350);

  function updateParams(changes, { resetPage = true } = {}) {
    const next = new URLSearchParams(params);
    for (const [k, v] of Object.entries(changes)) {
      if (v === '' || v == null) next.delete(k);
      else next.set(k, String(v));
    }
    if (resetPage) next.delete('page');
    setParams(next, { replace: true });
  }

  // Keep the debounced search box in sync with the URL.
  useEffect(() => {
    if ((params.get('q') ?? '') !== q) updateParams({ q });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q]);

  const services = useFetch(() => servicesApi.list(), []);
  const filters = {
    status: status || undefined,
    severity: severity || undefined,
    service: service || undefined,
    q: params.get('q') || undefined,
    sort,
  };
  const list = useFetch(
    () => incidentsApi.list({ ...filters, page, limit: PAGE_SIZE }),
    [status, severity, service, sort, page, params.get('q')]
  );

  const hasFilters = Boolean(status || severity || service || params.get('q'));

  const [exporting, setExporting] = useState(false);

  /** Downloads every incident matching the current filters (not just this page) as CSV. */
  async function handleExport() {
    setExporting(true);
    try {
      const blob = await incidentsApi.exportCsv(filters);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `opspulse-incidents-${new Date().toISOString().slice(0, 10)}.csv`;
      a.click();
      URL.revokeObjectURL(url);
      notify('Export downloaded');
    } catch (err) {
      notify(getErrorMessage(err), 'error');
    } finally {
      setExporting(false);
    }
  }

  async function handleCreate(payload) {
    const incident = await incidentsApi.create(payload);
    notify('Incident reported');
    navigate(`/incidents/${incident._id}`);
  }

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Incidents</h1>
          <p className="muted">Everything that went wrong, and what was done about it.</p>
        </div>
        <div className="head-actions">
          <button type="button" className="btn" onClick={handleExport} disabled={exporting || !list.data?.pagination.total}>
            <Icon name="download" size={16} /> {exporting ? 'Exporting…' : 'Export CSV'}
          </button>
          <button type="button" className="btn btn-primary" onClick={() => updateParams({ new: 1 }, { resetPage: false })}>
            <Icon name="plus" size={16} /> Report incident
          </button>
        </div>
      </div>

      <div className="filters card">
        <input
          type="search"
          placeholder="Search title or description…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          aria-label="Search incidents"
          className="filter-search"
        />
        <select value={status} onChange={(e) => updateParams({ status: e.target.value })} aria-label="Filter by status">
          <option value="">All statuses</option>
          <option value="active">Active (not resolved)</option>
          {STATUSES.map((s) => (
            <option key={s} value={s}>{capitalize(s)}</option>
          ))}
        </select>
        <select value={severity} onChange={(e) => updateParams({ severity: e.target.value })} aria-label="Filter by severity">
          <option value="">All severities</option>
          {SEVERITIES.map((s) => (
            <option key={s} value={s}>{s}</option>
          ))}
        </select>
        <select value={service} onChange={(e) => updateParams({ service: e.target.value })} aria-label="Filter by service">
          <option value="">All services</option>
          {services.data?.map((s) => (
            <option key={s._id} value={s._id}>{s.name}</option>
          ))}
        </select>
        <select value={sort} onChange={(e) => updateParams({ sort: e.target.value === 'newest' ? '' : e.target.value })} aria-label="Sort">
          <option value="newest">Newest first</option>
          <option value="oldest">Oldest first</option>
          <option value="severity">Most severe first</option>
        </select>
        {hasFilters && (
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => {
              setSearch('');
              setParams({}, { replace: true });
            }}
          >
            Clear filters
          </button>
        )}
      </div>

      <ErrorBanner message={list.error} onRetry={list.reload} />

      {list.loading && !list.data ? (
        <Spinner />
      ) : list.data?.incidents.length === 0 ? (
        <EmptyState title={hasFilters ? 'No incidents match these filters' : 'No incidents yet'}>
          {hasFilters ? 'Try widening your search.' : 'When something breaks, report it here so the team can coordinate.'}
        </EmptyState>
      ) : (
        list.data && (
          <div className={`card table-wrap ${list.loading ? 'is-loading' : ''}`}>
            <table className="table">
              <thead>
                <tr>
                  <th>Severity</th>
                  <th>Incident</th>
                  <th>Service</th>
                  <th>Status</th>
                  <th>Reported</th>
                </tr>
              </thead>
              <tbody>
                {list.data.incidents.map((i) => (
                  <tr key={i._id} onClick={() => navigate(`/incidents/${i._id}`)} className="clickable">
                    <td><SeverityBadge severity={i.severity} /></td>
                    <td>
                      <Link to={`/incidents/${i._id}`} onClick={(e) => e.stopPropagation()}>{i.title}</Link>
                    </td>
                    <td>{i.service?.name ?? <span className="muted">deleted</span>}</td>
                    <td><StatusBadge status={i.status} /></td>
                    <td className="muted nowrap" title={i.reporter?.name}>{timeAgo(i.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <Pagination {...list.data.pagination} onChange={(p) => updateParams({ page: p }, { resetPage: false })} />
          </div>
        )
      )}

      <Modal open={showCreate} title="Report an incident" onClose={() => updateParams({ new: '' }, { resetPage: false })}>
        {services.data?.length === 0 ? (
          <EmptyState title="Add a service first" action={<Link to="/services" className="btn btn-primary">Go to services</Link>}>
            Incidents are always attached to a service.
          </EmptyState>
        ) : (
          <IncidentForm
            services={services.data ?? []}
            defaultService={service}
            onSubmit={handleCreate}
            onCancel={() => updateParams({ new: '' }, { resetPage: false })}
          />
        )}
      </Modal>
    </>
  );
}
