import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Patch, Put } from '@nestjs/common';
import {
  UpdatePreferencesRequest,
  type Notification,
  type NotificationPreference,
} from '@rebms/shared';
import type { AuthenticatedUser } from '../auth/authenticated-user';
import { CurrentUser } from '../auth/decorators';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import { NotificationsService } from './notifications.service';

/** Every route is scoped to the caller; there is no cross-user access here. */
@Controller('notifications')
export class NotificationsController {
  constructor(private readonly notifications: NotificationsService) {}

  @Get()
  list(@CurrentUser() user: AuthenticatedUser): Promise<Notification[]> {
    return this.notifications.listFor(user.id);
  }

  @Get('preferences')
  preferences(@CurrentUser() user: AuthenticatedUser): Promise<NotificationPreference[]> {
    return this.notifications.preferencesFor(user.id);
  }

  @Put('preferences')
  updatePreferences(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(UpdatePreferencesRequest)) body: UpdatePreferencesRequest,
  ): Promise<NotificationPreference[]> {
    return this.notifications.setPreferences(user.id, body.preferences);
  }

  @Patch(':id/read')
  @HttpCode(204)
  markRead(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<void> {
    return this.notifications.markRead(user.id, id);
  }
}
