import { Prisma } from '@prisma/client';
import { requestContext } from './request-context';

/**
 * Models whose writes are recorded in the audit trail.
 *
 * An allowlist rather than "everything": auditing the audit log would recurse,
 * and high-churn derived tables would drown the signal that FR-14 exists to
 * preserve — the evidence chain behind a commission dispute.
 */
export const AUDITED_MODELS = new Set([
  'User',
  'BrokerProfile',
  'ClientProfile',
  'Property',
  'PropertyDocument',
  'PropertyMandate',
  // Reference data, but administrator-editable: renaming a locality changes
  // which listings appear under it, so the change needs an actor and a time.
  'Locality',
]);

export type AuditAction = 'CREATE' | 'UPDATE' | 'DELETE';

/** The unextended client used to append audit rows, avoiding recursion. */
export interface AuditWriter {
  auditLog: {
    create(args: { data: Record<string, unknown> }): Promise<unknown>;
  };
  [delegate: string]: unknown;
}

function toJson(value: unknown): Prisma.InputJsonValue | undefined {
  if (value === null || value === undefined) return undefined;
  // Dates and Decimals are not JSON-serialisable as-is.
  return JSON.parse(JSON.stringify(value)) as Prisma.InputJsonValue;
}

/** The only delegate method the extension needs, to read the pre-update row. */
type FindUnique = (args: { where: unknown }) => Promise<unknown>;

function delegateFor(writer: AuditWriter, model: string): { findUnique?: FindUnique } | undefined {
  const key = model.charAt(0).toLowerCase() + model.slice(1);
  return writer[key] as { findUnique?: FindUnique } | undefined;
}

async function readBefore(
  writer: AuditWriter,
  model: string,
  where: unknown,
): Promise<unknown | null> {
  const delegate = delegateFor(writer, model);
  if (!delegate?.findUnique || !where) return null;
  try {
    return await delegate.findUnique({ where });
  } catch {
    // A missing prior row is not a reason to fail the write being audited.
    return null;
  }
}

function entityIdOf(record: unknown, fallback: unknown): string {
  const id = (record as { id?: unknown } | null)?.id ?? (fallback as { id?: unknown })?.id;
  return id === undefined || id === null ? 'unknown' : String(id);
}

/**
 * Records every create, update and delete on an audited model.
 *
 * **Known limitation.** The audit row is written after the operation commits,
 * not inside its transaction, so a crash in the gap loses the record. Closing
 * that gap properly means an AFTER trigger in Postgres reading the actor from
 * a transaction-local setting, which in turn requires every write to run inside
 * an explicit transaction. That is the intended upgrade path, recorded here
 * rather than left as a surprise. The table itself is already immutable — see
 * the `app_role_and_audit_immutability` migration.
 */
export function auditExtension(writer: AuditWriter) {
  const append = async (
    model: string,
    action: AuditAction,
    entityId: string,
    before: unknown,
    after: unknown,
  ): Promise<void> => {
    try {
      await writer.auditLog.create({
        data: {
          actorId: requestContext.actorId() ?? null,
          entityType: model,
          entityId,
          action,
          before: toJson(before),
          after: toJson(after),
        },
      });
    } catch (error) {
      // Never fail a committed write because its audit row could not be
      // appended — but make the loss impossible to miss.
      console.error(
        `[audit] FAILED to record ${action} on ${model}#${entityId}:`,
        error instanceof Error ? error.message : error,
      );
    }
  };

  return Prisma.defineExtension({
    name: 'rebms-audit',
    query: {
      $allModels: {
        async create({ model, args, query }) {
          const result = await query(args);
          if (AUDITED_MODELS.has(model)) {
            await append(model, 'CREATE', entityIdOf(result, args), null, result);
          }
          return result;
        },

        async update({ model, args, query }) {
          if (!AUDITED_MODELS.has(model)) return query(args);
          const before = await readBefore(writer, model, args.where);
          const result = await query(args);
          await append(model, 'UPDATE', entityIdOf(result, before), before, result);
          return result;
        },

        async delete({ model, args, query }) {
          if (!AUDITED_MODELS.has(model)) return query(args);
          const before = await readBefore(writer, model, args.where);
          const result = await query(args);
          await append(model, 'DELETE', entityIdOf(before, result), before, null);
          return result;
        },
      },
    },
  });
}
