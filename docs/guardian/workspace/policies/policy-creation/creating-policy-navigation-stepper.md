---
tags:
  - flagged-for-rewrite
---

# Creating Policy Navigation (Stepper)

There is tab menu in right side in the policy configurator called "Navigation", which helps to configure the navigation that users see in the policy viewer.

<figure><img src="../../../../.gitbook/assets/image (840).png" alt=""><figcaption></figcaption></figure>

There are all the roles for which you can create navigation:

<figure><img src="../../../../.gitbook/assets/image (836).png" alt=""><figcaption></figcaption></figure>

You can also add steps and change step name and must select block (to be able to navigate through the navigation the block must be of the container type "interfaceContainerBlock")

<figure><img src="../../../../.gitbook/assets/image (837).png" alt=""><figcaption></figcaption></figure>

Level in the above screenshot means sub-items of the menu

For example:

<figure><img src="../../../../.gitbook/assets/image (838).png" alt=""><figcaption></figcaption></figure>

<figure><img src="../../../../.gitbook/assets/image (839).png" alt=""><figcaption></figcaption></figure>

## How users see the navigation

In the policy viewer, the steps configured for the user's role are shown as a **Workflow** rail on the left of the page. Steps of level 1 are the main items. Steps of a higher level are indented under the main step above them. A role without configured steps sees no rail.

The current step is the last step, in navigation order, whose block is on the page. Its name is shown as the page title, with the name of its main step above it when it is a sub-item. Each main step shows its state, with a tooltip that explains it:

* A step whose block is on the page is highlighted. Its tooltip says *You are here*.
* An arrow marks an available step: its block is in a tab of a tabs container on the page. Clicking the step opens that tab.
* A check mark (**Earlier** in the legend) marks a step that comes before the current one.
* A lock (**Not available yet** in the legend) marks a step that opens as the workflow progresses.

A sub-item shows a spinner (**In progress** in the legend) while it is the current stage, and its tooltip names its main step. The legend is at the bottom of the rail.

There are no **Previous** and **Next** buttons: users move through the workflow with the policy's own buttons and forms, and by clicking the available steps.

**Hide menu** hides the rail and **Show menu** brings it back. The choice is remembered in the browser. On narrow screens, the rail is replaced by a bar with the current step: clicking it opens the list in a drawer.

While a request form or a document is open in the content area, the rail is hidden. The form header shows the name of the current step, and its Submitted screen offers a button back to that step. See [Request Forms](../request-forms/README.md) and [Document View](../verifiable-credential-documents/document-view/README.md).
