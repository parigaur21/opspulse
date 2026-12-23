import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { IncidentForm } from '../components/IncidentForm';
import { validateIncident, validateRegistration } from '../utils/validation';

const services = [{ _id: 'a'.repeat(24), name: 'Checkout API' }];

describe('validation rules', () => {
  it('validateIncident flags short titles and missing services', () => {
    const errors = validateIncident({ title: 'abc', description: '', severity: 'SEV2', service: '' });
    expect(errors).toHaveProperty('title');
    expect(errors).toHaveProperty('service');
    expect(validateIncident({ title: 'abc', description: '', severity: 'SEV2', service: '' }, { requireService: false })).not.toHaveProperty('service');
  });

  it('validateRegistration checks password strength and confirmation', () => {
    const errors = validateRegistration({ name: 'Pari', email: 'p@x.io', password: 'password', confirm: 'nope' });
    expect(errors.password).toMatch(/letter and a number/);
    expect(errors.confirm).toMatch(/do not match/);
    expect(validateRegistration({ name: 'Pari', email: 'p@x.io', password: 'passw0rd', confirm: 'passw0rd' })).toEqual({});
  });
});

describe('<IncidentForm />', () => {
  it('shows inline errors and does not submit invalid data', async () => {
    const onSubmit = vi.fn();
    render(<IncidentForm services={services} onSubmit={onSubmit} onCancel={() => {}} />);

    await userEvent.click(screen.getByRole('button', { name: /report incident/i }));

    expect(await screen.findByText(/at least 5 characters/i)).toBeInTheDocument();
    expect(screen.getByText(/choose the affected service/i)).toBeInTheDocument();
    expect(screen.getByLabelText('Title')).toHaveAttribute('aria-invalid', 'true');
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('submits trimmed values', async () => {
    const onSubmit = vi.fn().mockResolvedValue();
    render(<IncidentForm services={services} onSubmit={onSubmit} onCancel={() => {}} />);

    await userEvent.type(screen.getByLabelText('Title'), '  API is down  ');
    await userEvent.selectOptions(screen.getByLabelText('Severity'), 'SEV1');
    await userEvent.selectOptions(screen.getByLabelText('Affected service'), services[0]._id);
    await userEvent.click(screen.getByRole('button', { name: /report incident/i }));

    expect(onSubmit).toHaveBeenCalledWith({ title: 'API is down', description: '', severity: 'SEV1', service: services[0]._id });
  });

  it('shows server-side field errors returned by the API', async () => {
    const apiError = { response: { data: { error: { message: 'Validation failed', details: [{ field: 'service', message: 'Service does not exist' }] } } } };
    const onSubmit = vi.fn().mockRejectedValue(apiError);
    render(<IncidentForm services={services} onSubmit={onSubmit} onCancel={() => {}} />);

    await userEvent.type(screen.getByLabelText('Title'), 'API is down');
    await userEvent.selectOptions(screen.getByLabelText('Affected service'), services[0]._id);
    await userEvent.click(screen.getByRole('button', { name: /report incident/i }));

    expect(await screen.findByText('Service does not exist')).toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent('Validation failed');
  });
});
