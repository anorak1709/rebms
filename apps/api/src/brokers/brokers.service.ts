import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import type {
  BrokerProfileDetail,
  BrokerSummaryForAdmin,
  UpdateBrokerConfigRequest,
  VerifyLicenceRequest,
} from '@rebms/shared';
import { NotificationsService } from '../notifications/notifications.service';
import { PrismaService } from '../prisma/prisma.service';

/** A lead still occupying a broker's capacity. */
export const ACTIVE_LEAD_STATUSES = ['ASSIGNED', 'IN_PROGRESS'] as const;

@Injectable()
export class BrokersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
  ) {}

  async list(): Promise<BrokerSummaryForAdmin[]> {
    const brokers = await this.prisma.client.brokerProfile.findMany({
      include: { user: true, _count: { select: { territories: true } } },
      orderBy: { createdAt: 'asc' },
    });

    const loads = await this.activeLeadCounts(brokers.map((b) => b.id));

    return brokers.map((broker) => ({
      id: broker.id,
      fullName: broker.user.fullName,
      licenceNumber: broker.licenceNumber,
      licenceVerifiedAt: broker.licenceVerifiedAt?.toISOString() ?? null,
      isAcceptingLeads: broker.isAcceptingLeads,
      activeLeadCount: loads.get(broker.id) ?? 0,
      maxActiveLeads: broker.maxActiveLeads,
      territoryCount: broker._count.territories,
      role: broker.user.role,
    }));
  }

  async findOne(brokerProfileId: string): Promise<BrokerProfileDetail> {
    const broker = await this.prisma.client.brokerProfile.findUnique({
      where: { id: brokerProfileId },
      include: {
        user: true,
        territories: { include: { locality: true } },
        categories: true,
        commissionSlab: { include: { bands: { orderBy: { minValue: 'asc' } } } },
      },
    });
    if (!broker) throw new NotFoundException(`No broker profile ${brokerProfileId}`);

    const loads = await this.activeLeadCounts([broker.id]);

    return {
      id: broker.id,
      userId: broker.userId,
      fullName: broker.user.fullName,
      email: broker.user.email,
      licenceNumber: broker.licenceNumber,
      licenceState: broker.licenceState,
      licenceVerifiedAt: broker.licenceVerifiedAt?.toISOString() ?? null,
      firmName: broker.firmName,
      isAcceptingLeads: broker.isAcceptingLeads,
      maxActiveLeads: broker.maxActiveLeads,
      activeLeadCount: loads.get(broker.id) ?? 0,
      territories: broker.territories.map((t) => ({
        id: t.locality.id,
        name: t.locality.name,
        city: t.locality.city,
        state: t.locality.state,
      })),
      categories: broker.categories.map((c) => c.propertyType),
      commissionSlab: broker.commissionSlab
        ? {
            id: broker.commissionSlab.id,
            name: broker.commissionSlab.name,
            listingType: broker.commissionSlab.listingType,
            firmSharePercent: broker.commissionSlab.firmSharePercent.toString(),
            brokerSharePercent: broker.commissionSlab.brokerSharePercent.toString(),
            isActive: broker.commissionSlab.isActive,
            bands: broker.commissionSlab.bands.map((band) => ({
              id: band.id,
              minValue: band.minValue.toString(),
              maxValue: band.maxValue?.toString() ?? null,
              ratePercent: band.ratePercent.toString(),
            })),
          }
        : null,
    };
  }

  async updateConfig(
    brokerProfileId: string,
    input: UpdateBrokerConfigRequest,
  ): Promise<BrokerProfileDetail> {
    const broker = await this.prisma.client.brokerProfile.findUnique({
      where: { id: brokerProfileId },
    });
    if (!broker) throw new NotFoundException(`No broker profile ${brokerProfileId}`);

    if (input.localityIds) await this.assertLocalitiesExist(input.localityIds);
    if (input.commissionSlabId) {
      const slab = await this.prisma.client.commissionSlab.findUnique({
        where: { id: input.commissionSlabId },
      });
      if (!slab) throw new BadRequestException(`Unknown commission slab ${input.commissionSlabId}`);
    }

    const { localityIds, categories, ...scalars } = input;

    // Territory and category sets are replaced wholesale rather than merged, so
    // the request body is the complete intended state and removing a locality
    // does not need its own endpoint.
    await this.prisma.client.$transaction([
      this.prisma.client.brokerProfile.update({ where: { id: brokerProfileId }, data: scalars }),
      ...(localityIds
        ? [
            this.prisma.client.brokerTerritory.deleteMany({ where: { brokerProfileId } }),
            this.prisma.client.brokerTerritory.createMany({
              data: localityIds.map((localityId) => ({ brokerProfileId, localityId })),
            }),
          ]
        : []),
      ...(categories
        ? [
            this.prisma.client.brokerCategory.deleteMany({ where: { brokerProfileId } }),
            this.prisma.client.brokerCategory.createMany({
              data: categories.map((propertyType) => ({ brokerProfileId, propertyType })),
            }),
          ]
        : []),
    ]);

    return this.findOne(brokerProfileId);
  }

  /**
   * FR-04. An unverified licence is not a soft warning: lead routing refuses
   * such a broker outright, so this is the switch that turns a broker on.
   */
  async verifyLicence(
    brokerProfileId: string,
    input: VerifyLicenceRequest,
  ): Promise<BrokerProfileDetail> {
    const broker = await this.prisma.client.brokerProfile.findUnique({
      where: { id: brokerProfileId },
      include: { user: true },
    });
    if (!broker) throw new NotFoundException(`No broker profile ${brokerProfileId}`);

    await this.prisma.client.brokerProfile.update({
      where: { id: brokerProfileId },
      data: { licenceVerifiedAt: input.verified ? new Date() : null },
    });

    await this.notifications.notify({
      userId: broker.userId,
      event: 'ACCOUNT_STATUS_CHANGED',
      title: input.verified
        ? 'Your RERA licence has been verified'
        : 'Your RERA licence verification was withdrawn',
      body: input.verified
        ? 'You can now be assigned client requirements.'
        : `New leads will not be routed to you until this is resolved.${
            input.remarks ? ` Reason: ${input.remarks}` : ''
          }`,
      data: { verified: input.verified },
    });

    return this.findOne(brokerProfileId);
  }

  /** Active leads per broker, in one query rather than N. */
  async activeLeadCounts(brokerProfileIds: string[]): Promise<Map<string, number>> {
    if (brokerProfileIds.length === 0) return new Map();
    const rows = await this.prisma.client.requirement.groupBy({
      by: ['assignedBrokerProfileId'],
      where: {
        assignedBrokerProfileId: { in: brokerProfileIds },
        status: { in: [...ACTIVE_LEAD_STATUSES] },
      },
      _count: { _all: true },
    });
    return new Map(
      rows
        .filter((row) => row.assignedBrokerProfileId !== null)
        .map((row) => [row.assignedBrokerProfileId!, row._count._all]),
    );
  }

  private async assertLocalitiesExist(localityIds: string[]): Promise<void> {
    const found = await this.prisma.client.locality.count({ where: { id: { in: localityIds } } });
    if (found !== new Set(localityIds).size) {
      throw new BadRequestException('One or more localities do not exist');
    }
  }
}
