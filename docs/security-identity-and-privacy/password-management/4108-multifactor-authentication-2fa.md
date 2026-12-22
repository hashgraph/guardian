---
description: How to enable multifactor authentication in your profile?
tags:
  - new
---

# Multifactor Authentication (MFA)

## Enable

To enable multifactor authentication, switch on the **Two-factor authentication** option in your profile settings.

<figure><img src="../../.gitbook/assets/ui-mfa-profile-page-off.png" alt="The profile settings page with the Two-factor authentication option boxed, its switch turned off"><figcaption></figcaption></figure>

Guardian shows a dialog with the setup instructions:

<figure><img src="../../.gitbook/assets/ui-mfa-enable-dialog.png" alt="The Enable two-factor authentication dialog: the QR code to scan, the key to enter by hand and the code field"><figcaption></figcaption></figure>

After you enable multifactor authentication, you can download recovery codes to restore access to your account. You can copy them or download them as a `.txt` file.

<figure><img src="../../.gitbook/assets/ui-mfa-recovery-codes-dialog.png" alt="The Save your recovery codes dialog with the single-use codes and the Copy and Download buttons"><figcaption></figcaption></figure>

## Log in

Every time you log in to Guardian, the system shows a modal to verify the login attempt:

<figure><img src="../../.gitbook/assets/ui-mfa-login-verify-dialog.png" alt="The Enter Verification Code dialog shown at sign-in, with the code field and the Verify Code button"><figcaption></figcaption></figure>

If you lose access to your authentication app, send your recovery code to someone with database access.

## Disable

While multifactor authentication protects your account, the option stays switched on in your profile settings:

<figure><img src="../../.gitbook/assets/ui-mfa-profile-page-on.png" alt="The profile settings page with the Two-factor authentication option boxed, its switch turned on"><figcaption></figcaption></figure>

To disable multifactor authentication, switch the **Two-factor authentication** option off in your profile settings and confirm with the **Deactivate** button in the dialog:

<figure><img src="../../.gitbook/assets/ui-mfa-disable-dialog.png" alt="The Deactivate two-factor authentication dialog with the Close and Deactivate buttons"><figcaption></figcaption></figure>

## Related Issues

* [https://github.com/hashgraph/guardian/issues/4108](https://github.com/hashgraph/guardian/issues/4108)
