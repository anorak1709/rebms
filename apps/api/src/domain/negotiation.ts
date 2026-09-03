export type OfferStatus = 'PENDING' | 'COUNTERED' | 'ACCEPTED' | 'REJECTED' | 'WITHDRAWN';
export type OfferParty = 'CLIENT' | 'OWNER';
export type OfferAction = 'ACCEPT' | 'REJECT' | 'COUNTER' | 'WITHDRAW';

/**
 * Who is asking, expressed as their relationship to this negotiation rather
 * than as a role. A broker acts for the owner's side; the same person can be
 * neither, in which case they may do nothing.
 */
export interface Negotiator {
  isClient: boolean;
  /** The listing's owner, or the broker representing them. */
  isOwnerSide: boolean;
  isAdmin: boolean;
}

export const TERMINAL_OFFER_STATUSES: readonly OfferStatus[] = [
  'ACCEPTED',
  'REJECTED',
  'WITHDRAWN',
  'COUNTERED',
];

export function isTerminal(status: OfferStatus): boolean {
  return TERMINAL_OFFER_STATUSES.includes(status);
}

export type OfferCheck = { allowed: true } | { allowed: false; reason: string };

/**
 * FR-09. Only a live offer can be answered, and only by the side that did not
 * make it — otherwise a party could accept their own number.
 */
export function canRespond(
  offer: { status: OfferStatus; party: OfferParty },
  action: OfferAction,
  who: Negotiator,
): OfferCheck {
  if (isTerminal(offer.status)) {
    return { allowed: false, reason: `This offer is already ${offer.status.toLowerCase()}` };
  }

  if (action === 'WITHDRAW') {
    // Only the side that made the offer can take it back.
    const isPlacer = offer.party === 'CLIENT' ? who.isClient : who.isOwnerSide;
    return isPlacer || who.isAdmin
      ? { allowed: true }
      : { allowed: false, reason: 'Only the party that made an offer may withdraw it' };
  }

  const isCounterparty = offer.party === 'CLIENT' ? who.isOwnerSide : who.isClient;
  if (!isCounterparty && !who.isAdmin) {
    return {
      allowed: false,
      reason: 'Only the other party may accept, reject or counter this offer',
    };
  }
  return { allowed: true };
}

/** What answering an offer does to it. */
export function statusAfter(action: OfferAction): OfferStatus {
  switch (action) {
    case 'ACCEPT':
      return 'ACCEPTED';
    case 'REJECT':
      return 'REJECTED';
    case 'COUNTER':
      return 'COUNTERED';
    case 'WITHDRAW':
      return 'WITHDRAWN';
  }
}

/** A counter comes from whichever side did not make the offer being answered. */
export function counterParty(party: OfferParty): OfferParty {
  return party === 'CLIENT' ? 'OWNER' : 'CLIENT';
}

export function availableActions(
  offer: { status: OfferStatus; party: OfferParty },
  who: Negotiator,
): OfferAction[] {
  return (['ACCEPT', 'REJECT', 'COUNTER', 'WITHDRAW'] as OfferAction[]).filter(
    (action) => canRespond(offer, action, who).allowed,
  );
}
