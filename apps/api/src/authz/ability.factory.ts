import { AbilityBuilder, type MongoAbility } from '@casl/ability';
import { createPrismaAbility, type PrismaQuery, type Subjects } from '@casl/prisma';
import { Injectable } from '@nestjs/common';
import type { AuditLog, BrokerProfile, ClientProfile, Property, User } from '@rebms/db';
import type { AuthenticatedUser } from '../auth/authenticated-user';

export type Action = 'manage' | 'create' | 'read' | 'update' | 'delete';

/** Kept in step with isPubliclySearchable in domain/property-status. */
export const PUBLIC_PROPERTY_STATUSES = ['AVAILABLE', 'UNDER_NEGOTIATION'] as const;

/**
 * Subjects are the Prisma models themselves. Going through @casl/prisma rather
 * than plain strings means conditions are written in Prisma's own where-syntax
 * and typechecked against the schema — and it makes `accessibleBy` available,
 * which is how broker-scoped lead and listing queries will be filtered rather
 * than fetched-then-discarded.
 */
export type AppSubjects =
  | 'all'
  | Subjects<{
      User: User;
      BrokerProfile: BrokerProfile;
      ClientProfile: ClientProfile;
      AuditLog: AuditLog;
      Property: Property;
    }>;

export type AppAbility = MongoAbility<[Action, AppSubjects], PrismaQuery>;

/**
 * Role guards answer "may this role reach this route". CASL answers "may this
 * user act on this particular record" — the question that starts to matter once
 * brokers see only their own leads and owners only their own listings.
 *
 * Week 1 covers the identity subjects; Property, Lead and Commission rules join
 * this factory as those models arrive.
 */
@Injectable()
export class AbilityFactory {
  createFor(user: AuthenticatedUser): AppAbility {
    const { can, cannot, build } = new AbilityBuilder<AppAbility>(createPrismaAbility);

    if (user.role === 'ADMIN') {
      can('manage', 'all');
      // FR-14: the audit trail is evidence. Not even an administrator edits it.
      // The database enforces the same rule independently, via the privileges
      // granted to the application role.
      cannot(['update', 'delete'], 'AuditLog');
    } else {
      can(['read', 'update'], 'User', { id: user.id });

      if (user.role === 'BROKER') {
        // A broker maintains its own profile, but licence verification is an
        // admin decision — enforced at the field level in week 4 when the
        // profile becomes editable.
        can(['read', 'update'], 'BrokerProfile', { userId: user.id });
      }

      if (user.role === 'CLIENT') {
        can(['read', 'update'], 'ClientProfile', { userId: user.id });
      }

      // FR-02 / FR-03 visibility.
      //
      // These conditions are Prisma where-clauses, so `accessibleBy` turns them
      // into the WHERE of a real query. Broker and client listings are filtered
      // in the database rather than fetched and discarded — which is both faster
      // and the only version that stays correct under pagination.
      if (user.role === 'OWNER') {
        can('create', 'Property');
        can(['read', 'update'], 'Property', { ownerId: user.id });
      }

      // A broker sees anything on the market. Their *mandated* listings —
      // including ones not yet public — are added separately in
      // PropertiesService: @casl/prisma conditions cover a model's scalar
      // fields, not its relations, so `mandates: { some: ... }` cannot be
      // expressed here. Splitting it is clearer than casting past the types.
      if (user.role === 'BROKER' || user.role === 'CLIENT') {
        can('read', 'Property', { status: { in: [...PUBLIC_PROPERTY_STATUSES] } });
      }
    }

    return build();
  }
}
