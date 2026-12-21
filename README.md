# Guardian

[![Apache 2.0 License](https://img.shields.io/hexpm/l/apa)](LICENSE) ![Build results](https://github.com/hashgraph/guardian/actions/workflows/component-tests.yml/badge.svg?branch=main) ![GitHub package.json version (branch)](https://img.shields.io/github/package-json/v/hashgraph/guardian/master/guardian-service?label=version) [![Discord chat](https://img.shields.io/discord/373889138199494658)](https://discord.com/channels/373889138199494658/898264469786988545) [![OpenSSF Best Practices](https://www.bestpractices.dev/projects/9216/badge)](https://www.bestpractices.dev/projects/9216)

## Overview

Guardian is an open-source platform for creating, managing, and issuing digital environmental assets — carbon credits, renewable energy certificates, biodiversity credits, emission and financial disclosures, certifications, climate-smart commodities, and more — using the Hedera network as the trust layer. At its core is a Policy Workflow Engine (PWE) that turns methodology requirements into a digitized Measurement, Reporting, and Verification (dMRV) workflow.

For full documentation — concepts, guides, and platform updates — visit guardian.hedera.com.

[Report a Bug](CONTRIBUTING.md#bug-reports) · [Share a Suggestion, Request a Policy or a Feature](CONTRIBUTING.md#new-policy-or-feature-requests)

This README covers what you need to run Guardian locally — quickstart, prerequisites, manual installation, and troubleshooting. For platform concepts, methodology guides, and API references, see the documentation site above.

## Quickstart

This procedure is useful for demos, quick testing, and hackathons. It will only start the minimum required services for using the main Guardian features. It will not start features like the MRV sender service, Prometheus integration, Grafana integration, etc.

> ***Note:*** the embedded local model feature requires Docker Compose 2.38 or later.

1. Ensure to have [Git](https://git-scm.com/downloads) and [Docker](https://www.docker.com/) installed on your machine.
2. Clone this repository

   ```shell
   git clone https://github.com/hashgraph/guardian.git
   cd guardian
   ```

3. Login or register on the [Hedera Developer Portal](https://portal.hedera.com/login).
4. Generate an ED25519 key pair and account.
5. Copy your AccountID (i.e, `0.0.123456...`) and the associated DER Encoded Private Key (i.e., `302e020100300506032b657004220420....`).
6. Create a local `.env` file in the root directory of your project and update it with your AccountID and private key.

   ```dotenv
   OPERATOR_ID=0.0.123456...
   OPERATOR_KEY=302e020100300506032b657004220420....
   ```

7. Start the environment with:

   ```shell
   docker compose -f docker-compose-quickstart.yml up --pull=always -d
   ```

8. Navigate to <http://localhost:3000> in your web browser.
9. If you want to stop the environment, preserving all the local data, use:

   ```shell
   docker compose -f docker-compose-quickstart.yml stop
   ```

10. If you want to destroy the environment, loosing all the local data, use:

    ```shell
    docker compose -f docker-compose-quickstart.yml down
    ```

## Getting started

To get a local copy up and running quickly, follow the steps below. Please refer to <https://guardian.hedera.com> for complete documentation.

**Note**. If you have already installed another version of Guardian, remember to **perform a backup operation before upgrading**.

## Prerequisites

### Software

1. **[Git](https://git-scm.com/downloads)** – source-control tooling
2. **[Docker](https://www.docker.com/)** – one-command build & run (recommended)
3. **[MongoDB v6](https://www.mongodb.com/)**, **[Node.js v24.15+](https://nodejs.org/en/download)**, and **[NATS 2.9.25](https://nats.io/)** – auto-provisioned when using Docker Compose
4. **[IPFS storage](https://docs.ipfs.tech/concepts/what-is-ipfs/)** (choose one):
   - Local IPFS node (e.g., **[Kubo](https://github.com/ipfs/kubo)**) – the default, auto-provisioned when using Docker Compose
   - **[Filebase account](https://filebase.com/)** – optional, S3-compatible IPFS pinning
5. **[Valkey](https://valkey.io)** – in-memory cache & message broker (auto-provisioned by the Docker stack)

When building the reference implementation, you can [manually build every component](#manual-installation) or run a single command with Docker.

### Hedera network

| Component | Testnet (default) | Mainnet (production) |
| -------------- | -------------------------------------- | -------------------------------------------------------------------------------------------------- |
| **Account** | Create via [Hedera Developer Portal](https://portal.hedera.com/register) | Create via Hedera-enabled wallet (e.g.HashPack) |
| **Key type** | ED25519 | ED25519 |
| **Network** | `testnet` | `mainnet` |

> **Fees**: Mainnet operations incur HBAR costs—fund your account before running Guardian.

#### Preparing a Mainnet Account & Keys

1. Install a Hedera-enabled wallet (e.g., [HashPack](https://www.hashpack.app/)).
2. Create a Mainnet account and note the Account ID (`0.0.x`).
3. Export the ED25519 key pair
   - *HashPack path*: Settings → Manage Accounts → Export Private Key (DER format).
4. Update your `.env`

   ```dotenv
   HEDERA_NET=mainnet
   OPERATOR_ID=0.0.123456...
   OPERATOR_KEY=302e020100300506032b657004220420....
   ```

#### Preparing a Testnet Account & Keys

1. Create a Testnet account via the [Hedera Developer Portal](https://portal.hedera.com/register).
2. Record your Account ID (0.0.x).
3. Download the ED25519 private key (ignore ECDSA)
   - Select the DER Encoded Private Key — do not choose HEX Encoded.
4. Update your `.env`

   ```dotenv
   HEDERA_NET=testnet
   OPERATOR_ID=0.0.123456...
   OPERATOR_KEY=302e020100300506032b657004220420....
   ```

## Automatic installation

### Prerequisites for automatic installation

- [Docker](https://www.docker.com)

If you build with docker [MongoDB V6](https://www.mongodb.com), [Node.js v24.15+](https://nodejs.org/en/download), [Yarn](https://yarnpkg.com/getting-started/install) and [Nats 2.9.25](https://nats.io/) will be installed and configured automatically.

### Installation

The following steps need to be executed in order to start Guardian using docker:

1. Clone the repo
2. Configure project level .env file
3. Update Hedera access variables
4. Setup IPFS
5. Build and launch with Docker
6. Browse to <http://localhost:3000>
7. For increased security remove credentials from .env file

Here the steps description follows:

#### 1. Clone the repo

   ```shell
   git clone https://github.com/hashgraph/guardian.git
   ```

#### 2. Configure project level .env file

The main configuration file that needs to be provided to the Guardian system is the .env file. Note that these files contain sensitive configuration such as keys and access credentials which are only used at the initial start of Guardian. For increased security it is recommended to disable inbound network access until after the first run of Guardian, when the credentials configuration has been removed from .env file (see p8 below).

For this example purpose let's name the Guardian platform as "develop"

```shell
   GUARDIAN_ENV="develop"
```

> ***NOTE:***  Every single service is provided in its folder with a `.env.template` file, this set of files are only needed for the case of Manual installation.

#### 3. Update Hedera access variables

Update the following files with your Hedera Mainnet or Testnet account info (see prerequisites). Please check complete steps to generate Operator_ID and Operator_Key by looking at the link: [How to Create Operator_ID and Operator_Key](https://guardian.hedera.com/getting-started/getting-started/how-to-create-operator-id-and-operator-key).
The Operator_ID and Operator_Key and HEDERA_NET are all that Guardian needs to access the Hedera Blockchain assuming a role on it. This parameters needs to be configured in a file at the path `./configs`, the file should use the following naming convention:

   `./configs/.env.\<GUARDIAN_ENV\>.guardian.system`

There will be other steps in the Demo Usage Guide that will be required for the generation of Operator\_ID and Operator\_Key. It is important to mention that the Operator_ID and Operator_Key in the `./configs/.env.<GUARDIAN_ENV>.guardian.system` will be used to generate demo accounts.

The parameter `HEDERA_NET` may assume the following values: `mainnet`, `testnet`, `previewnet`, `localnode`. choose the right value depending on your target Hedera network on which the `OPERATOR_ID` has been defined.

   As examples:

   following the previous example, the file to configure should be named: `./configs/.env.develop.guardian.system`, this file is already provided in the folder as an example, only update the variables OPERATOR_ID, OPERATOR_KEY and HEDERA_NET.

   ```text
   OPERATOR_ID="..."
   OPERATOR_KEY="..."
   HEDERA_NET="..."
   ```

Starting from Multi-environment release (2.13.0) it has been introduced a new parameter `PREUSED_HEDERA_NET`.
Multienvironemnt is a breaking change and the configuration of this parameter intend to smooth the upgrading.
`PREUSED_HEDERA_NET` configuration depends on the installation context.

- If the installation is a completely new one just remove the parameter and feel free to jump to the next paragraph.
- if you are upgrading from a release after the Multi-environment (>= to 2.13.0) do not change the state of this parameter (so if you removed the parameter in some previous installation do not introduce it).
- if the installation is an upgrading from a release previous of the Multi-environment (<= to 2.13.0) to a following one you need to configure the `PREUSED_HEDERA_NET`. After that the parameter will last in the configuration unchanged.

##### 3.1. PREUSED_HEDERA_NET configuration

The `PREUSED_HEDERA_NET` parameter is intended to hold the target Hedera network that the system already started to notarize data to. PREUSED\_HEDERA\_NET is the reference to the HEDERA_NET that was in use before the upgrade.
To let the Multi-environment transition happen in a transparent way the `GUARDIAN_ENV` parameter in the `.env` file has to be configured as empty while  the `PREUSED_HEDERA_NET` has to be set with the same value configured in the `HEDERA_NET` parameter in the previous configuration file.

`PREUSED_HEDERA_NET` never needs to be changed after the first initialization. On the contrary it will be possible to change `HEDERA_NET` to dials with all the Hedera different networks.

- As first Example:

   in case of the upgrading from a release minor then 2.13.0 to a bigger one and keep using the same HEDERA_NET="Mainnet"(as example)

   configure the name the Guardian platform as empty in the `.env` file

   ```shell
      GUARDIAN_ENV=""
   ```

   In this case the configuration is stored in the file named: `./configs/.env..guardian.system`, and is already provided in the folder as an example, updating the variables OPERATOR_ID and OPERATOR_KEY.

   ```text
   OPERATOR_ID="..."
   OPERATOR_KEY="..."
   ```

   PREUSED_HEDERA_NET is the reference to your previous HEDERA_NET configuration then you should set its value to match your previous HEDERA_NET configuration.

   ```text
   HEDERA_NET="mainnet"
   PREUSED_HEDERA_NET="mainnet"
   ```

   because you are keeping on using HEDERA_NET as it was pointing to the "mainnet" in the previous installation too.

- As a second example: to test the new release change the HEDERA_NET to "testnet". This is the complete configuration:

   Set the name of the Guardian platform to whatever description name in the `.env` file

   ```shell
      GUARDIAN_ENV="testupgrading"
   ```

   In this case the configuration is stored in the file named: `./configs/.env.testupgrading.guardian.system` again update the variables OPERATOR_ID and OPERATOR_KEY using your testnet account.

   ```text
   OPERATOR_ID="..."
   OPERATOR_KEY="..."
   ```

   set the HEDERA_NET="testnet" and set the PREUSED_HEDERA_NET to refer to the mainnet as you wish that Mainet data remains unchanged.

   ```text
   HEDERA_NET="testnet"
   PREUSED_HEDERA_NET="mainnet"
   ```

   This configuration allows you to leave untouched all the data referring to Mainnet in the Database while testing on Testnet. Refer to Guardian
   [documentation](https://guardian.hedera.com/guardian/readme/environments/multi-session-consistency-according-to-environment) for more details.

> ***NOTE 1:*** You can use the Schema Topic ID (`INITIALIZATION_TOPIC_ID`) already present in the configuration files, or you can specify your own.
>
> ***NOTE 2:***  for any other GUARDIAN\_ENV name of your choice just copy and paste the file `./configs/.env.template.guardian.system` and rename as `./configs/.env.<choosen name>.guardian.system`

##### 3.2. Setting up JWT keys in /.env file

To start of auth-service it is necessary to fill in `JWT_PRIVATE_KEY` and `JWT_PUBLIC_KEY`, which are (minimum) 2048-bit RSA key pair. You can generate it in any convenient way, for example, using [this service](https://travistidwell.com/jsencrypt/demo/).

##### 3.3. Setting up JWT keys for each service in the .env file

To start all services, you need to create a (minimum) 2048-bit RSA key pair for each service. You can generate a key pair in any convenient way—for example, using [the online tool](https://mkjwk.org/) with the following settings:

- key size: 2048
- key use: signature
- algorithm: RS256: RSA
- key ID: sha256
- show: yes

For each service, you must add its secret key `SERVICE_JWT_SECRET_KEY` and a list of all public keys from every service:

- `SERVICE_JWT_PUBLIC_KEY_WORKER_SERVICE`
- `SERVICE_JWT_PUBLIC_KEY_TOPIC_LISTENER_SERVICE`
- `SERVICE_JWT_PUBLIC_KEY_QUEUE_SERVICE`
- `SERVICE_JWT_PUBLIC_KEY_POLICY_SERVICE`
- `SERVICE_JWT_PUBLIC_KEY_NOTIFICATION_SERVICE`
- `SERVICE_JWT_PUBLIC_KEY_LOGGER_SERVICE`
- `SERVICE_JWT_PUBLIC_KEY_GUARDIAN_SERVICE`
- `SERVICE_JWT_PUBLIC_KEY_AUTH_SERVICE`
- `SERVICE_JWT_PUBLIC_KEY_API_GATEWAY_SERVICE`
- `SERVICE_JWT_PUBLIC_KEY_AI_SERVICE`
- `SERVICE_JWT_PUBLIC_KEY_ANALYTICS_SERVICE`

Alternatively, you can create a single key pair and, instead of adding the public keys for each individual service, you can add `SERVICE_JWT_SECRET_KEY_ALL` and `SERVICE_JWT_PUBLIC_KEY_ALL` to use the same keys for all services. However, it is recommended to generate a separate key pair for each service.

#### 4. Now, we have these options to setup IPFS storage

- Local IPFS node (default)
- Filebase bucket (optional)

##### 4.1 Setting up Local IPFS node (default)

- With Docker Compose, the local node runs as the `ipfs-node` service and the configuration files already point to it, so nothing needs to be installed. Without Docker Compose, install and configure an IPFS node (e.g., [Kubo](https://github.com/ipfs/kubo))
- The IPFS local node is configured by the variables in the file `./configs/.env.<environment>.guardian.system`:

   ```text
   IPFS_NODE_ADDRESS="..." # Default IPFS_NODE_ADDRESS="http://ipfs-node:5001"
   IPFS_PUBLIC_GATEWAY='...' # Default IPFS_PUBLIC_GATEWAY='http://ipfs-node:8080/ipfs/{cid}'
   IPFS_PROVIDER="local"
   ```

##### 4.2 Setting up IPFS Filebase Bucket (optional)

To upload to Filebase instead of the local node, set the following variables in the file *`./configs/.env.<environment>.guardian.system`*

   ```text
   IPFS_STORAGE_API_KEY="Generated Filebase Bucket Token"
   IPFS_PROVIDER="filebase"
   ```

Create a new "bucket" on Filebase since we utilize the **IPFS Pinning Service API Endpoint** service. The **token**
generated for a bucket corresponds to the **IPFS_STORAGE_API_KEY** environment variable within the guardian's
configuration.

For detailed setup instructions, refer to the
official <https://docs.filebase.com/api-documentation/ipfs-pinning-service-api>.

#### 5. Setting up the LLM used by AI Search and Glossary AI

AI Search (`/api/v1/ai-suggestions/ask`) and Glossary AI property suggestions (`/api/v1/ai-suggestions/schema-properties`) need an LLM. Guided Search is plain database filtering and does not use one. Configure the model in the `./configs/.env*` files, either against OpenAI or against any local OpenAI-compatible server (LM Studio, Ollama, vLLM, ...):

```shell
# OpenAI (default)
OPENAI_API_KEY="..."
GPT_VERSION="gpt-5-nano"

# ...or a local / self-hosted LLM: no API key required
#OPENAI_API_KEY="..."
GPT_VERSION="google/gemma-4-12b-qat"
OPENAI_API_BASE="http://host.docker.internal:1234/v1"
```

`GPT_VERSION` defaults to `gpt-5-nano`. `OPENAI_API_KEY` is only required to talk to OpenAI itself: when it is unset the ai-service still starts (it sends a placeholder key, which local servers ignore) instead of failing at startup. The `models:` entry of `docker-compose-quickstart-build.yml` runs a local model runner and injects `LLM_MODEL` and `LLM_URL`, which take precedence over `GPT_VERSION` and `OPENAI_API_BASE` for the chat model. The AI Search vector index is embedded with `OpenAIEmbeddings`, which reads `OPENAI_API_KEY` and the OpenAI SDK's own `OPENAI_BASE_URL`.

Glossary AI is off by default and has its own switches:

```shell
ENABLE_GLOSSARY_AI='true'        # enables /api/v1/ai-suggestions/schema-properties (default 'false')
GLOSSARY_AI_TIMEOUT_MS='300000'  # budget for one suggestion request, enforced by both api-gateway and ai-service
```

#### 6. Build and launch with Docker

The following list outlines various Docker Compose configurations for different purposes. Choose the one that best suits your needs.

| Configuration | Description | Command to Run |
| --------------- | ------------- | ---------------- |
| Guardian (Quickstart) | Guardian using minimal number of services with pre-built images | `docker compose -f docker-compose-quickstart.yml up -d --pull always` |
| Guardian (Quickstart Build) | Guardian quickstart building services from source code, including `ai-service` and its local LLM | `docker compose -f docker-compose-quickstart-build.yml up -d --build` |
| Guardian (Demo Mode) | Guardian demo using pre-built images | `docker compose up -d --build --pull always` |
| Guardian Build (Demo Mode) | Guardian demo building services from source code | `docker compose -f docker-compose-build.yml up -d --build` |
| Production Guardian | Guardian using pre-built images, no demo mode | `docker compose -f docker-compose-production.yml up -d --build --pull always` |
| Production Guardian Build | Guardian building services from source code, no demo mode | `docker compose -f docker-compose-production-build.yml up -d --build` |
| Indexer | Indexer using pre-built images | `docker compose -f docker-compose-indexer.yml up -d --build --pull always` |
| Indexer Build | Indexer building services from source code | `docker compose -f docker-compose-indexer-build.yml up -d --build` |
| Analytics Service | Analytics Service using pre-built images | `docker compose -f docker-compose-analytics.yml up -d --build --pull always` |
| Analytics Service Build | Analytics Service building services from source code | `docker compose -f docker-compose-analytics-build.yml up -d --build` |
| Override CA certificates bundle | Helper file to override CA certificates bundle (i.e., for machine running behind MITM proxies like ZScaler) | `CA_CERTIFICATES=~/zscaler-combined-ca.pem docker compose -f docker-compose-quickstart.yml -f docker-compose.ca-certificates.yml up -d --pull always` |

To proceed:

1. Choose the configuration that matches your requirements.
2. Open a terminal in the project root folder.
3. Run the corresponding command from the "Command to Run" column.

For example, to run the standard Guardian in demo mode:

```shell
docker compose up -d --build --pull always
```

This will start the containers in detached mode (-d) and build them if necessary.

> ***NOTE 1:*** Configurations with "Build" in their name compile the application from source code, which may take longer but allows for customization.
>
> ***NOTE 2:*** Production configurations do not include demo features and will not contain any debug information.
>
> ***NOTE 3:*** From the end of June 2023 Compose V1 won’t be supported anymore and will be removed from all Docker Desktop versions. Make sure you use Docker Compose V2 (comes with Docker Desktop > 3.6.0) as at <https://docs.docker.com/compose/install/>
>
> ***NOTE 4:*** The Quickstart configurations contain a (commented) top-level `models:` block definition (a local LLM used by `ai-service`). Make sure your Docker Compose supports it before uncommenting it; without that support the model runner part is not available and the ai-service will have no LLM to talk to.

#### 7. Browse to <http://localhost:3000> and complete the setup

For other examples go to:

- [Deploying Guardian using a specific environment( DEVELOP)](https://guardian.hedera.com/guardian/readme/getting-started/installation/building-from-source-and-run-using-docker/deploying-guardian-using-a-specific-environment-develop)
- [Steps to deploy Guardian using a specific Environment ( QA)](https://guardian.hedera.com/guardian/readme/getting-started/installation/building-from-source-and-run-using-docker/deploying-guardian-using-a-specific-environment-qa)
- [Steps to deploy Guardian using default Environment](https://guardian.hedera.com/guardian/readme/getting-started/installation/building-from-source-and-run-using-docker/deploying-guardian-using-default-environment)

#### 8. For increased security remove credentials from .env file and enable network access

On first state the credentials from .env file are copied into the secure storage as configured (e.g. Vault). After that Guardian does not use any credentials stored in the .env file, thus they should be removed for security reasons.

## Manual installation

If you want to manually build every component with debug information, then build and run the services and packages in the following sequence: Interfaces, Common, Hedera, Logger Helper, Message Broker, Logger Service, Auth Service, IPFS, Guardian Service, UI Service, and lastly, the MRV Sender Service. See below for commands.

### Prerequisites for manual installation

- [MongoDB V6](https://www.mongodb.com)
- [Node.js v24.15+](https://nodejs.org/en/download)
- [Yarn](https://yarnpkg.com/getting-started/install)
- [Nats 2.9.25](https://nats.io/)
- [Valkey](https://valkey.io)
- [Seq 2025.2 - optional for logging](https://datalust.co/seq)

### Build and start each component

Install, configure and start all the prerequisites, then build and start each component.

#### Services Configuration

- For each of the services create the file `./<service_name>/.env` to do this copy, paste and rename  the file `./<service_name>/.env.template`. For example, in `./guardian-service/.env`:

   ```text
   GUARDIAN_ENV="develop"
   ```

   If need to configure OVERRIDE uncomment the variable in file `./guardian-service/.env`:

   ```text
   OVERRIDE="false"
   ```

   Not every service ships a `.env.template` — `ai-service`, `mrv-sender` and `web-proxy` have none. For `ai-service` this step can be skipped: it reads `./ai-service/configs/.env.ai-service` by default. To run it against another environment, copy `./ai-service/configs/.env.ai-service.template` to `./ai-service/configs/.env.ai-service.<GUARDIAN_ENV>` and export `GUARDIAN_ENV` (in `./ai-service/.env` or in the shell).

- Configure the file `./<service_name>/configs/.env.<service>.<GUARDIAN_ENV>` file: to do this copy, paste and rename the file  `./<service_name>/configs/.env.<service>.template`

   following previous example:

   in `./guardian-service/configs/.env.guardian.develop`:

   ```text
   OPERATOR_ID="..."
   OPERATOR_KEY="..."
   ```

- Configure the LLM used by AI Search and Glossary AI (see [step 5](#5-setting-up-the-llm-used-by-ai-search-and-glossary-ai)). For a manual run the ai-service reads `./ai-service/configs/.env*`:

   ```text
   OPENAI_API_KEY="..."                          # only needed to talk to OpenAI
   GPT_VERSION="gpt-5-nano"                      # model name
   #OPENAI_API_BASE="http://localhost:1234/v1"   # local OpenAI-compatible server
   ```

> ***NOTE:*** Once you start each service, please wait for the initialization process to be completed.**

#### 1. Clone the repo and install dependencies

Yarn:

```shell
git clone https://github.com/hashgraph/guardian.git
cd guardian
yarn
```

Npm:

```shell
git clone https://github.com/hashgraph/guardian.git
cd guardian
npm install
```

#### 2. From the **interfaces** folder

Yarn:

```shell
yarn workspace @guardian/interfaces run build
```

Npm:

```shell
npm --workspace=@guardian/interfaces run build
```

#### 3. From the **common** folder

Yarn:

```shell
yarn workspace @guardian/common run build
```

Npm:

```shell
npm --workspace=@guardian/common run build
```

#### 4. From the **hedera** folder

Yarn:

```shell
yarn workspace @guardian/hedera run build
```

Npm:

```shell
npm --workspace=@guardian/hedera run build
```

#### 5. From the **logger-service** folder

Configure the service as previously described. Do not need special configuration variables.

Yarn:

```shell
yarn workspace logger-service run build
yarn workspace logger-service start
```

Npm:

```shell
npm --workspace=logger-service run build
npm --workspace=logger-service start
```

#### 6. From the **auth-service** folder

Configure the service as previously described. Do not need special configuration variables.

Yarn:

```shell
yarn workspace auth-service run build
yarn workspace auth-service start
```

Npm:

```shell
npm --workspace=auth-service run build
npm --workspace=auth-service start
```

#### 7. From the **policy-service** folder

Configure the service as previously described. Do not need special configuration variables.

Yarn:

```shell
yarn workspace policy-service run build
yarn workspace policy-service start
```

Npm:

```shell
npm --workspace=policy-service run build
npm --workspace=policy-service start
```

#### 8. Build and start the **worker-service** service

Configure the service as previously described. Update **IPFS_STORAGE_API_KEY** value in `./worker-service/configs/.env.worker` file.

Yarn:

```shell
yarn workspace worker-service run build
yarn workspace worker-service start
```

Npm:

```shell
npm --workspace=worker-service run build
npm --workspace=worker-service start
```

#### 9. Build and start the **notification-service** service

Configure the service as previously described. Update **OPERATOR_ID** and **OPERATOR_KEY** values in `./notification-service/configs/.env.worker` file as in the example above. It has no HTTP port: it runs as a message-broker microservice only.

Yarn:

```shell
yarn workspace notification-service run build
yarn workspace notification-service start
```

Npm:

```shell
npm --workspace=notification-service run build
npm --workspace=notification-service start
```

#### 10. Build and start the **guardian-service** service

Configure the service as previously described. Update **OPERATOR_ID** and **OPERATOR_KEY** values in `./guardian-service/configs/.env.worker` file as in the example above. It has no HTTP port: it runs as a message-broker microservice only.

Yarn:

```shell
yarn workspace guardian-service run build
yarn workspace guardian-service start
```

Npm:

```shell
npm --workspace=guardian-service run build
npm --workspace=guardian-service start
```

#### 11. From the **api-gateway** folder

Configure the service as previously described (it reads `./configs/.env.gateway` or `./configs/.env.gateway.<GUARDIAN_ENV>`). The service will start on <http://localhost:3002> by default. The Glossary AI endpoints are opt-in: set `ENABLE_GLOSSARY_AI='true'` — and, if needed, `GLOSSARY_AI_TIMEOUT_MS` (milliseconds, default `300000`) — in `./api-gateway/.env` or in `./api-gateway/configs/.env.gateway*`. When you run with Docker Compose both variables are read from the shared `./configs/.env*` file instead, and `ENABLE_GLOSSARY_AI` defaults to `'false'` (the quickstart environment sets it to `'true'`).

Yarn:

```shell
yarn workspace api-gateway run build
yarn workspace api-gateway start
```

Npm:

```shell
npm --workspace=api-gateway run build
npm --workspace=api-gateway start
```

#### 12. From the **mrv-sender** folder

Configure the service as previously described. Do not need special configuration variables. The service will start on <http://localhost:3005> by default.

```shell
npm install
npm run build
npm start
```

#### 13. From the **ai-service** folder

Configure the service as previously described: it reads `./configs/.env.ai-service` (or `./configs/.env.ai-service.<GUARDIAN_ENV>` when `GUARDIAN_ENV` is set). It has no HTTP port — it only answers requests coming from the api-gateway over the message broker — but it does need an LLM: set `OPENAI_API_KEY` for OpenAI, or `GPT_VERSION` and `OPENAI_API_BASE` for a local server (see [step 5](#5-setting-up-the-llm-used-by-ai-search-and-glossary-ai)).

Yarn:

```shell
yarn workspace ai-service run build
yarn workspace ai-service start
```

Npm:

```shell
npm --workspace=ai-service run build
npm --workspace=ai-service start
```

#### 14. From the **frontend** folder

The service will start on <http://localhost:4200> by default.

```shell
npm install
npm run build
npm start
```

### Configuring a Hedera local network

- Provision a single-node local network with [Solo](https://solo.hiero.org), which supersedes the
  deprecated `hashgraph/hedera-local-node`. Guardian needs a consensus node and a mirror node; the
  explorer, the JSON-RPC relay and the block node are not used.
- Configure `./configs/.env.localnode.guardian.system` (already provided as an example) accordingly:

  ```shell
  HEDERA_NET="localnode"
  PREUSED_HEDERA_NET="localnode"
  LOCALNODE_ADDRESS="11.11.11.11"
  LOCALNODE_PROTOCOL="http"
  OPERATOR_ID=""
  OPERATOR_KEY=""
  INITIALIZATION_TOPIC_ID=""
  ```

  and start the stack with `GUARDIAN_ENV=localnode docker compose up`.

Note:

- Set `LOCALNODE_ADDRESS` to the address of your local node instance, as reachable from the Guardian services. The value above is given as an example; from inside a container it has to be `host.docker.internal`, not `127.0.0.1`.
- Set `HEDERA_NET` to `localnode`. If not specified, the default value is `testnet`. Any other spelling (`local-node`, for instance) makes the services fail at startup.
- Configure `OPERATOR_ID` and `OPERATOR_KEY` accordingly with your local node configuration.
- Leave `INITIALIZATION_TOPIC_ID` empty, as the topic will be created automatically.
- Set `LOCALNODE_PROTOCOL` to `http` or `https` accordingly with your local node configuration (it uses HTTP by default).
- The retire/wipe contract File IDs are testnet-specific and have to be regenerated on a local network. See [Running against a local Hiero network](./e2e-tests/README.md#running-against-a-local-hiero-network), which also covers the exact Solo commands and the port forwards Guardian's `localnode` support requires.

### Configuring Hashicorp Vault

1. Configure .env/.env.docker files in the auth-service folder

   ```text
   VAULT_PROVIDER = "hashicorp"
   ```

   Note: `VAULT_PROVIDER` can be set to "database" or "hashicorp" to select Database instance or a hashicorp vault instance correspondingly.

   If the `VAULT_PROVIDER` value is set to "hashicorp" the following 3 parameters should be configured in the auth-service folder.

   - `HASHICORP_ADDRESS`: <http://localhost:8200> for using local vault. For remote vault, we need to use the value from the configuration settings of    Hashicorp vault service.
   - `HASHICORP_TOKEN`: the token from the Hashicorp vault.
   - `HASHICORP_WORKSPACE`: this is only needed when we are using cloud vault for Hashicorp. Default value is "admin".

2. Hashicorp should be configured with the created Key-Value storage, named `secret` by default, with the `settingKey=<value>` records for the following keys: `OPERATOR_ID`, `OPERATOR_KEY`, `IPFS_STORAGE_API_KEY`.

   Note: These records in the vault will be created automatically if there are environment variables with the matching names.

**How to import existing user keys from DB into the vault:**

During Guardian services initialization, we need to set the following configuration settings in **auth-service** folder:

```text
IMPORT_KEYS_FROM_DB = 1
VAULT_PROVIDER = "hashicorp"
```

### Local development using Docker

1. Create .env file at the root level and update all variable requires for docker

   ```shell
   cp .env.example .env
   ```

2. Start local development using docker compose

   ```shell
   docker compose -f docker-compose-build.yml up --build
   ```

3. Access local development using <http://localhost:3000> or <http://localhost:4200>

### Running with HTTPS (required for GitBook widget)

The GitBook assistant widget requires HTTPS to function properly. There are two ways to run the project with HTTPS:

#### Option A: Docker with HTTPS

1. Install [mkcert](https://github.com/FiloSottile/mkcert):

   **Linux (Ubuntu / Debian):** Open a terminal and run:

   ```shell
   sudo apt install libnss3-tools
   sudo apt install mkcert
   ```

   **macOS:** Open a terminal and run:

   ```shell
   brew install mkcert
   ```

   **Windows:**

   Open **Command Prompt (cmd)** and run:

   ```shell
   choco install mkcert
   ```

   Alternatively, using Scoop:

   ```shell
   scoop bucket add extras
   scoop install mkcert
   ```

   > **Note:** If the commands do not work as Administrator, try running them without Administrator privileges.

2. Generate trusted local certificates:

   **Windows:** Open **PowerShell**, navigate to the project root directory and run:

   ```shell
   mkcert -install
   cd certs
   mkcert localhost 127.0.0.1 ::1
   ```

   > **Note:** If the commands do not work as Administrator, try running them without Administrator privileges.

   **Linux / macOS:** Run from the project root directory:

   ```shell
   mkcert -install
   cd certs
   mkcert localhost 127.0.0.1 ::1
   ```

3. **Important:** Before starting with HTTPS, it is recommended to clean up existing Guardian Docker containers, images, and volumes to avoid conflicts:

   ```shell
   docker compose down -v --rmi all
   ```

   This will stop and remove all Guardian containers, their images, and associated volumes. Other Docker projects on your machine will not be affected.

4. Start with the SSL overlay by adding `-f docker-compose.ssl.yml` to any of the Docker Compose configurations:

   ```shell
   # Demo mode with pre-built images
   docker compose -f docker-compose.yml -f docker-compose.ssl.yml up -d --build --pull always

   # Build from source (demo mode)
   docker compose -f docker-compose-build.yml -f docker-compose.ssl.yml up -d --build

   # Production with pre-built images
   docker compose -f docker-compose-production.yml -f docker-compose.ssl.yml up -d --build --pull always

   # Quickstart
   docker compose -f docker-compose-quickstart.yml -f docker-compose.ssl.yml up -d --pull always
   ```

5. Access the application at <https://localhost/>

#### Troubleshooting certificate permission issues

If Docker containers cannot read the certificate files, you may encounter SSL errors on startup. To fix this, grant read permissions to the certificate files:

**Linux / macOS:**

```shell
chmod 644 certs/localhost+2.pem certs/localhost+2-key.pem
```

**Windows (PowerShell as Administrator):**

```powershell
icacls certs\localhost+2.pem /grant Everyone:R
icacls certs\localhost+2-key.pem /grant Everyone:R
```

#### Option B: Local frontend with HTTPS (without Docker)

1. Start all backend services as usual.
2. Start the frontend with SSL enabled:

   ```shell
   cd frontend
   npm run start:ssl
   ```

3. Access the application at <https://localhost:4200>

## Troubleshoot

### Delete all the containers

```shell
docker builder prune --all
```

### Build with clean cache

```shell
docker compose build --no-cache
```

## Tests

Each service and shared package (`interfaces`, `common`, `guardian-service`, `policy-service`, `api-gateway`, `auth-service`, `worker-service`, `queue-service`, …) has mocha unit tests in its `tests/` folder. Most of them import the compiled output, so build the package first:

```shell
cd guardian-service
npx tsc -p .
npm run test         # writes a JUnit report to ../test_results/; `npm run test:local` prints the results instead
```

`guardian-service` also has stability tests (certain transactions are executed 10 times each): `npm run test:stability`.

The frontend unit specs run with Vitest in headless Chromium: `npx playwright install chromium` once, then `npx ng test --watch=false` from `frontend`.

The end-to-end suites (API, policy and UI, with Cypress against a local Hiero network) are described in [e2e-tests/README.md](./e2e-tests/README.md); `npm run test:everything` from `e2e-tests` runs the linter, the helper-script tests, the frontend unit specs and the Cypress suite in one go. How to add a test for a change is in [AGENTS.md](./AGENTS.md).

## Additional documentation

Please refer to <https://guardian.hedera.com/> for complete documentation about the following topics:

- Swagger API
- Postman Collection
- Demo Usage guide
- Contribute a New Policy
- Reference Implementation
- Technologies Built on
- Roadmap
- Changelog
- Contributing
- License
- Security

## Contact information

For any questions, please reach out to the Hashgraph team at:

* Website: [https://hashgraph.com](https://hashgraph.com)
* Email: [guardian@hashgraph.com](mailto:guardian@hashgraph.com)

([back to top](#guardian))

## License

Apache 2.0. See the [LICENSE](LICENSE) file for details.
