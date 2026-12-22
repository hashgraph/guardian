import { ApplicationState } from '@guardian/common/helpers/application-state';
import { GenerateTLSOptionsNats } from '@guardian/common/helpers/generate-tls-options';
import { JwtServicesValidator } from '@guardian/common/security/jwt-services-validator';
import { LargePayloadContainer } from '@guardian/common/mq/large-payload-container';
import { MessageBrokerChannel } from '@guardian/common/mq/message-broker-channel';
import { mongoForLoggingInitialization } from '@guardian/common/helpers/mongo-logging-initialization';
import { NotificationService } from '@guardian/common/notification/notification.service';
import { OldSecretManager } from '@guardian/common/secret-manager/old-style/old-secret-manager';
import { PinoLogger } from '@guardian/common/helpers/pino-logger';
import { pinoLoggerInitialization } from '@guardian/common/helpers/pino-logger-initialization';
import { SecretManager } from '@guardian/common/secret-manager/secret-manager';
import { Users } from '@guardian/common/helpers/users';
import { ValidateConfiguration } from '@guardian/common/helpers/validate-configuration';
import { MockService } from '@guardian/hedera/mock-service';
import { Worker } from './api/worker.js';
import { HederaSDKHelper } from './api/helpers/hedera-sdk-helper.js';
import { useHeliaReader } from './api/helpers/helia-reader.js';
import { ApplicationStates, GenerateUUIDv4 } from '@guardian/interfaces';
import * as process from 'node:process';
import { Module } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { MicroserviceOptions, Transport } from '@nestjs/microservices';

@Module({
    providers: [
        NotificationService,
    ]
})
class AppModule { }

const channelName = (process.env.SERVICE_CHANNEL || `worker.${GenerateUUIDv4().substring(26)}`).toUpperCase();

SecretManager.defaultType();

Promise.all([
    MessageBrokerChannel.connect('WORKERS_SERVICE'),
    NestFactory.createMicroservice<MicroserviceOptions>(AppModule, {
        transport: Transport.NATS,
        options: {
            name: channelName,
            servers: [
                `nats://${process.env.MQ_ADDRESS}:4222`
            ],
            tls: GenerateTLSOptionsNats()
        },
    }),
    mongoForLoggingInitialization()
]).then(async values => {
    const [cn, app, loggerMongo] = values;
    app.listen();
    await new OldSecretManager().setConnection(cn).init();
    const secretManager = SecretManager.New();
    const jwtServiceName = 'WORKER_SERVICE';

    JwtServicesValidator.setServiceName(jwtServiceName);

    const channel = new MessageBrokerChannel(cn, 'worker');

    const logger: PinoLogger = pinoLoggerInitialization(loggerMongo);

    await new Users().setConnection(cn).init();
    const state = new ApplicationState();
    await state.setServiceName('WORKER').setConnection(cn).init();
    await state.updateState(ApplicationStates.STARTED);

    await new MockService().setConnection(cn).init();

    const validator = new ValidateConfiguration();

    let timer = null;
    validator.setValidator(async () => {
        if (timer) {
            clearInterval(timer);
        }

        if (process.env.IPFS_PROVIDER === 'local' && !process.env.IPFS_NODE_ADDRESS) {
            await logger.error(
                'IPFS_NODE_ADDRESS must be set if IPFS_PROVIDER is `local`',
                [channelName, 'WORKER'],
                null
            );
            return false
        }

        try {
            useHeliaReader();
        } catch (error) {
            await logger.error(error.message, [channelName, 'WORKER'], null);
            return false;
        }

        let IPFS_STORAGE_API_KEY: string;

        if (process.env.IPFS_PROVIDER === 'filebase') {
            IPFS_STORAGE_API_KEY = process.env.IPFS_STORAGE_API_KEY;

            if (IPFS_STORAGE_API_KEY?.length > 4) {
                await secretManager.setSecrets('apikey/ipfs', { IPFS_STORAGE_API_KEY });
            } else {
                const key = await secretManager.getSecrets('apikey/ipfs');
                IPFS_STORAGE_API_KEY = key.IPFS_STORAGE_API_KEY;
            }
        }

        HederaSDKHelper.setTransactionLogSender(async (data) => {
            await channel.publish(`guardians.transaction-log-event`, data);
        });

        await state.updateState(ApplicationStates.INITIALIZING);
        const w = new Worker(IPFS_STORAGE_API_KEY, channelName, logger);
        await w.setConnection(cn).init();

        return true;
    });

    validator.setValidAction(async () => {
        const maxPayload = parseInt(process.env.MQ_MAX_PAYLOAD, 10);
        if (Number.isInteger(maxPayload)) {
            new LargePayloadContainer().runServer();
        }
        await state.updateState(ApplicationStates.READY);
        logger.info('Worker started', [channelName, 'WORKER'], null);
    });

    validator.setInvalidAction(async () => {
        timer = setInterval(async () => {
            await state.updateState(ApplicationStates.BAD_CONFIGURATION);
        }, 1000);
        logger.error('Worker not configured', [channelName, 'WORKER'], null);
    })

    await validator.validate();
}, (reason) => {
    console.log(reason);
    process.exit(0);
})
