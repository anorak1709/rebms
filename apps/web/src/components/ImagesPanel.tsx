import { MAX_IMAGES_PER_PROPERTY, type PropertyImage } from '@rebms/shared';
import { useCallback, useEffect, useRef, useState } from 'react';
import { deleteImage, fetchImages, setPrimaryImage, uploadImage } from '../lib/properties';
import { Button, EmptyState, ErrorNote, SectionHeading, Skeleton } from '../components/ui';

/** FR-02 photographs: the gallery, and the cover shot cards and search show. */
export function ImagesPanel({
  propertyId,
  canEdit,
  onChanged,
}: {
  propertyId: string;
  canEdit: boolean;
  onChanged?: () => void;
}) {
  const [images, setImages] = useState<PropertyImage[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);

  const load = useCallback(async () => {
    try {
      setImages(await fetchImages(propertyId));
      setError(null);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not load photographs');
    }
  }, [propertyId]);

  useEffect(() => {
    void load();
  }, [load]);

  function run(action: () => Promise<unknown>) {
    setBusy(true);
    setError(null);
    action()
      .then(() => load())
      .then(() => onChanged?.())
      .catch((caught: unknown) =>
        setError(caught instanceof Error ? caught.message : 'That did not work'),
      )
      .finally(() => setBusy(false));
  }

  const full = (images?.length ?? 0) >= MAX_IMAGES_PER_PROPERTY;

  return (
    <div>
      <SectionHeading
        action={
          canEdit && (
            <>
              <input
                ref={fileInput}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                multiple
                hidden
                onChange={(event) => {
                  const files = [...(event.target.files ?? [])];
                  event.target.value = '';
                  if (files.length === 0) return;
                  // Sequential rather than parallel: the per-listing cap is
                  // checked server-side, and racing uploads past it just
                  // produces failures the person has to read one by one.
                  run(async () => {
                    for (const file of files) await uploadImage(propertyId, file);
                  });
                }}
              />
              <Button size="sm" disabled={busy || full} onClick={() => fileInput.current?.click()}>
                {busy ? 'Uploading…' : 'Add photos'}
              </Button>
            </>
          )
        }
      >
        Photographs
        {images && ` · ${images.length}/${MAX_IMAGES_PER_PROPERTY}`}
      </SectionHeading>

      {error && (
        <div className="mt-4">
          <ErrorNote message={error} />
        </div>
      )}

      {!images && (
        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
          <Skeleton className="h-28" />
          <Skeleton className="h-28" />
          <Skeleton className="h-28" />
        </div>
      )}

      {images?.length === 0 && (
        <div className="mt-4">
          <EmptyState title="No photographs yet">
            {canEdit
              ? 'A listing with photographs is the one people open. JPEG, PNG or WebP, up to 5 MB each.'
              : 'The owner has not added any photographs to this listing.'}
          </EmptyState>
        </div>
      )}

      {images && images.length > 0 && (
        <ul className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
          {images.map((image) => (
            <li
              key={image.id}
              className="group relative overflow-hidden rounded-lg border border-slate-200 dark:border-slate-800"
            >
              <img
                src={image.url}
                alt={image.caption ?? ''}
                loading="lazy"
                className="h-28 w-full object-cover"
              />

              {image.isPrimary && (
                <span className="absolute left-2 top-2 rounded-md bg-emerald-700 px-1.5 py-0.5 text-[0.65rem] font-semibold uppercase tracking-wide text-white">
                  Cover
                </span>
              )}

              {canEdit && (
                <div className="absolute inset-x-0 bottom-0 flex justify-between gap-1 bg-slate-950/70 px-2 py-1 opacity-0 transition-opacity focus-within:opacity-100 group-hover:opacity-100">
                  {!image.isPrimary && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => run(() => setPrimaryImage(propertyId, image.id))}
                      className="text-xs font-medium text-white underline-offset-2 hover:underline"
                    >
                      Make cover
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => run(() => deleteImage(propertyId, image.id))}
                    className="ml-auto text-xs font-medium text-rose-300 underline-offset-2 hover:underline"
                  >
                    Remove
                  </button>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
