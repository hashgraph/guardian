import { PinoLogger } from '@guardian/common/helpers/pino-logger';
import { IAuthUser } from '@guardian/common/interfaces/auth.interface';
import { NotificationService } from '@guardian/common/notification/notification.service';
import { Controller, Delete, Get, HttpCode, HttpStatus, Param, Post, Query, Response, } from '@nestjs/common';
import { ApiExtraModels, ApiInternalServerErrorResponse, ApiOkResponse, ApiOperation, ApiParam, ApiQuery, ApiTags } from '@nestjs/swagger';
import { Examples, ObjectExamples, InternalServerErrorDTO, NotificationDTO, ProgressDTO, pageHeader } from '#middlewares';
import { AuthUser, Auth } from '#auth';
import { InternalException, parseInteger } from '#helpers';

@Controller('notifications')
@ApiTags('notifications')
export class NotificationsApi {
    constructor(private readonly notifier: NotificationService, private readonly logger: PinoLogger) { }

    /**
     * Get all notifications
     */
    @Get('/')
    @Auth()
    @ApiOperation({
        summary: 'Get all notifications',
        description: 'Returns all notifications.',
    })
    @ApiQuery({
        name: 'pageIndex',
        type: Number,
        description: 'The number of pages to skip before starting to collect the result set',
        required: false,
        example: 0
    })
    @ApiQuery({
        name: 'pageSize',
        type: Number,
        description: 'The numbers of items to return',
        required: false,
        example: 20
    })
    @ApiOkResponse({
        description: 'Successful operation. Returns notifications and count.',
        isArray: true,
        headers: pageHeader,
        type: NotificationDTO,
        examples: {
            withNotifications: { summary: 'Notifications list', value: [ObjectExamples.NOTIFICATION_SUCCESS, ObjectExamples.NOTIFICATION_ERROR] },
            empty: { summary: 'No notifications', value: [] }
        }
    })
    @ApiInternalServerErrorResponse({
        description: 'Internal server error.',
        type: InternalServerErrorDTO,
        examples: {
            default: {
                summary: 'Internal server error',
                value: { statusCode: 500, message: 'Something went wrong' }
            }
        }
    })
    @ApiExtraModels(NotificationDTO, InternalServerErrorDTO)
    @HttpCode(HttpStatus.OK)
    async getAllNotifications(
        @AuthUser() user: IAuthUser,
        @Response() res: any,
        @Query('pageIndex') pageIndex?: number,
        @Query('pageSize') pageSize?: number,
    ): Promise<NotificationDTO[]> {
        try {
            const [notifications, count] = await this.notifier.all(
                user.id,
                parseInteger(pageIndex),
                parseInteger(pageSize)
            );
            return res.header('X-Total-Count', count).send(notifications);
        } catch (error) {
            await InternalException(error, this.logger, user.id);
        }
    }

    /**
     * Get new notifications
     */
    @Get('/new')
    @Auth()
    @ApiOperation({
        summary: 'Get new notifications',
        description: 'Returns new notifications.',
    })
    @ApiOkResponse({
        description: 'Successful operation. Returns new notifications.',
        isArray: true,
        type: NotificationDTO,
        examples: {
            default: {
                summary: 'New notifications',
                value: [ObjectExamples.NOTIFICATION_SUCCESS, ObjectExamples.NOTIFICATION_ERROR]
            }
        }
    })
    @ApiInternalServerErrorResponse({
        description: 'Internal server error.',
        type: InternalServerErrorDTO,
        examples: {
            userNotRegistered: {
                summary: 'User is not registered',
                value: { statusCode: 500, message: 'User is not registered' }
            },
            generic: {
                summary: 'Internal server error',
                value: { statusCode: 500, message: 'Something went wrong' }
            }
        }
    })
    @ApiExtraModels(NotificationDTO, InternalServerErrorDTO)
    @HttpCode(HttpStatus.OK)
    async getNewNotifications(
        @AuthUser() user: IAuthUser
    ): Promise<NotificationDTO> {
        try {
            if (!user.id) {
                throw new Error('User is not registered');
            }
            return await this.notifier.getNewNotifications(user.id);
        } catch (error) {
            await InternalException(error, this.logger, user.id);
        }
    }

    /**
     * Get progresses
     */
    @Get('/progresses')
    @Auth()
    @ApiOperation({
        summary: 'Get progresses',
        description: 'Returns progresses.',
    })
    @ApiOkResponse({
        description: 'Successful operation. Returns progresses.',
        isArray: true,
        type: ProgressDTO,
        examples: {
            default: {
                summary: 'Default example',
                value: [{ action: 'string', message: 'string', progress: 0, type: 'string', taskId: Examples.DB_ID }]
            }
        }
    })
    @ApiInternalServerErrorResponse({
        description: 'Internal server error.',
        type: InternalServerErrorDTO,
        examples: {
            userNotRegistered: {
                summary: 'User is not registered',
                value: { statusCode: 500, message: 'User is not registered' }
            },
            generic: {
                summary: 'Internal server error',
                value: { statusCode: 500, message: 'Something went wrong' }
            }
        }
    })
    @ApiExtraModels(ProgressDTO, InternalServerErrorDTO)
    @HttpCode(HttpStatus.OK)
    async getProgresses(
        @AuthUser() user: IAuthUser
    ): Promise<ProgressDTO> {
        try {
            if (!user.id) {
                throw new Error('User is not registered');
            }
            return await this.notifier.getProgresses(user.id);
        } catch (error) {
            await InternalException(error, this.logger, user.id);
        }
    }

    /**
     * Read all notifications
     */
    @Post('/read/all')
    @Auth()
    @ApiOperation({
        summary: 'Read all notifications',
        description: 'Marks all notifications as read and returns them.'
    })
    @ApiOkResponse({
        description: 'Successful operation. Returns notifications.',
        isArray: true,
        type: NotificationDTO,
        examples: {
            default: {
                summary: 'Notifications marked as read',
                value: [ObjectExamples.NOTIFICATION_SUCCESS, ObjectExamples.NOTIFICATION_ERROR]
            }
        }
    })
    @ApiInternalServerErrorResponse({
        description: 'Internal server error.',
        type: InternalServerErrorDTO,
        examples: {
            userNotRegistered: {
                summary: 'User is not registered',
                value: { statusCode: 500, message: 'User is not registered' }
            },
            generic: {
                summary: 'Internal server error',
                value: { statusCode: 500, message: 'Something went wrong' }
            }
        }
    })
    @ApiExtraModels(NotificationDTO, InternalServerErrorDTO)
    @HttpCode(HttpStatus.OK)
    async readAll(
        @AuthUser() user: IAuthUser
    ): Promise<NotificationDTO> {
        try {
            if (!user.id) {
                throw new Error('User is not registered');
            }
            return await this.notifier.readAll(user.id);
        } catch (error) {
            await InternalException(error, this.logger, user.id);
        }
    }

    /**
     * Delete notifications up to this point
     */
    @Delete('/delete/:notificationId')
    @Auth()
    @ApiOperation({
        summary: 'Delete notifications up to this point',
        description: 'Returns deleted notifications count.'
    })
    @ApiParam({
        name: 'notificationId',
        type: 'string',
        required: true,
        description: 'Notification Identifier',
        example: Examples.UUID
    })
    @ApiOkResponse({
        description: 'Successful operation. Returns deleted notifications count.',
        type: Number,
        examples: {
            default: {
                summary: 'Default example',
                value: 0
            }
        }
    })
    @ApiInternalServerErrorResponse({
        description: 'Internal server error.',
        type: InternalServerErrorDTO,
        examples: {
            default: {
                summary: 'Internal server error',
                value: { statusCode: 500, message: 'Something went wrong' }
            }
        }
    })
    @ApiExtraModels(InternalServerErrorDTO)
    @HttpCode(HttpStatus.OK)
    async delete(
        @AuthUser() user: IAuthUser,
        @Param('notificationId') notificationId: string,
    ): Promise<number> {
        try {
            return await this.notifier.deleteUpTo(user.id, notificationId);
        } catch (error) {
            await InternalException(error, this.logger, user.id);
        }
    }
}
