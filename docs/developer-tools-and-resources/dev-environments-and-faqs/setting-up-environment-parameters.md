---
tags:
  - flagged-for-rewrite
---

# How to setup environment parameters?

{% hint style="warning" %}
**Reference only:** This article is flagged for rewriting and is provided for reference only.

For definitive configuration details, see the [Guardian repository README](https://github.com/hashgraph/guardian/blob/main/README.md). Send feedback to [guardian-feedback@hashgraph.com](mailto:guardian-feedback@hashgraph.com) or [open a pull request](https://github.com/hashgraph/guardian).
{% endhint %}

### `.env / .env.docker` parameters in `guardian-service`

<table><thead><tr><th width="379.1653645833333">Parameter</th><th width="271.2734375">Purpose</th><th>Example</th></tr></thead><tbody><tr><td>MQ_ADDRESS</td><td>Web Socket Address</td><td>localhost</td></tr><tr><td>SERVICE_CHANNEL</td><td>Version of the Guardian</td><td>guardian.1</td></tr><tr><td>DB_HOST</td><td>Hostname of the Database</td><td>localhost</td></tr><tr><td>DB_DATABASE</td><td>Database Name</td><td>guardian_db</td></tr><tr><td>INITIAL_BALANCE</td><td>Initial Balance Value</td><td>500</td></tr><tr><td>INITIAL_<em>STANDARD_REGISTRY_BALANCE</em></td><td>Setting Initial Standard Registry Balance</td><td>500</td></tr><tr><td>OPERATOR_ID</td><td>The ID of the operation</td><td>-</td></tr><tr><td>OPERATOR_KEY</td><td>Private key of the operator</td><td>-</td></tr><tr><td>LOCALNODE_ADDRESS</td><td>The address of the localnode server. This can be its IP address or a domain name</td><td>1.1.1.1</td></tr><tr><td>LOCALNODE_PROTOCOL</td><td>Communication protocol for interactions with the local node, can be http or https.</td><td>http/https</td></tr><tr><td>HEDERA_NET</td><td>Type of the Hedera node to transact with</td><td>testnet, localnode, mainnet</td></tr><tr><td>INITIALIZATION_<em>TOPIC_ID</em></td><td>The ID of the initialization topic.</td><td>0.0.1960</td></tr><tr><td>MESSAGE_LANG</td><td>Language of the message text of all messages</td><td>en-US</td></tr><tr><td>LOG_LEVEL</td><td>Level of the Logs: <code>debug</code>, <code>info</code>, <code>warn</code> or <code>error</code>. Any other value falls back to <code>info</code></td><td>info</td></tr><tr><td>SEND_KEYS_TO_VAULT</td><td>Checked if keys to be sent to vault</td><td>True/False</td></tr><tr><td>MULTI_POLICY_SCHEDULER</td><td>to set custom cron mask (timer mask) for sync job</td><td>0 0 * * *</td></tr><tr><td>MQ_MESSAGE_CHUNK</td><td>To set up the message chunk size</td><td>500000</td></tr><tr><td>OVERRIDE_HEDERA_CONSENSUS_NODES</td><td>Define hedera nodes to execute and pay transaction fee</td><td>0.testnet.hedera.com:50211":"0.0.3</td></tr><tr><td>OVERRIDE_HEDERA_MIRROR_NODES</td><td>Define hedera mirror nodes</td><td>testnet.mirrornode.hedera.com:443"</td></tr><tr><td>MAP_API_KEY</td><td>Defines api to integrate Map schema type</td><td>ALZ_X.....</td></tr><tr><td>DOCUMENT_CACHE_FIELD_LIMIT</td><td>Defines document field symbols limit for caching.</td><td>500</td></tr><tr><td>BATCH_NFT_MINT_SIZE</td><td>Defines size of batch of mint NFT transaction</td><td>10</td></tr><tr><td>DIRECT_MESSAGE_PORT</td><td>Port for direct messages (if not set generate random port)</td><td>300</td></tr><tr><td>DIRECT_MESSAGE_HOST</td><td>Host for direct messages (if not set get hostname)</td><td>localhost</td></tr><tr><td>DIRECT_MESSAGE_PROTOCOL</td><td>Protocol https or http (http by default, https need additional server like nginx)</td><td>http</td></tr><tr><td>MQ_MAX_PAYLOAD</td><td>Max message size for send via message-broker (otherwise create direct message) if not set always send messages using message broker</td><td>35</td></tr><tr><td>RETIRE_CONTRACT_FILE_ID</td><td>Contract file ID for Retirement</td><td>0.0.4860665</td></tr><tr><td>WIPE_CONTRACT_FILE_ID</td><td>Contract file ID for wiping</td><td>0.0.4726865</td></tr><tr><td>DOCUMENTS_HANDLING_CHUNK_SIZE</td><td>To set chunk size for delete or create a lot of data (value will affect speed performance communication with DB), default is 500.</td><td>500</td></tr><tr><td>ALLOWED_PROTOCOLS="https"</td><td>This variable defines the list of allowed protocols that can be used in outbound HTTP requests made by the httpRequestBlock.</td><td>https</td></tr><tr><td>BLOCK_PRIVATE_IP</td><td>This variable controls whether the httpRequestBlock should reject outbound requests to private or sensitive IP address ranges.</td><td>True/False</td></tr><tr><td>OVERRIDE_HEDERA_MIRROR_NODES_BASE_API</td><td>This is automatically appended to every URL listed in <code>OVERRIDE_HEDERA_MIRROR_NODES</code></td><td>/api/v1</td></tr><tr><td>OVERRIDE_NETWORK_CONFIGURATION</td><td>Controls whether the <code>OVERRIDE_*</code> variables are applied at all.</td><td>True: apply override variables<br>False: ignore override variables and use default configuration</td></tr><tr><td>MIGRATION_HEARDBEAT_RUN_STALE_TIMEOUT</td><td>Defines how long a run can stay running without heartbeat updates before it is treated as stale</td><td>10</td></tr><tr><td>MIGRATION_WRITE_BATCH_SIZE</td><td>Database write batch size — number of items processed per batch.</td><td>50</td></tr><tr><td>POLICY_DISCONTINUED_IDLE_MS</td><td>Read by policy-service; set it in the shared <code>configs/.env.&#x3C;GUARDIAN_ENV>.guardian.system</code> file. Idle time in milliseconds after which the process of a discontinued policy stops itself. Discontinued policies are stopped when they are discontinued and at every guardian-service start, and start again on the next request to them. Default is 900000 (15 minutes).</td><td>900000</td></tr><tr><td>REMOTE_ACTIONS_EXPIRATION_DAYS</td><td>Read by policy-service; set it in the shared <code>configs/.env.&#x3C;GUARDIAN_ENV>.guardian.system</code> file. Days a request or action of a remote policy may wait for a response before it fails; decimals are accepted. <code>0</code> disables the expiry; an empty, negative or non-numeric value falls back to the default. Default is 7.</td><td>7</td></tr></tbody></table>

{% hint style="info" %}
**Important Note:**

1. Values from .env file need to be set up only on first start (when db or vault are empty). Then later if you want it to be changed, you can change it through Settings from admin Panel or through API.
2. Now we have upgraded DB\_HOST (in guardian and indexer), DB\_LOGGER\_HOST (in guardian) settings and now it allows to set up Mongo Atlas connection string like mongodb+srv://.... which means that if you are explicitly setting up protocol it will be automatically applied OR if your using only host and port, it will automatically add mongodb:// (backward compatibility). You can also add standard MongoDB options to the connection string, for example: `mongodb://localhost:27017/?authSource=admin&replicaSet=rs0&tls=true&retryWrites=true`
3. ALLOWED\_PROTOCOLS:

By default, only the https protocol is allowed:\
ALLOWED\_PROTOCOLS="https"

To allow multiple protocols, add them as a comma-separated list. For example:\
ALLOWED\_PROTOCOLS="https,http"

If a user attempts to use a protocol that is not explicitly listed, the request will be blocked during policy validation.

4. BLOCK\_PRIVATE\_IP:

By default, this value is set to "false", under the assumption that Guardian is not operating in an environment where internal services are exposed over https and accessible via external requests.

BLOCK\_PRIVATE\_IP="false"

To enforce strict protection and block all requests to private or loopback IP addresses, set the variable to:

BLOCK\_PRIVATE\_IP="true"
{% endhint %}

### `.env / .env.docker` Parameters in `api-gateway`

| Parameter                 | Purpose                                                                                                                             | Example                   |
| ------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- | ------------------------- |
| MQ\_ADDRESS               | Web Socket Address                                                                                                                  | message-broker            |
| SERVICE\_CHANNEL          | Channel of the service                                                                                                              | api-gateway               |
| MRV\_ADDRESS              | MRV Address location                                                                                                                | http://message-broker/mrv |
| MQ\_MESSAGE\_CHUNK        | To set up the message chunk size                                                                                                    | 500000                    |
| RAW\_REQUEST\_LIMIT       | Define request limit                                                                                                                | 1 gb                      |
| JSON\_REQUEST\_LIMIT      | Define limit for body in Json format                                                                                                | 1 gb                      |
| DIRECT\_MESSAGE\_PORT     | Port for direct messages (if not set generate random port)                                                                          | 300                       |
| DIRECT\_MESSAGE\_HOST     | Host for direct messages (if not set get hostname)                                                                                  | localhost                 |
| DIRECT\_MESSAGE\_PROTOCOL | Protocol https or http (http by default, https need additional server like nginx)                                                   | http                      |
| MQ\_MAX\_PAYLOAD          | Max message size for send via message-broker (otherwise create direct message) if not set always send messages using message broker | 35                        |
| GEOJSON\_PREVIEW\_MAX\_FILESIZE\_MB | Largest `.geojson` / `.json` file drawn in the GeoJSON field preview, in MB. See [GeoJSON Field](../../guardian/workspace/schemas/schema-fields-reference/geojson-field/README.md#configuring-the-limits) | 5 |
| KML\_PREVIEW\_MAX\_FILESIZE\_MB | Largest `.kml` file (or KML inside a `.kmz`) drawn in the preview, in MB | 10 |
| GEOSPATIAL\_MAX\_FILESIZE\_MB | Largest geospatial file accepted, in MB. policy-service reads it too and checks it again on submit: keep the same value in both services | 100 |
| GEOSPATIAL\_PREVIEW\_MAX\_FEATURES | Most shapes drawn in the preview | 1500 |
| GEOSPATIAL\_PREVIEW\_MAX\_POINTS | Most points drawn in the preview | 20000 |

### `.env / .env.docker` Parameters in `auth-service`

| Parameter             | Purpose                                                                                                                                                                                                                                                                                                            | Example    |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------- |
| SR\_INITIAL\_PASSWORD | Allows to set SR initial password when it will be created first time. It also should have more than 5                                                                                                                                                                                                              | Env!s!0n!@ |
| MIN\_PASSWORD\_LENGTH | Sets the minimum password length. Default value is 8, minimum value is 1                                                                                                                                                                                                                                           | 8          |
| PASSWORD\_COMPLEXITY  | <p>Sets the password complexity level<br>Default value is medium<br>Available values: easy, medium, hard</p><ul><li>easy - no rules</li><li>medium - one uppercase letter, one lowercase letter, one number</li><li>hard - one uppercase letter, one lowercase letter, one number, one special character</li></ul> | medium     |

### `.env / .env.docker` Parameters in `topic-listener-service`

Set them in `topic-listener-service/configs/.env.topic-listener` (the template lists them commented out). All values are in milliseconds, except `LISTENER_CONCURRENCY`.

| Parameter | Purpose | Example |
| --------- | ------- | ------- |
| LISTENER\_CALL\_DELAY\_MS | Minimum time between the starts of two mirror node calls, shared by every listener (about 30 requests per second with the default). `0` disables the pacing. Default is 33 | 33 |
| LISTENER\_CONCURRENCY | Most listeners searching their topics at the same time. Default is 5, minimum 1 | 5 |
| LISTENER\_FAST\_ACTIVE\_WINDOW\_MS | The topic of a policy's remote actions, where a user waits for the answer, is polled every 3 seconds for this long after its last message. Default is 60000 | 60000 |
| LISTENER\_FAST\_IDLE\_BACKOFF\_MAX\_MS | After that window, the polling interval of such a topic doubles up to this cap. Default is 15000 | 15000 |

### `.env / .env.docker` Parameters in `queue-service`

Set it in `queue-service/configs/.env.queue` or in the shared `configs/.env.<GUARDIAN_ENV>.guardian.system` file.

| Parameter | Purpose | Example |
| --------- | ------- | ------- |
| WORKER\_FREE\_RESPONSE\_WINDOW | How long, in milliseconds, each dispatch round collects the replies of free workers before handing out tasks. Default is 300 | 300 |

### `.env / .env.docker` Parameters in `worker-service`

Set them in `worker-service/configs/.env.worker`. They control how long a read waits for the mirror node to ingest what was created or submitted moments ago (accounts, tokens, balances, topic messages): until then the mirror node answers as if it did not exist.

| Parameter | Purpose | Example |
| --------- | ------- | ------- |
| MIRROR\_NODE\_INDEXING\_TIMEOUT | Time in milliseconds after which the read gives up. Default is 10000 | 10000 |
| MIRROR\_NODE\_INDEXING\_POLL\_INTERVAL | Time in milliseconds between two reads. Default is 500 | 500 |
