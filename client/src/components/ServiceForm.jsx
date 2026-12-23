import { useState } from 'react';
import { FormField } from './FormField';
import { capitalize, TIERS } from '../utils/format';
import { getErrorMessage, getFieldErrors } from '../utils/errors';
import { validateService } from '../utils/validation';

const EMPTY = { name: '', ownerTeam: '', tier: 'medium', description: '' };


export function ServiceForm({ initialValues, onSubmit, onCancel }) {
  const [values, setValues] = useState(() => ({ ...EMPTY, ...initialValues }));
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const set = (field) => (e) => {
    setValues((v) => ({ ...v, [field]: e.target.value }));
    if (errors[field]) setErrors((er) => ({ ...er, [field]: undefined }));
  };

  async function handleSubmit(e) {
    e.preventDefault();
    const clientErrors = validateService(values);
    setErrors(clientErrors);
    if (Object.keys(clientErrors).length) return;

    setSubmitting(true);
    setFormError('');
    try {
      await onSubmit({
        name: values.name.trim(),
        ownerTeam: values.ownerTeam.trim(),
        tier: values.tier,
        description: values.description.trim(),
      });
    } catch (err) {
      setErrors(getFieldErrors(err));
      setFormError(getErrorMessage(err));
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="form">
      {formError && <div className="error-banner" role="alert">{formError}</div>}
      <div className="row-2">
        <FormField id="svc-name" label="Service name" error={errors.name}>
          {(a) => <input {...a} value={values.name} onChange={set('name')} placeholder="e.g. Checkout API" autoFocus />}
        </FormField>
        <FormField id="svc-team" label="Owner team" error={errors.ownerTeam}>
          {(a) => <input {...a} value={values.ownerTeam} onChange={set('ownerTeam')} placeholder="e.g. Payments" />}
        </FormField>
      </div>
      <FormField id="svc-tier" label="Tier" error={errors.tier} hint="How business-critical is this service?">
        {(a) => (
          <select {...a} value={values.tier} onChange={set('tier')}>
            {TIERS.map((t) => (
              <option key={t} value={t}>
                {capitalize(t)}
              </option>
            ))}
          </select>
        )}
      </FormField>
      <FormField id="svc-desc" label="Description" error={errors.description}>
        {(a) => <textarea {...a} rows={3} value={values.description} onChange={set('description')} />}
      </FormField>
      <div className="form-actions">
        <button type="button" className="btn btn-ghost" onClick={onCancel} disabled={submitting}>
          Cancel
        </button>
        <button type="submit" className="btn btn-primary" disabled={submitting}>
          {submitting ? 'Saving…' : initialValues ? 'Save changes' : 'Add service'}
        </button>
      </div>
    </form>
  );
}
