import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post } from '@nestjs/common';
import {
  UpdateBrokerConfigRequest,
  VerifyLicenceRequest,
  type BrokerProfileDetail,
  type BrokerSummaryForAdmin,
} from '@rebms/shared';
import { Roles } from '../auth/decorators';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import { BrokersService } from './brokers.service';

/** FR-04. Broker configuration is an administrative act throughout. */
@Controller('brokers')
@Roles('ADMIN')
export class BrokersController {
  constructor(private readonly brokers: BrokersService) {}

  @Get()
  list(): Promise<BrokerSummaryForAdmin[]> {
    return this.brokers.list();
  }

  @Get(':id')
  findOne(@Param('id', ParseUUIDPipe) id: string): Promise<BrokerProfileDetail> {
    return this.brokers.findOne(id);
  }

  @Patch(':id/config')
  updateConfig(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(UpdateBrokerConfigRequest)) body: UpdateBrokerConfigRequest,
  ): Promise<BrokerProfileDetail> {
    return this.brokers.updateConfig(id, body);
  }

  @Post(':id/licence')
  verifyLicence(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(VerifyLicenceRequest)) body: VerifyLicenceRequest,
  ): Promise<BrokerProfileDetail> {
    return this.brokers.verifyLicence(id, body);
  }
}
