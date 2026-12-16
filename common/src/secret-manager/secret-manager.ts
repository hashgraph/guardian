import { HcpVaultSecretManager } from './hashicorp/hcp-vault-secret-manager.js';
import { SecretManagerConfigs, SecretManagerType } from './secret-manager-config.js';
import { SecretManagerBase } from './secret-manager-base.js';
import { AwsSecretManager } from './aws/aws-secret-manager.js';
import { IHcpVaultSecretManagerConfigs } from './hashicorp/hcp-vault-secret-manager-configs.js';
import { IAwsSecretManagerConfigs } from './aws/aws-secret-manager-configs.js';
import { OldSecretManager } from './old-style/old-secret-manager.js';
import { AzureSecretManager } from './azure/azure-secret-manager.js';
import { IAzureSecretManagerConfigs } from './azure/azure-secret-manager-configs.js';
import { IGcpSecretManagerConfigs } from './gcp/gcp-secret-manager-configs.js';
import { GcpSecretManager } from './gcp/gcp-secret-manager.js';

/**
 * Class to get secret manager
 */
export class SecretManager {
    /**
     * Get the configured secret manager type, defaulting to the database vault when unset or empty
     * @returns default secret manager type
     */
    static defaultType(): SecretManagerType {
        const configuredType = process.env.SECRET_MANAGER;
        if (!configuredType) {
            return SecretManagerType.OLD_STYLE;
        }

        const validTypes = Object.values(SecretManagerType);
        const secretManagerType = validTypes.find((type) => type === configuredType);
        if (!secretManagerType) {
            throw new Error(`Invalid Secret Manager Type for SECRET_MANAGER. Valid values: ${validTypes.join(', ')}, or leave it empty for the database vault`);
        }
        return secretManagerType;
    }

    /**
     * Get secret manager type from default or provided type
     * @param secretManagerType optional secret manager type
     * @returns secret manager type
     * @throws Error if the secret manager type is invalid
     * @static
     */
    static getSecretManagerType(secretManagerType?: SecretManagerType): SecretManagerType {
        if (!secretManagerType) {
            secretManagerType = SecretManager.defaultType();
        }
        else if (!Object.values(SecretManagerType).includes(secretManagerType)) {
            throw new Error('Invalid Secret Manager Type')
        }

        return secretManagerType;
    }

    /**
     * Instantiate secret manager of specified type or default type
     * @param secretManagerType optional secret manager type
     * @returns Secret Manager
     */
    static New(secretManagerType?: SecretManagerType): SecretManagerBase {
        secretManagerType = SecretManager.getSecretManagerType(secretManagerType)
        const configs = SecretManagerConfigs.getConfig(secretManagerType)
        switch (secretManagerType) {
            case SecretManagerType.HCP_VAULT:
                return new HcpVaultSecretManager(configs as IHcpVaultSecretManagerConfigs)
            case SecretManagerType.AWS:
                return new AwsSecretManager(configs as IAwsSecretManagerConfigs)
            case SecretManagerType.GCP:
                return new GcpSecretManager(configs as IGcpSecretManagerConfigs)
            case SecretManagerType.AZURE:
                return new AzureSecretManager(configs as IAzureSecretManagerConfigs)
            case SecretManagerType.OLD_STYLE:
                return new OldSecretManager()
            default:
                throw new Error('Invalid Secret Manager Type')
        }
    }
}
