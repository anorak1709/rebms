import { Injectable } from '@nestjs/common';
import { Prisma } from '@rebms/db';
import {
  BrokerPerformanceRow,
  LocalityPerformanceRow,
  type PipelineSummary,
  type ReportRange,
} from '@rebms/shared';
import { z } from 'zod';
import { PrismaService } from '../prisma/prisma.service';

/** Null rather than zero when the denominator is zero — no deals is not 0%. */
const ratio = (numerator: number, denominator: number): number | null =>
  denominator === 0 ? null : Math.round((numerator / denominator) * 1000) / 1000;

const money = (value: unknown): string =>
  value === null || value === undefined ? '0.00' : new Prisma.Decimal(String(value)).toFixed(2);

@Injectable()
export class ReportsService {
  constructor(private readonly prisma: PrismaService) {}

  /** Defaults to the last 90 days when no window is given. */
  private window(range: ReportRange): { from: Date; to: Date } {
    const to = range.to ? new Date(`${range.to}T23:59:59.999Z`) : new Date();
    const from = range.from
      ? new Date(`${range.from}T00:00:00.000Z`)
      : new Date(to.getTime() - 90 * 86_400_000);
    return { from, to };
  }

  async summary(range: ReportRange): Promise<PipelineSummary> {
    const { from, to } = this.window(range);
    const within = { gte: from, lte: to };

    const [leads, leadsAssigned, visitsScheduled, visitsCompleted, offers, deals] =
      await Promise.all([
        this.prisma.client.requirement.count({ where: { createdAt: within } }),
        this.prisma.client.requirement.count({
          where: { createdAt: within, assignedBrokerProfileId: { not: null } },
        }),
        this.prisma.client.siteVisit.count({ where: { createdAt: within } }),
        this.prisma.client.siteVisit.count({ where: { createdAt: within, status: 'COMPLETED' } }),
        this.prisma.client.offer.count({ where: { createdAt: within } }),
        this.prisma.client.deal.findMany({
          where: { closedAt: within, status: 'COMPLETED' },
          select: { agreedAmount: true, createdAt: true, closedAt: true },
        }),
      ]);

    // A conversion rate, not a count of visits per lead: "lead-to-visit ratio"
    // is the share of leads that produced at least one viewing, so it is
    // bounded at 1 and comparable between brokers of different sizes.
    const leadsWithVisit = await this.prisma.client.requirement.count({
      where: { createdAt: within, siteVisits: { some: {} } },
    });

    // The same shape for visit-to-deal, and for the same reason. Dividing
    // closed deals by completed visits reads as a rate but is not one: a deal
    // can close without a viewing ever being recorded, and the figure then
    // goes over 100%, which is how it was found. The numerator has to be a
    // subset of the denominator — completed visits that led to a closure.
    const visitsWithDeal =
      z.array(z.object({ count: z.number().int() })).parse(
        await this.prisma.client.$queryRaw`
          SELECT COUNT(*)::int AS count
          FROM site_visits sv
          WHERE sv.status = 'COMPLETED'
            AND sv.created_at BETWEEN ${from} AND ${to}
            AND EXISTS (
              SELECT 1 FROM deals d
              WHERE d.property_id = sv.property_id
                AND d.client_id = sv.client_id
                AND d.status = 'COMPLETED'
            )`,
      )[0]?.count ?? 0;

    const [billed, collected] = await Promise.all([
      this.prisma.client.invoice.aggregate({
        where: { issuedAt: within, status: { not: 'CANCELLED' } },
        _sum: { totalCommission: true },
      }),
      this.prisma.client.invoice.aggregate({
        where: { paidAt: within, status: 'PAID' },
        _sum: { totalCommission: true },
      }),
    ]);

    const gross = deals.reduce(
      (total, deal) => total.plus(deal.agreedAmount),
      new Prisma.Decimal(0),
    );
    const daysToClose = deals
      .filter((deal) => deal.closedAt)
      .map((deal) => (deal.closedAt!.getTime() - deal.createdAt.getTime()) / 86_400_000);

    return {
      leads,
      leadsAssigned,
      visitsScheduled,
      visitsCompleted,
      offers,
      dealsClosed: deals.length,
      grossDealValue: gross.toFixed(2),
      commissionBilled: money(billed._sum.totalCommission),
      commissionCollected: money(collected._sum.totalCommission),
      leadToVisitRatio: ratio(leadsWithVisit, leads),
      visitToDealRatio: ratio(visitsWithDeal, visitsCompleted),
      averageDaysToClose:
        daysToClose.length === 0
          ? null
          : Math.round((daysToClose.reduce((a, b) => a + b, 0) / daysToClose.length) * 10) / 10,
    };
  }

  /**
   * ponytail: one raw aggregate per report rather than a query builder or an
   * OLAP layer. At this data size Postgres does it in milliseconds; revisit if
   * a report ever needs to span more than a single database.
   */
  async byBroker(range: ReportRange): Promise<BrokerPerformanceRow[]> {
    const { from, to } = this.window(range);
    const rows = await this.prisma.client.$queryRaw`
      SELECT
        bp.id                                            AS "brokerProfileId",
        u.full_name                                      AS "brokerName",
        COUNT(DISTINCT r.id)::int                        AS leads,
        COUNT(DISTINCT sv.id) FILTER (WHERE sv.status = 'COMPLETED')::int AS "visitsCompleted",
        COUNT(DISTINCT d.id)::int                        AS "dealsClosed",
        COALESCE(SUM(DISTINCT d.agreed_amount), 0)::text AS "grossDealValue",
        COALESCE(SUM(DISTINCT i.broker_share), 0)::text  AS "brokerEarnings",
        CASE WHEN COUNT(DISTINCT r.id) = 0 THEN NULL
             ELSE ROUND(COUNT(DISTINCT sv.requirement_id)::numeric
                        / COUNT(DISTINCT r.id), 3)::float8 END AS "leadToVisitRatio",
        CASE WHEN COUNT(DISTINCT sv.id) FILTER (WHERE sv.status = 'COMPLETED') = 0 THEN NULL
             ELSE ROUND(COUNT(DISTINCT sv.id) FILTER (
                          WHERE sv.status = 'COMPLETED' AND EXISTS (
                            SELECT 1 FROM deals d2
                            WHERE d2.property_id = sv.property_id
                              AND d2.client_id = sv.client_id
                              AND d2.status = 'COMPLETED'))::numeric
                        / COUNT(DISTINCT sv.id) FILTER (WHERE sv.status = 'COMPLETED'), 3)::float8 END AS "visitToDealRatio"
      FROM broker_profiles bp
      JOIN users u ON u.id = bp.user_id
      LEFT JOIN requirements r
        ON r.assigned_broker_profile_id = bp.id AND r.created_at BETWEEN ${from} AND ${to}
      LEFT JOIN site_visits sv
        ON sv.broker_profile_id = bp.id AND sv.created_at BETWEEN ${from} AND ${to}
      LEFT JOIN deals d
        ON d.broker_profile_id = bp.id AND d.status = 'COMPLETED'
        AND d.closed_at BETWEEN ${from} AND ${to}
      LEFT JOIN invoices i ON i.deal_id = d.id AND i.status <> 'CANCELLED'
      GROUP BY bp.id, u.full_name
      ORDER BY "dealsClosed" DESC, "brokerName" ASC`;

    // The generic on $queryRaw is an assertion, not a check — a `numeric`
    // column arrives as a string and nothing notices until it is too late.
    return z.array(BrokerPerformanceRow).parse(rows);
  }

  async byLocality(range: ReportRange): Promise<LocalityPerformanceRow[]> {
    const { from, to } = this.window(range);
    const rows = await this.prisma.client.$queryRaw`
      SELECT
        l.id                                             AS "localityId",
        l.name                                           AS "localityName",
        l.city                                           AS city,
        COUNT(DISTINCT p.id)::int                        AS listings,
        COUNT(DISTINCT d.id)::int                        AS "dealsClosed",
        COALESCE(SUM(DISTINCT d.agreed_amount), 0)::text AS "grossDealValue"
      FROM localities l
      LEFT JOIN properties p ON p.locality_id = l.id
      LEFT JOIN deals d
        ON d.property_id = p.id AND d.status = 'COMPLETED'
        AND d.closed_at BETWEEN ${from} AND ${to}
      GROUP BY l.id, l.name, l.city
      HAVING COUNT(DISTINCT p.id) > 0
      ORDER BY "dealsClosed" DESC, listings DESC
      LIMIT 100`;

    return z.array(LocalityPerformanceRow).parse(rows);
  }
}
