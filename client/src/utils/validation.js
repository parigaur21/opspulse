import { SEVERITIES } from './format';

// Client-side validation rules. They mirror the API's Zod schemas so users get
// instant feedback, but the server always re-validates (never trust the client).

export const EMAIL_RX = /^\S+@\S+\.\S+$/;

export function validateIncident(values, { requireService = true } = {}) {
  const errors = {};
  const title = values.title.trim();
  if (title.length < 5) errors.title = 'Title must be at least 5 characters';
  else if (title.length > 120) errors.title = 'Title must be at most 120 characters';
  if (values.description.length > 5000) errors.description = 'Description is too long (max 5000)';
  if (!SEVERITIES.includes(values.severity)) errors.severity = 'Choose a severity';
  if (requireService && !values.service) errors.service = 'Choose the affected service';
  return errors;
}

export function validateService(values) {
  const errors = {};
  if (values.name.trim().length < 2) errors.name = 'Name must be at least 2 characters';
  if (!values.ownerTeam.trim()) errors.ownerTeam = 'Owner team is required';
  if (values.description.length > 500) errors.description = 'Description is too long (max 500)';
  return errors;
}

export function validateRegistration(v) {
  const errors = {};
  if (v.name.trim().length < 2) errors.name = 'Name must be at least 2 characters';
  if (!EMAIL_RX.test(v.email.trim())) errors.email = 'Enter a valid email address';
  if (v.password.length < 8) errors.password = 'Password must be at least 8 characters';
  else if (!/[A-Za-z]/.test(v.password) || !/\d/.test(v.password)) errors.password = 'Password must contain a letter and a number';
  if (v.confirm !== v.password) errors.confirm = 'Passwords do not match';
  return errors;
}
