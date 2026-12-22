# Tips and Troubleshooting

* Save the public link and the generated access key in a local file before moving on. You will need both when importing the key into the remote user.
* If nothing seems to happen after an action, check the Incoming Requests screen. A pending, unapproved request blocks the next step of the workflow.
* Give each action time to process. In Incoming Requests, an action you submitted stays in the **In progress** tab with the **Processing** status until the event is synchronized, then shows **Done**; operating before processing finishes is the most common source of confusion.
* If a step fails, check the **Failed** tab of Incoming Requests. Rejecting a request fails the step waiting on it, and a request or action left without a response fails after `REMOTE_ACTIONS_EXPIRATION_DAYS` days (7 by default).
* Remember the approval chain: the policy must be published as Public, the dependent standard registry must approve the imported policy, and each workflow action must be approved in Incoming Requests by the user sending the operation.
* Verify the remote user after creating it. Its Hedera account ID, user topic, and DID must match the dependent user's profile exactly.
