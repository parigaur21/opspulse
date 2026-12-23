import { useState } from 'react';
import { FormField } from './FormField';
import { SEVERITIES, SEVERITY_LABELS } from '../utils/format';
import { getErrorMessage, getFieldErrors } from '../utils/errors';
import { validateIncident } from '../utils/validation';

const EMPTY = { title: '', description: '', severity: 'SEV3', service: '' };


/**
 * Used for both "report incident" and "edit incident".
 * In edit mode the service can't be changed (incidents belong to one service).
 */
export function IncidentForm({ services = [], initialValues, defaultService = '', onSubmit, onCancel, submitLabel = 'Report incident' }) {
  const isEdit = Boolean(initialValues);
  const [values, setValues] = useState(() => ({ ...EMPTY, service: defaultService, ...initialValues }));
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const set = (field) => (e) => {
    setValues((v) => ({ ...v, [field]: e.target.value }));
    if (errors[field]) setErrors((er) => ({ ...er, [field]: undefined }));
  };

  async function handleSubmit(e) {
    e.preventDefault();
    const clientErrors = validateIncident(values, { requireService: !isEdit });
    setErrors(clientErrors);
    if (Object.keys(clientErrors).length) return;

    setSubmitting(true);
    setFormError('');
    try {
      const payload = { title: values.title.trim(), description: values.description.trim(), severity: values.severity };
      if (!isEdit) payload.service = values.service;
      await onSubmit(payload);
    } catch (err) {
      setErrors(getFieldErrors(err));
      setFormError(getErrorMessage(err));
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="form">
      {formError && <div className="error-banner" role="alert">{formError}</div>}

      <FormField id="inc-title" label="Title" error={errors.title}>
        {(a) => <input {...a} value={values.title} onChange={set('title')} placeholder="e.g. Checkout API returning 502s" autoFocus />}
      </FormField>

      <div className="row-2">
        <FormField id="inc-severity" label="Severity" error={errors.severity}>
          {(a) => (
            <select {...a} value={values.severity} onChange={set('severity')}>
              {SEVERITIES.map((s) => (
                <option key={s} value={s}>
                  {s} — {SEVERITY_LABELS[s]}
                </option>
              ))}
            </select>
          )}
        </FormField>

        {!isEdit && (
          <FormField id="inc-service" label="Affected service" error={errors.service}>
            {(a) => (
              <select {...a} value={values.service} onChange={set('service')}>
                <option value="">Select a service…</option>
                {services.map((s) => (
                  <option key={s._id} value={s._id}>
                    {s.name}
                  </option>
                ))}
              </select>
            )}
          </FormField>
        )}
      </div>

      <FormField id="inc-desc" label="Description" error={errors.description} hint="What is broken, who is affected, since when?">
        {(a) => <textarea {...a} rows={5} value={values.description} onChange={set('description')} />}
      </FormField>

      <div className="form-actions">
        <button type="button" className="btn btn-ghost" onClick={onCancel} disabled={submitting}>
          Cancel
        </button>
        <button type="submit" className="btn btn-primary" disabled={submitting}>
          {submitting ? 'Saving…' : submitLabel}
        </button>
      </div>
    </form>
  );
}
