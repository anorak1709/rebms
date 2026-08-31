import {
  ALLOWED_DOCUMENT_MIME_TYPES,
  type PropertyDocumentSummary,
  type PropertyDocumentType,
} from '@rebms/shared';
import { useState } from 'react';
import { fetchDocumentUrl, uploadDocument } from '../lib/properties';
import { ErrorNote } from './ui';

/** A 69-byte file is "69 B", not "0 KB". */
function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

const DOCUMENT_LABELS: Record<PropertyDocumentType, string> = {
  OWNERSHIP_PROOF: 'Ownership proof',
  RERA_CERTIFICATE: 'RERA certificate',
  TAX_RECEIPT: 'Tax receipt',
  OTHER: 'Other',
};

export function DocumentsPanel({
  propertyId,
  documents,
  canUpload,
  onChanged,
}: {
  propertyId: string;
  documents: PropertyDocumentSummary[];
  canUpload: boolean;
  onChanged: () => void;
}) {
  const [type, setType] = useState<PropertyDocumentType>('OWNERSHIP_PROOF');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function upload(file: File) {
    setBusy(true);
    setError(null);
    try {
      await uploadDocument(propertyId, file, type);
      onChanged();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Upload failed');
    } finally {
      setBusy(false);
    }
  }

  async function open(documentId: string) {
    try {
      const { url } = await fetchDocumentUrl(propertyId, documentId);
      window.open(url, '_blank', 'noopener,noreferrer');
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not open the document');
    }
  }

  return (
    <div>
      <h3 className="text-sm font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
        Documents
      </h3>

      {documents.length === 0 ? (
        <p className="mt-3 text-sm text-slate-500 dark:text-slate-400">
          {canUpload
            ? 'No documents yet. An ownership proof is required before this listing can be submitted for verification.'
            : 'No documents are visible to you for this listing.'}
        </p>
      ) : (
        <ul className="mt-3 divide-y divide-slate-100 dark:divide-slate-800">
          {documents.map((document) => (
            <li key={document.id} className="flex items-center justify-between gap-4 py-2">
              <span>
                <span className="text-sm font-medium">{DOCUMENT_LABELS[document.type]}</span>
                <span className="ml-2 font-mono text-xs text-slate-500 dark:text-slate-400">
                  {document.originalName} · {formatBytes(document.sizeBytes)}
                </span>
              </span>
              <button
                type="button"
                onClick={() => void open(document.id)}
                className="shrink-0 text-sm text-slate-700 underline-offset-4 hover:underline dark:text-slate-300"
              >
                Open
              </button>
            </li>
          ))}
        </ul>
      )}

      {canUpload && (
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <select
            value={type}
            onChange={(event) => setType(event.target.value as PropertyDocumentType)}
            className="rounded-md border border-slate-300 bg-white px-2 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-900"
          >
            {Object.entries(DOCUMENT_LABELS).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>

          <label className="cursor-pointer">
            <span
              className={`inline-block rounded-md border border-slate-300 px-3 py-1.5 text-sm dark:border-slate-700 ${
                busy ? 'opacity-50' : 'hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              {busy ? 'Uploading…' : 'Choose file'}
            </span>
            <input
              type="file"
              className="sr-only"
              disabled={busy}
              accept={ALLOWED_DOCUMENT_MIME_TYPES.join(',')}
              onChange={(event) => {
                const file = event.target.files?.[0];
                event.target.value = '';
                if (file) void upload(file);
              }}
            />
          </label>

          <span className="text-xs text-slate-500 dark:text-slate-400">PDF, JPEG or PNG</span>
        </div>
      )}

      {error && (
        <div className="mt-3">
          <ErrorNote message={error} />
        </div>
      )}
    </div>
  );
}
