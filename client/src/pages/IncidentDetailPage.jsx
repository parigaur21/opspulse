import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { incidentsApi } from '../api/client';
import { useFetch } from '../hooks/useFetch';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { SeverityBadge, StatusBadge } from '../components/Badges';
import { ErrorBanner, Spinner } from '../components/Feedback';
import { Modal } from '../components/Modal';
import { IncidentForm } from '../components/IncidentForm';
import { Timeline } from '../components/Timeline';
import { capitalize, formatDateTime, formatDuration, STATUS_TRANSITIONS } from '../utils/format';
import { getErrorMessage } from '../utils/errors';

function StatusControl({ incident, onChanged }) {
  const notify = useToast();
  const options = STATUS_TRANSITIONS[incident.status];
  const [next, setNext] = useState(options[0]);
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);

  async function submit(e) {
    e.preventDefault();
    setSaving(true);
    try {
      const updated = await incidentsApi.changeStatus(incident._id, { status: next, note: note.trim() || undefined });
      onChanged(updated);
      setNote('');
      setNext(STATUS_TRANSITIONS[updated.status][0]);
      notify(`Status changed to ${capitalize(updated.status)}`);
    } catch (err) {
      notify(getErrorMessage(err), 'error');
    } finally {
      setSaving(false);
    }
  }

  return (
    <form className="card status-control" onSubmit={submit}>
      <h2>Update status</h2>
      <label htmlFor="next-status">Move to</label>
      <select id="next-status" value={next} onChange={(e) => setNext(e.target.value)}>
        {options.map((s) => (
          <option key={s} value={s}>
            {capitalize(s)}
          </option>
        ))}
      </select>
      <label htmlFor="status-note">Note (optional)</label>
      <textarea id="status-note" rows={2} value={note} onChange={(e) => setNote(e.target.value)} maxLength={2000} placeholder="What changed?" />
      <button type="submit" className={`btn btn-block ${next === 'resolved' ? 'btn-success' : 'btn-primary'}`} disabled={saving}>
        {saving ? 'Saving…' : next === 'resolved' ? 'Resolve incident' : incident.status === 'resolved' ? 'Re-open incident' : 'Update status'}
      </button>
    </form>
  );
}

function CommentBox({ incidentId, onAdded }) {
  const notify = useToast();
  const [message, setMessage] = useState('');
  const [saving, setSaving] = useState(false);

  async function submit(e) {
    e.preventDefault();
    if (!message.trim()) return;
    setSaving(true);
    try {
      onAdded(await incidentsApi.comment(incidentId, message.trim()));
      setMessage('');
    } catch (err) {
      notify(getErrorMessage(err), 'error');
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={submit} className="comment-box">
      <label htmlFor="comment" className="sr-only">Post an update</label>
      <textarea
        id="comment"
        rows={2}
        placeholder="Post an update for the team…"
        value={message}
        onChange={(e) => setMessage(e.target.value)}
        maxLength={2000}
      />
      <button type="submit" className="btn btn-primary" disabled={saving || !message.trim()}>
        {saving ? 'Posting…' : 'Post update'}
      </button>
    </form>
  );
}

export function IncidentDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const notify = useToast();
  const { data: incident, error, loading, reload, setData } = useFetch(() => incidentsApi.get(id), [id]);
  const [editing, setEditing] = useState(false);

  if (loading && !incident) return <Spinner />;
  if (error && !incident)
    return (
      <>
        <Link to="/incidents" className="back-link">← All incidents</Link>
        <ErrorBanner message={error} onRetry={reload} />
      </>
    );

  const canDelete = user && (incident.reporter?._id === user._id || user.role === 'admin');
  const endTime = incident.resolvedAt ? new Date(incident.resolvedAt) : new Date();
  const durationMin = Math.round((endTime - new Date(incident.createdAt)) / 60000);

  async function handleDelete() {
    if (!window.confirm('Delete this incident permanently? This cannot be undone.')) return;
    try {
      await incidentsApi.remove(incident._id);
      notify('Incident deleted');
      navigate('/incidents');
    } catch (err) {
      notify(getErrorMessage(err), 'error');
    }
  }

  async function handleEdit(payload) {
    setData(await incidentsApi.update(incident._id, payload));
    setEditing(false);
    notify('Incident updated');
  }

  return (
    <>
      <Link to="/incidents" className="back-link">← All incidents</Link>

      <div className="page-head">
        <div>
          <div className="badges-row">
            <SeverityBadge severity={incident.severity} showLabel />
            <StatusBadge status={incident.status} />
          </div>
          <h1>{incident.title}</h1>
          <p className="muted">
            {incident.service?.name ?? 'Deleted service'} · reported by {incident.reporter?.name ?? 'unknown'} · {formatDateTime(incident.createdAt)}
          </p>
        </div>
        <div className="head-actions">
          <button type="button" className="btn" onClick={() => setEditing(true)}>Edit</button>
          {canDelete && (
            <button type="button" className="btn btn-danger" onClick={handleDelete}>Delete</button>
          )}
        </div>
      </div>

      <div className="detail-grid">
        <div>
          <section className="card">
            <h2>Description</h2>
            {incident.description ? <p className="pre-wrap">{incident.description}</p> : <p className="muted">No description provided.</p>}
          </section>

          <section className="card">
            <h2>Timeline</h2>
            <CommentBox incidentId={incident._id} onAdded={setData} />
            <Timeline entries={incident.timeline} />
          </section>
        </div>

        <aside>
          <StatusControl key={incident.status} incident={incident} onChanged={setData} />
          <section className="card facts">
            <h2>Details</h2>
            <dl>
              <dt>Service</dt>
              <dd>{incident.service ? <Link to={`/incidents?service=${incident.service._id}`}>{incident.service.name}</Link> : '—'}</dd>
              <dt>Owner team</dt>
              <dd>{incident.service?.ownerTeam ?? '—'}</dd>
              <dt>{incident.resolvedAt ? 'Time to resolve' : 'Open for'}</dt>
              <dd>{formatDuration(durationMin)}</dd>
              {incident.resolvedAt && (
                <>
                  <dt>Resolved</dt>
                  <dd>{formatDateTime(incident.resolvedAt)}</dd>
                </>
              )}
            </dl>
          </section>
        </aside>
      </div>

      <Modal open={editing} title="Edit incident" onClose={() => setEditing(false)}>
        <IncidentForm
          initialValues={{ title: incident.title, description: incident.description, severity: incident.severity }}
          submitLabel="Save changes"
          onSubmit={handleEdit}
          onCancel={() => setEditing(false)}
        />
      </Modal>
    </>
  );
}
