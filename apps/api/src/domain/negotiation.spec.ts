import { describe, expect, it } from 'vitest';
import {
  availableActions,
  canRespond,
  counterParty,
  isTerminal,
  statusAfter,
  TERMINAL_OFFER_STATUSES,
  type Negotiator,
  type OfferAction,
  type OfferStatus,
} from './negotiation';

const client: Negotiator = { isClient: true, isOwnerSide: false, isAdmin: false };
const ownerSide: Negotiator = { isClient: false, isOwnerSide: true, isAdmin: false };
const stranger: Negotiator = { isClient: false, isOwnerSide: false, isAdmin: false };
const admin: Negotiator = { isClient: false, isOwnerSide: false, isAdmin: true };

const clientOffer = { status: 'PENDING' as OfferStatus, party: 'CLIENT' as const };
const ownerOffer = { status: 'PENDING' as OfferStatus, party: 'OWNER' as const };

describe('canRespond', () => {
  it('lets the owner side answer a client offer', () => {
    for (const action of ['ACCEPT', 'REJECT', 'COUNTER'] as OfferAction[]) {
      expect(canRespond(clientOffer, action, ownerSide).allowed).toBe(true);
    }
  });

  it('never lets a party accept their own offer', () => {
    expect(canRespond(clientOffer, 'ACCEPT', client).allowed).toBe(false);
    expect(canRespond(ownerOffer, 'ACCEPT', ownerSide).allowed).toBe(false);
  });

  it('never lets a party counter their own offer', () => {
    expect(canRespond(clientOffer, 'COUNTER', client).allowed).toBe(false);
  });

  it('lets only the placer withdraw', () => {
    expect(canRespond(clientOffer, 'WITHDRAW', client).allowed).toBe(true);
    expect(canRespond(clientOffer, 'WITHDRAW', ownerSide).allowed).toBe(false);
    expect(canRespond(ownerOffer, 'WITHDRAW', ownerSide).allowed).toBe(true);
    expect(canRespond(ownerOffer, 'WITHDRAW', client).allowed).toBe(false);
  });

  it('shuts an uninvolved party out entirely', () => {
    for (const action of ['ACCEPT', 'REJECT', 'COUNTER', 'WITHDRAW'] as OfferAction[]) {
      expect(canRespond(clientOffer, action, stranger).allowed).toBe(false);
    }
  });

  it('refuses any action on a concluded offer, even for an admin', () => {
    for (const status of TERMINAL_OFFER_STATUSES) {
      for (const action of ['ACCEPT', 'REJECT', 'COUNTER', 'WITHDRAW'] as OfferAction[]) {
        expect(canRespond({ status, party: 'CLIENT' }, action, admin).allowed).toBe(false);
      }
    }
  });

  it('lets an admin act on a live offer', () => {
    expect(canRespond(clientOffer, 'REJECT', admin).allowed).toBe(true);
  });

  it('explains itself', () => {
    expect(canRespond({ status: 'ACCEPTED', party: 'CLIENT' }, 'REJECT', ownerSide)).toEqual({
      allowed: false,
      reason: 'This offer is already accepted',
    });
  });
});

describe('statusAfter / counterParty / isTerminal', () => {
  it('maps each action to its resulting status', () => {
    expect(statusAfter('ACCEPT')).toBe('ACCEPTED');
    expect(statusAfter('REJECT')).toBe('REJECTED');
    expect(statusAfter('COUNTER')).toBe('COUNTERED');
    expect(statusAfter('WITHDRAW')).toBe('WITHDRAWN');
  });

  it('alternates sides on a counter', () => {
    expect(counterParty('CLIENT')).toBe('OWNER');
    expect(counterParty('OWNER')).toBe('CLIENT');
  });

  it('treats only PENDING as live', () => {
    expect(isTerminal('PENDING')).toBe(false);
    for (const status of TERMINAL_OFFER_STATUSES) expect(isTerminal(status)).toBe(true);
  });
});

describe('availableActions', () => {
  it('offers the counterparty three ways to answer', () => {
    expect(availableActions(clientOffer, ownerSide).sort()).toEqual([
      'ACCEPT',
      'COUNTER',
      'REJECT',
    ]);
  });

  it('offers the placer only a withdrawal', () => {
    expect(availableActions(clientOffer, client)).toEqual(['WITHDRAW']);
  });

  it('offers nothing on a concluded offer', () => {
    expect(availableActions({ status: 'ACCEPTED', party: 'CLIENT' }, ownerSide)).toEqual([]);
  });
});
