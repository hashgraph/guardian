import { IExternalConnection, Permissions } from '@guardian/interfaces';
import { Body, Controller, Delete, Get, HttpCode, HttpException, HttpStatus, Param, Post, Put } from '@nestjs/common';
import { ApiBody, ApiInternalServerErrorResponse, ApiOkResponse, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { InternalServerErrorDTO } from '#middlewares';
import { Auth, AuthUser } from '#auth';
import { Guardians, InternalException } from '#helpers';
import { PinoLogger } from '@guardian/common/helpers/pino-logger';
import { IAuthUser } from '@guardian/common/interfaces/auth.interface';

/**
 * Takes the connection fields the API accepts; the key is passed separately and never stored with them
 */
function split(body: any): { connection: any, key?: string } {
    const { name, title, baseUrl, auth, timeoutMs, key } = body || {};
    if (key !== undefined && key !== null && key !== '') {
        // the key goes into a header: a string without line breaks or other control characters
        if (typeof key !== 'string' || key.length > 4096 || /[\u0000-\u001f\u007f]/.test(key)) {
            throw new HttpException('The key must be a text of up to 4096 characters without control characters', HttpStatus.UNPROCESSABLE_ENTITY);
        }
    }
    return { connection: { name, title, baseUrl, auth, timeoutMs }, key };
}

/**
 * External connections (instance level). The key is write-only: it is accepted here and never returned.
 */
@Controller('settings/connections')
@ApiTags('settings')
export class ExternalConnectionsApi {
    constructor(private readonly logger: PinoLogger) {
    }

    /**
     * List connections
     */
    @Get('/')
    @Auth(Permissions.SETTINGS_CONNECTIONS_READ)
    @ApiOperation({
        summary: 'Returns external connections.',
        description: 'Returns the external connections of this instance with the policies that use them. The key is never returned; `keySet` tells whether it is stored.',
    })
    @ApiOkResponse({ description: 'Successful operation.' })
    @ApiInternalServerErrorResponse({ description: 'Internal server error.', type: InternalServerErrorDTO })
    @HttpCode(HttpStatus.OK)
    async getConnections(@AuthUser() user: IAuthUser): Promise<IExternalConnection[]> {
        try {
            return await new Guardians().getConnections(user);
        } catch (error) {
            await InternalException(error, this.logger, user.id);
        }
    }

    /**
     * Get connection
     */
    @Get('/:name')
    @Auth(Permissions.SETTINGS_CONNECTIONS_READ)
    @ApiOperation({
        summary: 'Returns an external connection.',
        description: 'Returns the connection with the given name. The key is never returned.',
    })
    @ApiParam({ name: 'name', type: 'string', required: true, description: 'Connection name' })
    @ApiOkResponse({ description: 'Successful operation.' })
    @ApiInternalServerErrorResponse({ description: 'Internal server error.', type: InternalServerErrorDTO })
    @HttpCode(HttpStatus.OK)
    async getConnection(@AuthUser() user: IAuthUser, @Param('name') name: string): Promise<IExternalConnection> {
        try {
            const [connection] = await new Guardians().getConnections(user, name);
            if (!connection) {
                throw new Error('Connection is not found');
            }
            return connection;
        } catch (error) {
            await InternalException(error, this.logger, user.id);
        }
    }

    /**
     * Create connection
     */
    @Post('/')
    @Auth(Permissions.SETTINGS_CONNECTIONS_CREATE)
    @ApiOperation({
        summary: 'Creates an external connection.',
        description: 'Creates a connection. The `key` is stored in the Secret Manager and cannot be read back.',
    })
    @ApiBody({
        description: 'Connection with the key.',
        required: true,
        schema: {
            type: 'object',
            example: {
                name: 'verra-project-hub',
                title: 'Verra Project Hub',
                baseUrl: 'https://api.example.org/v1',
                auth: { type: 'apiKey', placements: [{ in: 'header', name: 'x-api-key' }] },
                timeoutMs: 10000,
                key: 'secret'
            }
        }
    })
    @ApiOkResponse({ description: 'Created connection.' })
    @ApiInternalServerErrorResponse({ description: 'Internal server error.', type: InternalServerErrorDTO })
    @HttpCode(HttpStatus.CREATED)
    async createConnection(@AuthUser() user: IAuthUser, @Body() body: any): Promise<IExternalConnection> {
        const { connection, key } = split(body);
        try {
            return await new Guardians().createConnection(user, connection, key);
        } catch (error) {
            await InternalException(error, this.logger, user.id);
        }
    }

    /**
     * Update connection
     */
    @Put('/:name')
    @Auth(Permissions.SETTINGS_CONNECTIONS_UPDATE)
    @ApiOperation({
        summary: 'Updates an external connection.',
        description: 'Updates the connection. Send `key` only to replace it; without it the stored key stays. The name cannot be changed.',
    })
    @ApiParam({ name: 'name', type: 'string', required: true, description: 'Connection name' })
    @ApiBody({ description: 'Connection, optionally with a new key.', required: true, schema: { type: 'object' } })
    @ApiOkResponse({ description: 'Updated connection.' })
    @ApiInternalServerErrorResponse({ description: 'Internal server error.', type: InternalServerErrorDTO })
    @HttpCode(HttpStatus.OK)
    async updateConnection(
        @AuthUser() user: IAuthUser,
        @Param('name') name: string,
        @Body() body: any
    ): Promise<IExternalConnection> {
        const { connection, key } = split(body);
        try {
            return await new Guardians().updateConnection(user, name, connection, key || undefined);
        } catch (error) {
            await InternalException(error, this.logger, user.id);
        }
    }

    /**
     * Delete connection
     */
    @Delete('/:name')
    @Auth(Permissions.SETTINGS_CONNECTIONS_DELETE)
    @ApiOperation({
        summary: 'Deletes an external connection.',
        description: 'Deletes the connection and overwrites its key. Never blocked: returns the policies that used it, and their owners are notified.',
    })
    @ApiParam({ name: 'name', type: 'string', required: true, description: 'Connection name' })
    @ApiOkResponse({ description: 'The policies that used the connection.' })
    @ApiInternalServerErrorResponse({ description: 'Internal server error.', type: InternalServerErrorDTO })
    @HttpCode(HttpStatus.OK)
    async deleteConnection(@AuthUser() user: IAuthUser, @Param('name') name: string): Promise<{ usedBy: any[] }> {
        try {
            return await new Guardians().deleteConnection(user, name);
        } catch (error) {
            await InternalException(error, this.logger, user.id);
        }
    }

    /**
     * Test connection
     */
    @Post('/:name/test')
    @Auth(Permissions.SETTINGS_CONNECTIONS_UPDATE)
    @ApiOperation({
        summary: 'Tests an external connection.',
        description: 'Sends a GET to the given path with the stored key and returns the status and latency.',
    })
    @ApiParam({ name: 'name', type: 'string', required: true, description: 'Connection name' })
    @ApiBody({ description: 'Path to request.', required: true, schema: { type: 'object', example: { path: '/projects?pageSize=1' } } })
    @ApiOkResponse({ description: 'Result of the request.' })
    @ApiInternalServerErrorResponse({ description: 'Internal server error.', type: InternalServerErrorDTO })
    @HttpCode(HttpStatus.OK)
    async testConnection(
        @AuthUser() user: IAuthUser,
        @Param('name') name: string,
        @Body() body: any
    ): Promise<any> {
        try {
            return await new Guardians().testConnection(user, name, body?.path);
        } catch (error) {
            await InternalException(error, this.logger, user.id);
        }
    }
}
