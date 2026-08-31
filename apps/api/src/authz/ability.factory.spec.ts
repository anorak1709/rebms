import { subject } from '@casl/ability';
import { beforeEach, describe, expect, it } from 'vitest';
import type { AuthenticatedUser } from '../auth/authenticated-user';
import { AbilityFactory } from './ability.factory';

const SELF = '11111111-1111-4111-8111-111111111111';
const OTHER = '22222222-2222-4222-8222-222222222222';

const baseUser: AuthenticatedUser = {
  id: SELF,
  email: 'someone@rebms.dev',
  fullName: 'Someone',
  role: 'CLIENT',
  isActive: true,
  emailVerifiedAt: null,
  phoneVerifiedAt: null,
  brokerProfileId: null,
};

describe('AbilityFactory', () => {
  let factory: AbilityFactory;
  beforeEach(() => {
    factory = new AbilityFactory();
  });

  it('lets an admin manage everything', () => {
    const ability = factory.createFor({ ...baseUser, role: 'ADMIN' });
    expect(ability.can('manage', 'all')).toBe(true);
    expect(ability.can('delete', subject('User', { id: OTHER }))).toBe(true);
  });

  it('forbids even an admin from rewriting the audit trail', () => {
    const ability = factory.createFor({ ...baseUser, role: 'ADMIN' });
    expect(ability.can('read', 'AuditLog')).toBe(true);
    expect(ability.can('update', 'AuditLog')).toBe(false);
    expect(ability.can('delete', 'AuditLog')).toBe(false);
  });

  it('lets a user read and update only their own record', () => {
    const ability = factory.createFor(baseUser);
    expect(ability.can('read', subject('User', { id: SELF }))).toBe(true);
    expect(ability.can('update', subject('User', { id: SELF }))).toBe(true);
    expect(ability.can('read', subject('User', { id: OTHER }))).toBe(false);
    expect(ability.can('update', subject('User', { id: OTHER }))).toBe(false);
  });

  it('does not let a non-admin delete users', () => {
    const ability = factory.createFor(baseUser);
    expect(ability.can('delete', subject('User', { id: SELF }))).toBe(false);
  });

  it('scopes a broker to its own profile', () => {
    const ability = factory.createFor({ ...baseUser, role: 'BROKER', brokerProfileId: 'bp-1' });
    expect(ability.can('update', subject('BrokerProfile', { userId: SELF }))).toBe(true);
    expect(ability.can('update', subject('BrokerProfile', { userId: OTHER }))).toBe(false);
  });

  it('gives a client no reach into broker profiles', () => {
    const ability = factory.createFor(baseUser);
    expect(ability.can('read', subject('BrokerProfile', { userId: SELF }))).toBe(false);
  });

  it('gives an owner no reach into another user record', () => {
    const ability = factory.createFor({ ...baseUser, role: 'OWNER' });
    expect(ability.can('read', subject('User', { id: SELF }))).toBe(true);
    expect(ability.can('read', subject('User', { id: OTHER }))).toBe(false);
  });
});

describe('AbilityFactory — properties', () => {
  const factory = new AbilityFactory();

  it('lets an owner read and update their own listing only', () => {
    const ability = factory.createFor({ ...baseUser, role: 'OWNER' });
    expect(ability.can('read', subject('Property', { ownerId: SELF }))).toBe(true);
    expect(ability.can('update', subject('Property', { ownerId: SELF }))).toBe(true);
    expect(ability.can('read', subject('Property', { ownerId: OTHER }))).toBe(false);
  });

  it('lets an owner create a listing', () => {
    expect(factory.createFor({ ...baseUser, role: 'OWNER' }).can('create', 'Property')).toBe(true);
    expect(factory.createFor({ ...baseUser, role: 'CLIENT' }).can('create', 'Property')).toBe(
      false,
    );
  });

  it('shows a client only listings that are on the market', () => {
    const ability = factory.createFor({ ...baseUser, role: 'CLIENT' });
    expect(ability.can('read', subject('Property', { status: 'AVAILABLE' }))).toBe(true);
    expect(ability.can('read', subject('Property', { status: 'UNDER_NEGOTIATION' }))).toBe(true);
    for (const status of ['DRAFT', 'PENDING_VERIFICATION', 'REJECTED', 'SOLD', 'WITHDRAWN']) {
      expect(ability.can('read', subject('Property', { status }))).toBe(false);
    }
  });

  it('never lets a client update a listing', () => {
    const ability = factory.createFor({ ...baseUser, role: 'CLIENT' });
    expect(ability.can('update', subject('Property', { status: 'AVAILABLE' }))).toBe(false);
  });

  it('lets a broker read public listings even without a mandate', () => {
    const ability = factory.createFor({ ...baseUser, role: 'BROKER', brokerProfileId: null });
    expect(ability.can('read', subject('Property', { status: 'AVAILABLE' }))).toBe(true);
    expect(ability.can('read', subject('Property', { status: 'DRAFT' }))).toBe(false);
  });

  it('lets an admin manage any listing', () => {
    const ability = factory.createFor({ ...baseUser, role: 'ADMIN' });
    expect(ability.can('update', subject('Property', { ownerId: OTHER, status: 'DRAFT' }))).toBe(
      true,
    );
  });
});
