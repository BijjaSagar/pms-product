import { useCallback, useEffect, useState } from 'react';

export function useApiResource<T>(loader: () => Promise<T>, deps: readonly unknown[] = []) {
  const [result, setResult] = useState<{ depsKey: string; key: string; data: T } | null>(null);
  const [failure, setFailure] = useState<{ key: string; message: string } | null>(null);
  const [revision, setRevision] = useState(0);
  const depsKey = JSON.stringify(deps);
  const key = JSON.stringify([...deps, revision]);

  const refresh = useCallback(() => setRevision((value) => value + 1), []);

  useEffect(() => {
    let active = true;
    loader().then((data) => {
      if (active) {
        setResult({ depsKey, key, data });
        setFailure(null);
      }
    }).catch((cause: unknown) => {
      if (active) {
        setFailure({ key, message: cause instanceof Error ? cause.message : 'Could not load this data.' });
      }
    });
    return () => { active = false; };
    // The caller owns loader identity and supplies its reactive dependencies.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, revision]);

  // Keep showing the last loaded data during refresh() when deps have not changed, so mutations don't flash skeletons.
  const current = result?.depsKey === depsKey ? result.data : null;
  const error = failure?.key === key ? failure.message : null;
  return { data: current, loading: result?.key !== key && error === null, initialLoading: result === null && error === null, error, refresh };
}
