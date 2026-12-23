import { useState } from 'react';
import { Link } from 'react-router-dom';
import { servicesApi } from '../api/client';
import { useFetch } from '../hooks/useFetch';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { HealthBadge } from '../components/Badges';
import { EmptyState, ErrorBanner, Spinner } from '../components/Feedback';
import { Modal } from '../components/Modal';
import { ServiceForm } from '../components/ServiceForm';
import { capitalize } from '../utils/format';
import { getErrorMessage } from '../utils/errors';

export function ServicesPage() {
  const { user } = useAuth();
  const notify = useToast();
  const { data: services, error, loading, reload } = useFetch(() => servicesApi.list(), []);
  // null = closed, {} = create, service object = edit
  const [editing, setEditing] = useState(null);

  const canModify = (s) => user && (s.createdBy === user._id || user.role === 'admin');

  async function handleSave(payload) {
    if (editing?._id) {
      await servicesApi.update(editing._id, payload);
      notify('Service updated');
    } else {
      await servicesApi.create(payload);
      notify('Service added');
    }
    setEditing(null);
    reload();
  }

  async function handleDelete(service) {
    if (!window.confirm(`Delete "${service.name}"? Its resolved incident history will also be removed.`)) return;
    try {
      await servicesApi.remove(service._id);
      notify('Service deleted');
      reload();
    } catch (err) {
      notify(getErrorMessage(err), 'error');
    }
  }

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Services</h1>
          <p className="muted">The systems you run. Health is derived from their active incidents.</p>
        </div>
        <button type="button" className="btn btn-primary" onClick={() => setEditing({})}>
          + Add service
        </button>
      </div>

      <ErrorBanner message={error} onRetry={reload} />

      {loading && !services ? (
        <Spinner />
      ) : services?.length === 0 ? (
        <EmptyState title="No services yet" action={<button type="button" className="btn btn-primary" onClick={() => setEditing({})}>Add your first service</button>}>
          Add the systems your team owns, then report incidents against them.
        </EmptyState>
      ) : (
        services && (
          <div className="service-grid">
            {services.map((s) => (
              <article key={s._id} className={`card service-card health-border-${s.health}`}>
                <header>
                  <h3>{s.name}</h3>
                  <span className={`tier tier-${s.tier}`}>{capitalize(s.tier)}</span>
                </header>
                <HealthBadge health={s.health} />
                <p className="muted small">{s.description || 'No description.'}</p>
                <p className="small">
                  Owner: <b>{s.ownerTeam}</b>
                </p>
                <footer>
                  <Link to={`/incidents?service=${s._id}`} className="small">
                    {s.activeIncidents ? `${s.activeIncidents} active incident(s)` : 'View incidents'} →
                  </Link>
                  {canModify(s) && (
                    <span className="card-actions">
                      <button type="button" className="btn btn-ghost btn-sm" onClick={() => setEditing(s)}>Edit</button>
                      <button type="button" className="btn btn-ghost btn-sm danger-text" onClick={() => handleDelete(s)}>Delete</button>
                    </span>
                  )}
                </footer>
              </article>
            ))}
          </div>
        )
      )}

      <Modal open={editing !== null} title={editing?._id ? 'Edit service' : 'Add a service'} onClose={() => setEditing(null)}>
        <ServiceForm
          initialValues={
            editing?._id ? { name: editing.name, ownerTeam: editing.ownerTeam, tier: editing.tier, description: editing.description } : undefined
          }
          onSubmit={handleSave}
          onCancel={() => setEditing(null)}
        />
      </Modal>
    </>
  );
}
