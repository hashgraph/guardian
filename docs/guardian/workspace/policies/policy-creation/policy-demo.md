---
tags:
  - flagged-for-rewrite
---

# Creating a Policy Reference

Once you login as a Standard Registry and finish the setup, click on Policies tab.

![](<../../../../.gitbook/assets/image (4) (1) (2) (1).png>)

We have two options to create Policy :

1. Creating Policy from scratch
2. Importing Policy (zip file format)either from file or from IPFS.

### 1. Creating Policy from Scratch

1.1 To create Policy from scratch, we need to click on "Create Policy" button.

![](<../../../../.gitbook/assets/image (1) (14).png>)

1.2 Once you click on Create Policy , you get a dialog box to fill out basic Policy details.

![](<../../../../.gitbook/assets/image (155).png>)

1.3 Once the details are filled and clicked on OK. Initially, Policy is created in Draft status.

![](<../../../../.gitbook/assets/image (1) (1) (2) (2).png>)

1.4 You can even edit the Policy by clicking Edit button.

![](<../../../../.gitbook/assets/image (2) (1) (6).png>)

1.5 When clicked on Edit, the screen is navigated to Policies configuration tab, which gives an option to add/remove any block from the Policy.

![](<../../../../.gitbook/assets/image (78).png>)

1.6 Once the Policy is configured, you can go to Policies tab and click on Publish.

![](<../../../../.gitbook/assets/image (6) (1) (2).png>)

### 2. Importing Policy either from File or from IPFS

Instead of creating Policy from scratch, there is an option of importing the Policy zip file from Local system.

{% hint style="info" %}
**Note:** Files with **.policy** extension are only accepted. These files are in zip format, i.e. they are zip archives of the text file.
{% endhint %}

![](<../../../../.gitbook/assets/image (11) (1) (3).png>)

2.1 Once the .zip file is selected, we get the Policy Import Review screen. Once everything looks good, click on Import Button.

![](<../../../../.gitbook/assets/image (88).png>)

2.2 The Policy can also be imported by importing it from IPFS.

![](<../../../../.gitbook/assets/image (80).png>)

2.3 To do this, you can use the sample policy that we have already uploaded to IPFS by entering the Hedera Message IDs.

```
1655293847.166673000 (new iREC Policy)
```

![](<../../../../.gitbook/assets/image (98).png>)

2.4 If the timestamp entered is correct, we get Policy Import Preview screen. If the imported Policy looks good, click on **Import** button.

![](<../../../../.gitbook/assets/image (192).png>)

2.5 Once the Policy is imported, if everything looks good, click on Publish button. Policy will be published and it is represented by changing the status as Published.

![](<../../../../.gitbook/assets/image (12) (4).png>)

2.6 There is also an option to Export the Policy. To export the policy click on Export button. Once, you click on Export, you get Export dialog, where we have two exporting options: Copy message Identifier and saving the Policy as file.

![](<../../../../.gitbook/assets/image (47).png>)

When you click on Save to file, Policy is exported as a .zip file.

**Note:** While importing tool via file, or policy via file or IPFS, you can change used tools in preview dialog, it will change tools references in schemas and config automatically.

When the policy uses [external connections](../../../platform/external-connections/README.md), the import preview also shows a **Connections** section. Every row has a select of the connections on this instance, each shown as its name and base URL (names are chosen per instance, so the same name can be a sandbox here and production elsewhere). A connection with the same name is preselected, and you can switch it to any other. **Leave unbound** is offered only for names that do not exist on this instance; it imports with a warning, and the data sources return no records until a connection is added. To use no connection at all, import the policy and edit or delete the data source in **Policy details**. An API import without metadata binds the names that exist and leaves the rest unbound with the warning. Only the policy's own data sources are listed. See [External Data Sources](../external-data-sources/README.md).

To get complete information about tools, please refer to [Tools](https://github.com/hashgraph/guardian/blob/develop/Methodology%20Library/Clean%20Development%20Mechanism%20%28CDM%29/Tools/README.md) section.

<figure><img src="../../../../.gitbook/assets/image (587).png" alt=""><figcaption></figcaption></figure>

### 3. Filtering Policies

On the Policy page, it is now possible to filter the policies list by policy name and tags. All available tags are presented in the dropdown list, which you can create using "Create Tag" for each policy, which makes it easier using the filter.

On the **Local Policies** and **Remote Policies** tabs, the **Status** filter shows only the policies in the selected statuses. It applies as soon as you change it, while the name and tag filters apply with **Apply**. The browser remembers the selected statuses for each user and tab, so they are still applied when you come back to the page.

### 4. Select and Delete Multiple Policies

Users can select and delete policies from the Policies table in Guardian UI and also through the API.

<figure><img src="../../../../.gitbook/assets/image (1) (1) (1) (1) (1) (1) (1) (1) (1) (1) (1).png" alt=""><figcaption></figcaption></figure>

{% hint style="info" %}
Note:

1. Selected items remain selection across pagination.
2. Dependencies are considered when deleting multiple schemas.
{% endhint %}

### 5. Policy Disconnection

#### 5.1 Disconnecting from a Local Policy

<figure><img src="../../../../.gitbook/assets/image (2) (1).png" alt=""><figcaption></figcaption></figure>

After disconnection:

* The policy is removed from your active policies grid and moved to the Disconnected Policies section

<figure><img src="../../../../.gitbook/assets/image (3) (1).png" alt=""><figcaption></figcaption></figure>

* All documents created by you within that policy are marked accordingly to inform other policy participants that you have disconnected.

<figure><img src="../../../../.gitbook/assets/image (4) (1) (5).png" alt=""><figcaption></figcaption></figure>

The disconnection operation is reversible. If necessary (for example, in case of accidental disconnection), you can reconnect to the policy at any time.

<figure><img src="../../../../.gitbook/assets/image (5) (1) (3).png" alt=""><figcaption></figcaption></figure>
