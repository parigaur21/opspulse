import { useCallback, useEffect, useRef, useState } from 'react';
import { getErrorMessage } from '../utils/errors';

/**
 * Runs an async loader and tracks { data, error, loading }.
 * Re-runs when `deps` change; `reload()` re-runs on demand.
 * Ignores responses from stale requests so fast filter changes never
 * show out-of-order results.
 */
export function useFetch(loader, deps = []) {
  const [state, setState] = useState({ data: null, error: null, loading: true });
  const requestId = useRef(0);
  // Always call the latest loader without making it a dependency.
  const loaderRef = useRef(loader);
  useEffect(() => {
    loaderRef.current = loader;
  });

  const reload = useCallback(async () => {
    const id = ++requestId.current;
    setState((s) => ({ ...s, loading: true, error: null }));
    try {
      const data = await loaderRef.current();
      if (id === requestId.current) setState({ data, error: null, loading: false });
    } catch (err) {
      if (id === requestId.current) setState((s) => ({ ...s, error: getErrorMessage(err), loading: false }));
    }
  }, []);

  const depsKey = JSON.stringify(deps);
  useEffect(() => {
    reload();
  }, [reload, depsKey]);

  const setData = useCallback((updater) => {
    setState((s) => ({ ...s, data: typeof updater === 'function' ? updater(s.data) : updater }));
  }, []);

  return { ...state, reload, setData };
}
