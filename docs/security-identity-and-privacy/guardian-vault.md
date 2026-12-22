# Guardian Vault

Guardian Vault is intended to provide support in securely storing sensitive data such as api keys, secrets, wallets and private keys, etc. Instead of keeping keys and secrets in env files or database in plain format, Vault is designed to encrypt data and restrict access according to per service Access Policies and Roles.

Although Cloud infrastructures like Google, Azure and AWS offer secure Secret Manager Service to make the configuration very simple without the burden of deployment process, there are on-premise native technologies such as Hashicorp Vault that provide Cloud Agnostic solutions. Currently, Guardian supports **Hashicorp Vault**, **AWS Secrets Manager**, **Azure Key Vault** and **Google Cloud Platform (GCP) Secrets Manager** as secret managers.

<figure><img src="../.gitbook/assets/image (3) (4) (1).png" alt=""><figcaption></figcaption></figure>

In the current Architecture, each service has permission to read/write/update secrets directly instead of handling operations through a central service like Auth Service. Secrets are considered as resources and categorized into different divisions and according to categories and subcategories Policies are created and consequently based on need-to-know basis principal roles per services with essential policies are generated in order that each service is assigned permissions that it requires to access the secrets. As an example, Auth Service does not need to know anything about the user wallets, but only requires access to auth secret key.

<figure><img src="../.gitbook/assets/image (1) (12).png" alt=""><figcaption></figcaption></figure>

As expected in production all connections between vault and services are secured by TLS communication. Communication with AWS Secrets Manager is handled within a private network.

### Software Architecture

Secret Manager module is designed to handle interactions with Secret Manager infrastructures. Adapter classes are prepared in the lowest level to provide interfaces to each Secret Manager Infra, and the high level SecretManager class instantiates the right adapter according to the SECRET\_MANAGER variable (`hcp`, `aws`, `azure` or `gcp`), set in the system-wide env file `configs/.env.<GUARDIAN_ENV>.guardian.system`, which docker-compose loads into all services. In case of AWS, another variable, AWS\_REGION must be also set as a common variable that will be populated to all services through a docker-compose file. Additionally, while selecting AWS as secret manager, the Vault docker container is not required to be deployed, for this reason the docker-compose files are separated. On top of the Secret Manager module, Wallet module is located to specifically store private keys using the Secret manager adapter. Wallet Manager stores private keys in wallet/{wallet\_id} path in which wallet\_id is the hash value of concatenation of token, type and key parameters. With an external secret manager, each service reads and writes its secrets directly, without going through auth-service.

{% hint style="warning" %}
When SECRET\_MANAGER is empty or unset, the default of the configuration templates, Guardian uses no external secret manager: the services send their secrets over NATS to auth-service, which stores them in the vault selected by VAULT\_PROVIDER (`database` in the templates). That vault keeps keys in MongoDB without encryption and is meant for development and tests only. See [Secret Storage](security-and-cryptography/secret-storage.md) and [Production Hardening](security-and-cryptography/production-hardening.md).
{% endhint %}

### Hashicorp Vault

Several scripts and config files are provided to smoothly start and configure Hashicorp Vault instance. Here are the steps to run Vault instance. All the scripts read their settings from `vault/hashicorp/.env`, which the repository does not ship: create it first by copying `vault/hashicorp/.env.template` and filling in its variables (`cp vault/hashicorp/.env.template vault/hashicorp/.env`).

1. **Generate Certificates**: Hashicorp Vault in production requires tls communication that consequently valid tls keys and certificates must be provided for vault server and clients. In case of running vault by self-signed certificates, the `keygen_cfssl.sh` script under `vault/hashicorp/scripts/keygen` is provided to automatically initially generate CA, Intermediate CA entities and derive server and client entities from Intermediate CA. The script uses CFSSL library to generate PKIs. CFSSL needs a global configurations and entities' profiles to generate certificates. All sample configurations are stored at `vault/hashicorp/configs/cfssl`. All generated tls files are stored in central directory which is `vault/hashicorp/certs` by default. In order to run the script simply execute `./vault/hashicorp/scripts/keygen/keygen_cfssl.sh` from the guardian root directory.
2. **Distribute PKIs**: Having generated all keys and certificates, they must be copied to each service directory in order to be consumed for communicating with Vault. For this purpose `keystore` script is created to manage tls files. By passing the `distribute` option to the script it automatically copies all tls files between services: run `./vault/hashicorp/scripts/keygen/keystore.sh distribute` from the guardian root directory.
3. **Generate Vault Configuration**: In order to start Vault instance a config is required to configure vault instance. The configurations can be customized by applying changes to variables in the .env file in `vault/hashicorp/.env` file. To generate a customized vault config file, the `vault_config_gen.sh` script is created in `vault/hashicorp/scripts/vault` directory.
4. **Generate Consul Configuration**: Vault instance is intended to use Hashicorp Consul as its backend. In order to start Consul instance a config is required to configure consul instance. The configurations can be customized by applying changes to variables in the .env file in `vault/hashicorp/.env` file. To generate a customized consul config file, the `consul_config_gen.sh` script is created in `vault/hashicorp/scripts/consul` directory.

{% hint style="info" %}
_Note_: In order to generate both vault and consul config files, run the two scripts from the root directory of guardian: `./vault/hashicorp/scripts/consul/consul_config_gen.sh` and `./vault/hashicorp/scripts/vault/vault_config_gen.sh`.
{% endhint %}

5. **Clone Guardian Environment Variables**: Each service directory provides a `.env.template` file that must be cloned as `.env` first in order to run the application, alongside the `configs/` folder with the per-service env files (`configs/.env.<service>` and `configs/.env.<service>.<GUARDIAN_ENV>`); docker-compose additionally loads the system-wide `configs/.env.<GUARDIAN_ENV>.guardian.system` file.
6. **Make Vault Up**: In order to start Vault instance backed by Consul in docker containers, the vault and consul services must be started from the `vault/hashicorp/docker-compose.yaml` compose file. For this purpose simply run `docker-compose -f vault/hashicorp/docker-compose.yaml up -d consul vault` command from the guardian root directory.
7. **Initialize Vault**: Having started Vault instance, it must be initialized and configured.The `vault_init.sh` script in `vault/hashicorp/scripts/vault` directory is developed to execute following steps:

{% hint style="info" %}
_Note_: In order to start and configure Vault from scratch, run the following commands in order from the root directory of guardian: `cp vault/hashicorp/.env.template vault/hashicorp/.env` (then fill in its variables), `./vault/hashicorp/scripts/keygen/keygen_cfssl.sh`, `./vault/hashicorp/scripts/keygen/keystore.sh distribute`, `./vault/hashicorp/scripts/consul/consul_config_gen.sh`, `./vault/hashicorp/scripts/vault/vault_config_gen.sh`, `docker-compose -f vault/hashicorp/docker-compose.yaml up -d consul vault` and finally `./vault/hashicorp/scripts/vault/vault_init.sh`.
{% endhint %}

* **Initialize Vault**: Initializes vault operator and generates root token and unsealing keys. Root token can be used further for administration of vault. Unsealing keys must be used to unseal vault. Vault requires `secret-shares` and `secret-threshold` to generate unseal keys. `secret-shares` is the number of keys generated and `secret-threshold` is the number of keys must be used to unseal vault. These parameters are configured by `VAULT_UNSEAL_SECRET_SHARES` and `VAULT_UNSEAL_SECRET_THRESHOLD` variables inside the .env file. root token and unsealing keys are stored in `vault/hashicorp/vault/.root` file and must be removed after being generated.
* **Unseal Vault**: Having initialized the vault instance, it is still sealed and must be sealed by `secret-threshold` number of unsealing keys. The script automatically unseals the vault instance by running unseal command.
* **Enable KV V2 Secret Engine**:
* **Enable AppRole Auth Method**: Approle is an auth method for authentication of machines or apps with defined roles. Roles are defined by a set of policies which narrows the accessibility of roles to vault resources. Approle is consisting a set of workflows that provides `role_id` and `secret_id` as credentials (very similar to username and password) that must be used in authentication process to generate auth token that is authorized according to the role that is defined for the role\_id.
* **Create Policies for All guardian Service**: Each service like guardian-service has a specific access and permission to the vault resources. As an example guardian-service has access to wallets and operator key, while auth-service has access to auth secret key only. The access permissions must be defined by policies and attached to the roles that will be created for each service afterwards. A number of policy files are created and stored in the `vault/hashicorp/configs/vault/policies`. The script will automatically retrieve policy files from the directory and create policies accordingly.
* **Create roles associated with policies for all services**: Having created a set of policies, roles with necessary policies must be created. An approle config file that implies each role and its policies is created and stored in `vault/hashicorp/configs/vault/approle`. The script retrieves the `approle.json` file and creates roles with specified policies.
* **Get AppRole Credentials for all services**: Each service has a role with a set of specific policies, needs approle credentials to acquire auth token to access secrets. The credentials are fetched from vault for each role and immediately written to the env files `configs/.env.<name>` (or `configs/.env.<name>.<GUARDIAN_ENV>`) of the services. The env file paths are configured by `approle.json` file.
* **Push secrets for all services to Vault**: The initial secrets `OPERATOR_ID` and `OPERATOR_KEY` (path `keys/operator`), `JWT_PRIVATE_KEY` (path `secretkey/auth`) and `IPFS_STORAGE_API_KEY` (path `apikey/ipfs`) are stored in the vault secret manager. A template secret file is provided in `vault/hashicorp/configs/vault/secrets` and must be copied and customized into `secrets.json` in the same directory. The script in the last step will push all secrets into their specified secret path.

### AWS Secrets Manager

AWS Secrets Manager provides a secure secret manager service with lots of flexibilities that lower the burden of deploying Hashicorp Vault instance as secret manager. AWS secrets manager does not require any credentials in order to authenticate as they are accessible withing a vps network by an EC2 instance or lambda function in the same region of secrets manager. However, the EC2 instance is required to acquire permissions to access the secret resources. Permissions are defined by roles consisting a set of policies, each define a specific permission to an AWS resource.

Scripts are created to automatically execute the required steps to prepare AWS secrets manager to be utilized by guardian services.

{% hint style="info" %}
_Note_: Before running the scripts it is necessary to login into AWS service by aws cli. Besides, all AWS commands require account id, that must be configured by `AWS_ACCOUNT_ID` in .env file.
{% endhint %}

1. **Create Roles and Policies**: `aws_iam_init.sh` script in `vault/aws/scripts` directory initiates a role with a specific name configured by `GUARDIAN_SECRETS_ROLE_NAME` in .env file, creates policies that are stored in `vault/aws/configs/policies` path and attach the policy to the role.
2. **Push Secrets**: The initial secrets `OPERATOR_ID` and `OPERATOR_KEY` (path `guardian/keys/operator`), `JWT_PRIVATE_KEY` (path `guardian/secretkey/auth`) and `IPFS_STORAGE_API_KEY` (path `guardian/apikey/ipfs`) are stored in the AWS Secrets Manager. A template secret file is provided in `vault/aws/configs/secrets` and must be copied and customized into `secrets.json` in the same directory. The `push_secrets.sh` script in the `vault/aws/scripts` folder will push all secrets into their specified secret path.

### Azure Key Vault

Azure Vault provides a centralised service to manage sensitive data safe and secure. It provides three services to manage Secrets, Keys and Certificates:

* Secrets Manager: Azure Key Vault enables secure storage of secrets such as Passwords, API Keys, etc. Secrets can be easily managed, rotated, and accessed programmatically.
* Key Manager: Cryptographic keys can be generated and managed within Azure Key Vault. These keys can be used for encryption, decryption, signing, and verification purposes. Azure Key Vault supports a variety of key types and algorithms.
* Certificate Manager: Azure Key Vault allows you to store and manage SSL/TLS certificates. You can import certificates or generate new ones within the Key Vault. Key Vault can also automate the renewal and deployment of certificates.

Guardian is supporting Azure Vault Secrets Manager to handle securely the secrets, keys and wallets. At the moment Default Azure Credential is used for authenticating to Azure Key Vault that requires following steps to enable any machine to access Secrets:

1. **Create a Key Vault**: From the Azure Portal navigate to **Key Vaults**, choose a Resource Group has been created before from the list, insert a name for the Vault instance, select the region and carefully prepare other configurations and follow to the Next page.
2. Choose **Vault Access Policy** as Permission model and **Azure Virtual Machines for deployment** as Resource Access. Under Access Policies, click on **Create** and in the prompt window choose all necessary permissions required to grant to a User. For Guardian at least **Get** and **Set** of **Secrets** are required. Next find the registered User to grant access. In the last step choose a registered application if has been created in Azure Active Directory before; otherwise select Next and finalize the process.
3. Configure Networking, Add Tags and create the Vault.
4. Now in the directory of auth-service, guardian-service, policy-service and worker-service set **AZURE\_VAULT\_NAME** environment variable by the name chosen as Vault previously.\
   \\

### **Google Cloud Platform (GCP) Secrets Manager**

Google Cloud Platform (GCP) Secrets Manager is a managed service that helps you securely store and manage secrets, such as API keys, database credentials, and other sensitive information. It provides a central repository for storing secrets, with built-in security features and integration with other GCP services. It enables secure storage of secrets, secrets versioning and rotation, integration with other Google Cloud services like Cloud Run, VMs, App Engine, etc, supports Access Control, so on.

Guardian now supports GCP Secrets Manager to store its secrets. In order to access GCP Secrets Manager it is required to set the identifier of the project created in google cloud platform that the GCP Secrets Manager is supposed to reside, as GCP\_PROJECT\_ID in the .env file in the configs of auth service.

Here is the steps to create secrets manager in google cloud platform. It is assumed that the project has been created in prior.

1. From Google Cloud Platform, navigate to underlying project
2. From the Navigation Menu, select Security and then click on Secret Manager
3. In the Secret Manager page, click on Create Secret

Configure Secret manager by adding Name, Replication policy, Rotation, Expiration, etc according to security policies and click on Create Secret button

<mark style="color:red;">**NOTE:**</mark>\
<mark style="color:red;">**According to the tests of read/write operations of secrets to the GCP Secrets manager, each secret R/W operation take around 1 second which is too slow to be used constantly in the Guardian Application. The reason is, Guardian generates lots of wallets and requires to retrieve them from the Vault in order to sign transactions. The late response from GCP leads to make Guardian functioning too slowly. Consequently, it is not recommended to use GCP for constant R/W of secrets.**</mark>
