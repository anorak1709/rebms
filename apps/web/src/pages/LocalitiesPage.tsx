import type { Locality } from '@rebms/shared';
import { useCallback, useEffect, useState } from 'react';
import {
  Button,
  Card,
  EmptyState,
  ErrorNote,
  Field,
  SectionHeading,
  Skeleton,
  fieldClass,
} from '../components/ui';
import { createLocality, fetchLocalities, updateLocality } from '../lib/properties';

/**
 * FR-02 requires every listing to name a known locality, and the RERA rules
 * FR-04 configures are keyed on the state — so this is the master list a new
 * city has to appear in before anything can be listed there.
 */
export function LocalitiesPage() {
  const [localities, setLocalities] = useState<Locality[] | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      setLocalities(await fetchLocalities());
      setError(null);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not load localities');
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  function save(action: () => Promise<unknown>, onDone: () => void) {
    setBusy(true);
    setError(null);
    action()
      .then(() => {
        onDone();
        return load();
      })
      .catch((caught: unknown) =>
        setError(caught instanceof Error ? caught.message : 'That was refused'),
      )
      .finally(() => setBusy(false));
  }

  const byCity = new Map<string, Locality[]>();
  for (const locality of localities ?? []) {
    byCity.set(locality.city, [...(byCity.get(locality.city) ?? []), locality]);
  }

  return (
    <div className="flex flex-col gap-6">
      <Card>
        <SectionHeading>Add a locality</SectionHeading>
        <form
          className="mt-4 grid gap-4 sm:grid-cols-[2fr_2fr_1fr_auto] sm:items-end"
          onSubmit={(event) => {
            event.preventDefault();
            const form = event.currentTarget;
            const data = new FormData(form);
            save(
              () =>
                createLocality({
                  name: String(data.get('name')),
                  city: String(data.get('city')),
                  state: String(data.get('state')).toUpperCase(),
                }),
              () => form.reset(),
            );
          }}
        >
          <Field label="Locality">
            <input
              name="name"
              required
              minLength={2}
              placeholder="Dwarka"
              className={`${fieldClass} w-full`}
            />
          </Field>
          <Field label="City">
            <input
              name="city"
              required
              minLength={2}
              placeholder="Delhi"
              className={`${fieldClass} w-full`}
            />
          </Field>
          <Field label="State">
            <input
              name="state"
              required
              maxLength={3}
              placeholder="DL"
              className={`${fieldClass} w-full uppercase`}
            />
          </Field>
          <Button type="submit" disabled={busy}>
            Add
          </Button>
        </form>
        {error && <div className="mt-4">{<ErrorNote message={error} />}</div>}
      </Card>

      <Card>
        <SectionHeading>Localities{localities && ` · ${localities.length}`}</SectionHeading>

        {!localities && (
          <div className="mt-4 flex flex-col gap-2">
            <Skeleton className="h-5 w-40" />
            <Skeleton className="h-5 w-64" />
            <Skeleton className="h-5 w-52" />
          </div>
        )}

        {localities?.length === 0 && (
          <div className="mt-4">
            <EmptyState title="No localities yet">
              A listing has to reference one, so add the first city above.
            </EmptyState>
          </div>
        )}

        <div className="mt-4 flex flex-col gap-6">
          {[...byCity.entries()].map(([city, entries]) => (
            <div key={city}>
              <h3 className="text-sm font-semibold">
                {city}
                <span className="ml-2 font-mono text-xs font-normal text-slate-500 dark:text-slate-400">
                  {entries[0]?.state}
                </span>
              </h3>
              <ul className="mt-2 divide-y divide-slate-100 dark:divide-slate-800">
                {entries.map((locality) => (
                  <li key={locality.id} className="py-2">
                    {editing === locality.id ? (
                      <form
                        className="flex flex-wrap items-end gap-2"
                        onSubmit={(event) => {
                          event.preventDefault();
                          const data = new FormData(event.currentTarget);
                          save(
                            () =>
                              updateLocality(locality.id, {
                                name: String(data.get('name')),
                                city: String(data.get('city')),
                                state: String(data.get('state')).toUpperCase(),
                              }),
                            () => setEditing(null),
                          );
                        }}
                      >
                        <input
                          name="name"
                          defaultValue={locality.name}
                          required
                          className={fieldClass}
                        />
                        <input
                          name="city"
                          defaultValue={locality.city}
                          required
                          className={fieldClass}
                        />
                        <input
                          name="state"
                          defaultValue={locality.state}
                          required
                          maxLength={3}
                          className={`${fieldClass} w-20 uppercase`}
                        />
                        <Button type="submit" size="sm" disabled={busy}>
                          Save
                        </Button>
                        <Button variant="quiet" size="sm" onClick={() => setEditing(null)}>
                          Cancel
                        </Button>
                      </form>
                    ) : (
                      <div className="flex items-center justify-between gap-3">
                        <span className="text-sm">{locality.name}</span>
                        <Button variant="quiet" size="sm" onClick={() => setEditing(locality.id)}>
                          Rename
                        </Button>
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}
