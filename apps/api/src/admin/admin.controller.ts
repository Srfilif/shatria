import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import type { AuthenticatedRequest } from '../auth/auth.types';
import { PermissionsGuard, RequirePermissions } from '../auth/permissions.guard';
import { AdminService } from './admin.service';
import { SetPasswordDto, UpdateUserDto } from './dto';

/**
 * Staff endpoints. PermissionsGuard authenticates the session and reads the
 * role from the database, so a normal learner gets 403 and an anonymous
 * request gets 401. The class default is `admin.access`; each route narrows
 * it to the permission the action really needs.
 */
@Controller('admin')
@UseGuards(PermissionsGuard)
@RequirePermissions('admin.access')
export class AdminController {
  constructor(private readonly admin: AdminService) {}

  /** Confirms that the caller really holds a staff role. */
  @Get('access')
  access(@Req() req: AuthenticatedRequest) {
    return { ok: true, role: req.auth.roles?.[0] ?? 'user', permissions: req.auth.permissions ?? [] };
  }

  @Get('overview')
  overview() {
    return this.admin.overview();
  }

  @Get('users')
  @RequirePermissions('users.read')
  users(
    @Query('q') q?: string,
    @Query('role') role?: string,
    @Query('limit') limit?: string,
    @Query('offset') offset?: string,
  ) {
    return this.admin.users({ q, role, limit, offset });
  }

  @Patch('users/:id')
  @RequirePermissions('users.manage')
  updateUser(@Req() req: AuthenticatedRequest, @Param('id') id: string, @Body() dto: UpdateUserDto) {
    return this.admin.updateUser(req.auth.userId, id, dto);
  }

  @Post('users/:id/password')
  @HttpCode(200)
  @RequirePermissions('users.password')
  setPassword(@Req() req: AuthenticatedRequest, @Param('id') id: string, @Body() dto: SetPasswordDto) {
    return this.admin.setPassword(req.auth.userId, id, dto);
  }

  @Post('users/:id/signout')
  @HttpCode(200)
  @RequirePermissions('sessions.revoke')
  revokeSessions(@Req() req: AuthenticatedRequest, @Param('id') id: string) {
    return this.admin.revokeSessions(req.auth.userId, id);
  }

  @Delete('users/:id')
  @HttpCode(200)
  @RequirePermissions('users.delete')
  deleteUser(@Req() req: AuthenticatedRequest, @Param('id') id: string) {
    return this.admin.deleteUser(req.auth.userId, id);
  }

  @Get('audit')
  @RequirePermissions('audit.read')
  audit(@Query('limit') limit?: string) {
    return this.admin.auditLog(limit);
  }
}
