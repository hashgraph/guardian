# Demo using UI

1. Step By Step
2. Demo

## 1. Step By Step

### 1.1 Create Savepoint:

* Click the flag button (tooltip **Create savepoint**) in the top bar. Its counter shows how many savepoints exist out of the maximum of 5; when the limit is reached, delete a savepoint before creating a new one.
* Enter a name in the dialog box.
* Click **Add** → the system will store a new savepoint for the current step of the Dry Run.

<figure><img src="../../../../../.gitbook/assets/image (435).png" alt=""><figcaption></figcaption></figure>

<figure><img src="../../../../../.gitbook/assets/image (436).png" alt=""><figcaption></figcaption></figure>

### 1.2 Restore Savepoint:

* Click the chevron on the right of the flag button (tooltip **Restore or manage savepoints**) → a dialog opens showing all existing savepoints.
* From the dialog, you can:
  * **Apply** a savepoint → the Dry Run resumes from that state.
  * **Rename** a savepoint.
  * **Delete** a savepoint.
  * **Delete All Savepoints** → removes all savepoints for the policy.

<figure><img src="../../../../../.gitbook/assets/image (437).png" alt=""><figcaption></figcaption></figure>

### 1.3 Continue After Editing Policy

You can stop the Dry Run, modify the policy in the editor, and then restart the Dry Run.

{% hint style="danger" %}
**Note:** If you make changes to blocks that are already linked to existing savepoints, restoring those savepoints may cause unexpected behavior.
{% endhint %}

## 2. Demo Video

[Youtube](https://youtu.be/cO6Ls-j1ROE?si=ecjATzGYQECjiqTr\&t=120)
