# Fireblocks signing in Guardian UI

## Operations remotely signed by the keys in Fireblocks

1. **submitMessage**

Topic messages submitted to Hedera by a user who enabled Fireblocks signing are signed with the keys in Fireblocks using the [Raw Signing](https://developers.fireblocks.com/docs/raw-message-signing-overview) method: Guardian freezes the transaction, signs it with the user's key, sends its bytes to Fireblocks as a raw signing request, and adds the returned signature as an Ed25519 signature. All the other operations are signed by the keys that own them, which Guardian keeps in the secret store.

## Operations signed by the operator account

The operator account (`OPERATOR_ID`/`OPERATOR_KEY`) is used for the following operations:

• newAccount

• newTreasury

{% hint style="info" %}
**Note**: the new accounts are created and paid by the operator account.
{% endhint %}

## Operations signed with the keys of the accounts and tokens involved

• newToken

{% hint style="info" %}
**Note:** the Standard Registry's Hedera account is the token treasury: it pays for the token creation and signs it. Guardian generates fresh Ed25519 keys for the supply, and — when enabled — for the admin, freeze, KYC and wipe functions (the wipe key can be a wipe contract instead of a key); the generated keys are stored in the secret store, never shown to users.
{% endhint %}

• newTopic — created by the owner's account; when the topic has them, the owner's account key is used as its admin and submit key

• wipe

• grantKyc

• revokeKyc

• associate

• dissociate

• freeze

• unfreeze

• updateToken

• deleteToken

• transfer

• transferNFT

{% hint style="info" %}
**Note**: these operations are signed with the token's dedicated keys (wipe, KYC, freeze, supply, admin) or with the account key of the account that performs them, as defined by the token configuration. These keys live in the secret store, and the operator account pays the transaction fees when it is the client operator.
{% endhint %}

• balance

{% hint style="info" %}
**Note**: balance is a read-only query; Guardian uses the account specified in the UI
{% endhint %}

## Enabling Fireblocks Remote Signing:

When creating a user, select the “**Use Fireblocks signing**” option and populate the following fields with values from your Fireblocks account configuration:

* Fireblocks Vault ID
* Fireblocks Asset ID
* Fireblocks API Key
* Fireblocks Private Key

![](<../../.gitbook/assets/0 (1) (1) (1) (1) (1).png>)

Users created with this option enabled have their topic messages remotely signed via the Fireblocks API instead of the built-in Guardian signing workflow.
