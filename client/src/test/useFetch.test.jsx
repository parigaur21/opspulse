import { describe, it, expect, vi } from 'vitest';
import { renderHook, waitFor, act } from '@testing-library/react';
import { useFetch } from '../hooks/useFetch';

/** A promise you resolve or reject by hand, to control when a request finishes. */
function deferred() {
  let resolve;
  let reject;
  const promise = new Promise((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

describe('useFetch', () => {
  it('starts loading, then exposes the loaded data', async () => {
    const loader = vi.fn().mockResolvedValue([{ id: 1, title: 'API is down' }]);
    const { result } = renderHook(() => useFetch(loader, []));

    expect(result.current.loading).toBe(true);
    expect(result.current.data).toBeNull();
    expect(result.current.error).toBeNull();

    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.data).toEqual([{ id: 1, title: 'API is down' }]);
    expect(result.current.error).toBeNull();
    expect(loader).toHaveBeenCalledTimes(1);
  });

  it('sets a plain Error message when the loader rejects', async () => {
    const loader = vi.fn().mockRejectedValue(new Error('Boom'));
    const { result } = renderHook(() => useFetch(loader, []));

    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.error).toBe('Boom');
    expect(result.current.data).toBeNull();
  });

  it('prefers the API error message and keeps previous data on a failed reload', async () => {
    const apiError = { response: { data: { error: { message: 'Incident not found' } } } };
    const loader = vi.fn().mockResolvedValueOnce(['first']).mockRejectedValueOnce(apiError);
    const { result } = renderHook(() => useFetch(loader, []));
    await waitFor(() => expect(result.current.data).toEqual(['first']));

    await act(async () => {
      await result.current.reload();
    });

    expect(result.current.loading).toBe(false);
    expect(result.current.error).toBe('Incident not found');
    expect(result.current.data).toEqual(['first']);
  });

  it('reload() calls the loader again, shows loading while pending, then updates data', async () => {
    const second = deferred();
    const loader = vi.fn().mockResolvedValueOnce('v1').mockReturnValueOnce(second.promise);
    const { result } = renderHook(() => useFetch(loader, []));
    await waitFor(() => expect(result.current.data).toBe('v1'));

    act(() => {
      result.current.reload();
    });

    expect(loader).toHaveBeenCalledTimes(2);
    expect(result.current.loading).toBe(true);
    expect(result.current.data).toBe('v1');

    await act(async () => {
      second.resolve('v2');
    });

    expect(result.current.loading).toBe(false);
    expect(result.current.data).toBe('v2');
    expect(result.current.error).toBeNull();
  });

  it('ignores a stale response that resolves after a newer one', async () => {
    const requests = { 1: deferred(), 2: deferred() };
    const loader = vi.fn((id) => requests[id].promise);
    const { result, rerender } = renderHook(({ id }) => useFetch(() => loader(id), [id]), {
      initialProps: { id: 1 },
    });

    expect(loader).toHaveBeenLastCalledWith(1);

    rerender({ id: 2 });
    expect(loader).toHaveBeenCalledTimes(2);
    expect(loader).toHaveBeenLastCalledWith(2);

    await act(async () => {
      requests[2].resolve('result B');
    });
    expect(result.current.data).toBe('result B');
    expect(result.current.loading).toBe(false);

    await act(async () => {
      requests[1].resolve('result A');
    });
    expect(result.current.data).toBe('result B');
    expect(result.current.loading).toBe(false);
    expect(result.current.error).toBeNull();
  });
});
