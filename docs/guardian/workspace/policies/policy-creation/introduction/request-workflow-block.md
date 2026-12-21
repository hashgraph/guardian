# requestVCDocumentBlock

### Properties

| Block Property   | Definition                                                                                                                                                   | Example Input                                                                                                                | Status |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------- | ------ |
| type             | A type of the block which receives data in the format of a ‘credential subject’ part of a VC Document                                                        | **requestVCDocumentBlock** (Can't be changed).                                                                               |        |
| tag              | Unique name for the logic block.                                                                                                                             | add\_new\_installer\_request.                                                                                                |        |
| permissions      | Which entity has rights to interact at this part of the workflow.                                                                                            | Standard Registry.                                                                                                           |        |
| defaultActive    | Shows whether this block is active at this time and whether it needs to be shown.                                                                            | Checked or unchecked.                                                                                                        |        |
| schema           | Pre-configured schemas for the document relevant for policy action requests. Technically, it's the uuid of the schema, which will be used to build the form. | IRec-Application-Details (to be selected from the drop down of available schemas in your Guardian instance).                 |        |
| ID Type          | Select the type of ID that is populated in the ID field of the Verifiable Credential document.                                                               | Current Options are: DID (creates a new DID), UUID (creates a new UUID), and Owner (which uses the DID of the current user). |        |
| stop propagation | End processing here, don't pass control to the next block.                                                                                                   | Checked or Unchecked.                                                                                                        |        |
| presetSchema     | Schema of the preset document. Technically, it's the uuid of the schema. The preset applies when it is set.                                                  | #de62118a-d746-4c9f-ba1a-2278b13a2137                                                                                        |        |
| presetFields     | Mappings from fields of the preset schema to fields of the form, see "Preset fields" below.                                                                  | `[{"name": "field0", "title": "Project Details", "value": "field0", "readonly": false}]`                                     |        |
| presetConditions | Conditions that show a field of the form only while a field of the preset document has a value, see "Preset conditions" below.                               | `[{"source": "flag", "target": "details", "value": "true"}]`                                                                 |        |

{% hint style="info" %}
RefreshEvents are used to refreshing the UI, instead of "dependencies" property.
{% endhint %}

### UI Properties

| UI Property          | Definition                                                                                                                                                                    |
| -------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Type                 | Style of the render of the form. It can be either a Page (the form opens in the content area of the policy viewer as soon as the block is shown; after the user closes it, a card with the Title, the Description and a **Start** button reopens it) or Dialogue (displays a button which, when clicked, opens the form in the content area of the policy viewer). |
| Title                | Provides the Page or Dialogue box a title.                                                                                                                                    |
| Description          | Provides the Page or Dialogue box a description.                                                                                                                              |
| hideWhenDiscontinued | Check if the button should be hidden when policy is discontinued                                                                                                              |
| Button Content       | Text to fill inside a button. Needs the Dialogue box to be selected from the "Type."                                                                                          |
| Dialog Title         | Provides a title inside the Dialogue box. Needs the dialogue box to be selected from the "Type."                                                                               |
| Dialog Description   | Provides a description inside the Dialogue box. Needs the dialogue box to be selected from the "Type."                                                                        |

See [Request Forms](../../request-forms/README.md) for how the form looks and behaves for the user.

### Preset fields

A preset fills the form with values from an existing document: for the requestVCDocumentBlock, the first document returned by its documentsSourceAddon; for the [requestVcDocumentBlockAddon](request-vc-document-block-addon-requestvcdocumentblockaddon.md), the row whose button was pressed. Both blocks fill the form and check readonly fields in the same way; the addon has a simpler settings panel.

Each item of _presetFields_ maps one field of the block schema to one field of the preset schema:

| Key                 | Description                                                                                                  |
| ------------------- | ------------------------------------------------------------------------------------------------------------ |
| name                | Field of the block schema that is filled.                                                                    |
| value               | Field of the preset schema the value is taken from. The special values `username` and `hederaAccountId` fill in the current user's username or Hedera account ID; the editor does not offer them, set them in the JSON. |
| title               | Field title, for display.                                                                                    |
| readonly            | If true, the user can not change the value, and the server rejects a changed one.                            |
| nameLevel/valueLevel| Number of arrays on the `name` and `value` paths. Stored only for nested mappings.                           |

#### Nested paths and arrays

`name` and `value` can be dotted paths (`parent.child.field`) to reach fields of sub-schemas. Plain names work exactly as before, so existing policies need no change: a mapping between two root fields is copied as is, and the rules below apply only to dotted paths.

Arrays on a path are implicit: a path that crosses an array reads and writes one value per entry, and the result is a nested array, the same convention as the Math block. For example, `places.title` with `places` an array gives `["A", "B"]`.

The source and the target can have a different number of arrays on their path:

* The same number: values are copied entry by entry, for example `places.title` into `sites.name`.
* The source is deeper: the extra outer levels are flattened. For example, `projects.sites.tag` (two arrays) into `sites.tag` (one array) gives one entry per tag across all projects.
* The source has fewer arrays than the target: not allowed, the editor does not offer such sources.
* The target has no arrays and the source has some: not allowed either, a single value can not take a list.

A mapping that breaks these rules is skipped when the form is filled and when the readonly check runs.

#### Readonly fields and conditions

A readonly mapping is checked on the server when the document is submitted. The submitted value must equal the value of the preset document the request refers to (the form always sends it). A request that does not send a reference to the preset document is not checked.

* A field that is hidden by a schema condition (for example `hasProjectLocations` is false) is not part of the document, so it does not fail the check.
* A field that is visible but missing, null or different from the preset is rejected with `Readonly preset field (name) can not be modified.`
* Only the data is compared. The `type` and `@context` that the platform adds to sub-schema objects are ignored.
* If the preset document has no credential subject, the submission is rejected with `Readonly preset fields can not be verified.`
* A readonly mapping into a field locked with [Read-only Default](../../../schemas/schema-fields-reference/read-only-default-values/README.md) fails policy validation with `Field "<path>": remove preset readonly or Read-only Default.`
* A list of sub-schemas that a readonly mapping fills can not get or lose entries. This applies to every list on the path of the mapping.

#### Configuring in the editor

In the block settings, select the **Preset Schema**. Root fields of this form are then mapped automatically to root fields of the preset schema with the same title, not readonly. Selecting another preset schema replaces all existing mappings, including nested and readonly ones. Use the trash button to remove the preset schema and all mappings. The form uses the preset whenever a **Preset Schema** is selected.

<figure><img src="../../../../../.gitbook/assets/ui-request-block-preset-editor.png" alt="The preset editor of a Request block: mapped fields with their source, the readonly switch, a type mismatch warning and the Add new field list"><figcaption></figcaption></figure>

* Each row is a mapped field of this form: pick the source field in the dropdown, and use the lock to make it readonly. The path of the field is shown under its title.
* Rows are listed in the order of the `presetFields` JSON, and a field you have just added but not mapped yet is shown last. Fields of the form that are not mapped are not listed, they are offered in **Add new field**. Old entries without a source are left out of the saved JSON the next time you change a mapping.
* Use **Add new field** to pre-fill another field of the form, root or nested. First choose the field of this form to fill, then pick the preset field its value comes from.
* The cross button removes the field from the preset.
* A row marked **missing** points to a field that is no longer in this form's schema; **preset field missing** means its source was removed from the preset schema. Remove or remap them.
* If the type of the source does not fit the field (for example an object into a text field), the row shows a **type mismatch** warning and the source is marked in the dropdown. The mapping can still be saved, but the value will not be filled in correctly, so use fields of the same type. A readonly mapping with a type mismatch can block the user from submitting the form.

### Preset conditions

A condition shows a field of the form only while a field of the preset document has a given value. This is how a report created from another report can follow it: for example, the verification report shows the parameters of a data source only if the monitoring report says the source applies. The block option is _presetConditions_. It works the same way in the requestVcDocumentBlock and in the requestVcDocumentBlockAddon, and it needs a preset schema.

Each item of _presetConditions_ shows one field of the form:

| Key        | Description                                                                                                                              |
| ---------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| source     | Path of the field of the preset document that decides, for example `quantification.hasDataParameterOY`.                                  |
| target     | Path of the field of the form that is shown or hidden. It can be a sub-schema: then everything inside it is hidden too.                  |
| value      | The value the source must have, written as text (`true`, `Applicable`, `12`).                                                            |
| comparator | `equals` (default) or `contains`. For a list source, `equals` needs every entry to match and `contains` needs at least one.              |
| required   | If true, the user must fill the field while it is shown. Optional.                                                                       |

```json
"presetConditions": [
  {
    "source": "quantification.hasDataParameterOY",
    "target": "dataParameters.parameters.dataParameterOY",
    "comparator": "equals",
    "value": "true"
  }
]
```

#### What a condition does

* **Shown:** the field works as usual.
* **Hidden:** the field is not built in the form, so it is not validated and not submitted. The server rejects a document that has a value in a hidden field: `Field (path) is not allowed: source is not value.`
* **Required:** with _required_ on, a shown field that is empty is rejected: `Field (path) is required: source is value.` A field that the schema itself marks as required is demanded the same way, but only while it is shown. Nothing is demanded of a required field inside an optional object that is absent. Drafts and previews do not demand it.
* **Several conditions on one field:** the field is hidden if any of them hides it.
* **A target that is not in the form schema:** the condition is ignored.
* **Edit type "Edit":** conditions are ignored. The form changes an existing document and has no preset document to read them from.

#### Conditions inside lists

* If the source is **outside any list**, the condition applies to every entry of the target list in the same way.
* If the source is **inside a list**, each entry of the target list follows the entry of the same position in the source list: the first entry of the form follows the first entry of the preset document, and so on. The target must be inside as many lists as the source.
* An entry that has no matching entry in the source list is judged as not matching, so the conditional field is hidden in it.
* Because of the position pairing, the user can not remove an entry of such a list. Adding one is allowed. The new entry is judged by its own position.

#### How values are compared

The comparison is the one used by the schema conditions of the form: a missing or null source never matches; numeric text and numbers compare as numbers (`5` and `5.0`); other values compare as trimmed text, with letters in the same case; `true` matches `"true"`. Dates are compared as text, not as moments in time.

#### Configuring conditions in the editor

Choose the **Preset Schema** first. The **Preset conditions** section then lists the conditions of the block.

* **Add preset condition** adds one. Choose the field of this form to show, the preset field that decides, and the value.
* When the preset field is a list of plain values (a field with **Allow multiple answers**), a comparator dropdown appears next to the field and you choose how it is compared: **each** needs every entry to equal the value, **contains** needs at least one. Any other field is compared with **=**.
* Turn on **Required** to make users fill the field while it is shown. The toggle is already on and locked if the schema marks the field as required.
* A condition shows a warning when a field is not in its schema any more, when a preset field inside a list needs a field of the form inside as many lists, or when the target is required in its schema.
* While **Edit type** is Edit, the section is greyed out with a note. The conditions stay saved and are ignored.

{% hint style="info" %}
Make a field that a condition can hide optional in its schema, and use **Required** to demand it while it is shown. A required field is also required by any other check of the stored document, such as a plain schema validation outside the request block, and a document that hides it would fail there.
{% endhint %}

### External lookup

The [externalLookupAddon](external-lookup-addon.md) (**External lookup**) can be placed under the block in a policy. It is not available when the block is inside a tool or module. When it is, a new document starts with the lookup step of the form, where the user copies a record from an external registry into the form. See [Fill a Request Form from an External Record](../../external-data-sources/fill-a-request-form-from-an-external-record.md).

The block's `GET` response has `lookup.id` when the block has the addon.

### Events

| Property Name | Name in JSON | Property Value                                                    | Value in JSON                          | Description                                                                                                                     |
| ------------- | ------------ | ----------------------------------------------------------------- | -------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| Event Type    | -            | <p>Input Event</p><p>Output Event</p>                             | -                                      | Type of the event - determines whether this is ingress or egress event for the current block.                                   |
| Source        | "source"     | Block tag(string)                                                 | "block\_tag"                           | The block which initiates the event.                                                                                            |
| Target        | "target"     | Block tag(string)                                                 | "block\_tag"                           | The block which receives the event.                                                                                             |
| Output Event  | "output"     | Event name(string)                                                | "event\_name"                          | Action or issue that caused the event.                                                                                          |
| Input Event   | "input"      | Event name(string)                                                | "event\_name"                          | Action which will be triggered by the event.                                                                                    |
| Event Actor   | "actor"      | <p>Event Initiator</p><p>Document Owner</p><p>Document Issuer</p> | <p>""</p><p>"owner"</p><p>"issuer"</p> | Allows to transfer control of the block (execution context) to another user. Empty field leaves control at the Event Initiator. |
| Disabled      | "disabled"   | True/False                                                        | true/false                             | Allows to disable the event without deleting it.                                                                                |

To know more information about events, please look at [Events](events.md).

### API Parameters

<mark style="color:blue;">`GET`</mark> `/policies/{policyId}/blocks/{uuid}`

#### Path Parameters

| Name                                       | Type   | Description |
| ------------------------------------------ | ------ | ----------- |
| uuid<mark style="color:red;">\*</mark>     | String | Block ID    |
| policyId<mark style="color:red;">\*</mark> | String | Policy ID   |

{% tabs %}
{% tab title="200: OK Successful Operation" %}
```javascript
{
  "id": "ef2a7742-68d4-407f-ada7-14cdce80e24d",
  "blockType": "requestVcDocumentBlock",
  "schema": {
    "userDID": null,
    "_id": "63da04dd9670adb07f82b090",
    "id": "63da04dd9670adb07f82b090",
    "uuid": "6235abf8-6b48-4212-9ecc-c82bdf90405e",
    "hash": "",
    "name": "I-REC Facility & Device Reg",
    "description": "I-REC Facility & Device Reg",
    "entity": "VC",
    "status": "DRAFT",
    "readonly": false,
    "system": false,
    "active": false,
    "version": "",
    "creator": "did:hedera:testnet:9jShvNUsztLFbvEK442VPfkccLYW3F2oU3e6rCHzr7FT_0.0.3075949",
    "owner": "did:hedera:testnet:9jShvNUsztLFbvEK442VPfkccLYW3F2oU3e6rCHzr7FT_0.0.3075949",
    "topicId": "0.0.3120995",
    "messageId": "",
    "documentURL": "",
    "contextURL": "",
    "iri": "#6235abf8-6b48-4212-9ecc-c82bdf90405e",
    "document": {
      "$id": "#6235abf8-6b48-4212-9ecc-c82bdf90405e",
      "$comment": "{ \"@id\": \"#6235abf8-6b48-4212-9ecc-c82bdf90405e\", \"term\": \"6235abf8-6b48-4212-9ecc-c82bdf90405e\" }",
      "title": "I-REC Facility & Device Reg",
      "description": "I-REC Facility & Device Reg",
      "type": "object",
      "properties": {
        "@context": {
          "oneOf": [
            {
              "type": "string"
            },
            {
              "type": "array",
              "items": {
                "type": "string"
              }
            }
          ],
          "readOnly": true
        },
        "id": {
          "type": "string",
          "readOnly": true
        },
        "field0": {
          "title": "Registrant Id",
          "description": "Registrant Id",
          "readOnly": false,
          "type": "string",
          "$comment": "{\"term\":\"field0\",\"@id\":\"https://www.schema.org/text\",\"orderPosition\":0}"
        },
        "policyId": {
          "title": "policyId",
          "description": "policyId",
          "readOnly": true,
          "type": "string",
          "$comment": "{\"term\":\"policyId\",\"@id\":\"https://www.schema.org/text\"}"
        },
        "ref": {
          "title": "ref",
          "description": "ref",
          "readOnly": true,
          "type": "string",
          "$comment": "{\"term\":\"ref\",\"@id\":\"https://www.schema.org/text\"}"
        },
        "field1": {
          "title": "Date",
          "description": "Date",
          "readOnly": false,
          "type": "string",
          "format": "date",
          "$comment": "{\"term\":\"field1\",\"@id\":\"https://www.schema.org/text\",\"orderPosition\":1}"
        },
        "field2": {
          "title": "Is the Registrant also the owner of the Device? (provide evidence) ",
          "description": "Is the Registrant also the owner of the Device? (provide evidence) ",
          "readOnly": false,
          "type": "string",
          "$comment": "{\"term\":\"field2\",\"@id\":\"https://www.schema.org/text\",\"orderPosition\":2}"
        },
        "field3": {
          "title": "Registrant Details",
          "description": "Registrant Details",
          "readOnly": false,
          "$ref": "#dee7e78b-44b8-4bb0-8be0-3a86bde752b2",
          "$comment": "{\"term\":\"field3\",\"@id\":\"#dee7e78b-44b8-4bb0-8be0-3a86bde752b2\",\"orderPosition\":3}"
        },
        "field4": {
          "title": "Production Device Details",
          "description": "Production Device Details",
          "readOnly": false,
          "$ref": "#b61a05c6-bb1a-4d7e-9299-c0932d8c0306",
          "$comment": "{\"term\":\"field4\",\"@id\":\"#b61a05c6-bb1a-4d7e-9299-c0932d8c0306\",\"orderPosition\":4}"
        },
        "field5": {
          "title": "Energy Sources",
          "description": "Energy Sources",
          "readOnly": false,
          "$ref": "#899e042e-dc62-4849-95dc-b982af558e6c",
          "$comment": "{\"term\":\"field5\",\"@id\":\"#899e042e-dc62-4849-95dc-b982af558e6c\",\"orderPosition\":5}"
        }
      },
      "required": [
        "@context",
        "type",
        "policyId",
        "field3",
        "field4",
        "field5"
      ],
      "additionalProperties": false,
      "$defs": {
        "#dee7e78b-44b8-4bb0-8be0-3a86bde752b2": {
          "$id": "#dee7e78b-44b8-4bb0-8be0-3a86bde752b2",
          "$comment": "{ \"@id\": \"#dee7e78b-44b8-4bb0-8be0-3a86bde752b2\", \"term\": \"dee7e78b-44b8-4bb0-8be0-3a86bde752b2\" }",
          "title": "Contact Details",
          "description": "Contact Details",
          "type": "object",
          "properties": {
            "@context": {
              "oneOf": [
                {
                  "type": "string"
                },
                {
                  "type": "array",
                  "items": {
                    "type": "string"
                  }
                }
              ],
              "readOnly": true
            },
            "type": {
              "oneOf": [
                {
                  "type": "string"
                },
                {
                  "type": "array",
                  "items": {
                    "type": "string"
                  }
                }
              ],
              "readOnly": true
            },
            "id": {
              "type": "string",
              "readOnly": true
            },
            "field0": {
              "title": "Organization Name",
              "description": "Organization Name",
              "readOnly": false,
              "type": "string",
              "$comment": "{\"term\":\"field0\",\"@id\":\"https://www.schema.org/text\",\"orderPosition\":0}"
            },
            "field1": {
              "title": "Address line 1",
              "description": "Address line 1",
              "readOnly": false,
              "type": "string",
              "$comment": "{\"term\":\"field1\",\"@id\":\"https://www.schema.org/text\",\"orderPosition\":1}"
            },
            "field2": {
              "title": "Address line 2",
              "description": "Address line 2",
              "readOnly": false,
              "type": "string",
              "$comment": "{\"term\":\"field2\",\"@id\":\"https://www.schema.org/text\",\"orderPosition\":2}"
            },
            "field3": {
              "title": "Address line 3",
              "description": "Address line 3",
              "readOnly": false,
              "type": "string",
              "$comment": "{\"term\":\"field3\",\"@id\":\"https://www.schema.org/text\",\"orderPosition\":3}"
            },
            "field4": {
              "title": "Postal code",
              "description": "Postal code",
              "readOnly": false,
              "type": "string",
              "$comment": "{\"term\":\"field4\",\"@id\":\"https://www.schema.org/text\",\"orderPosition\":4}"
            },
            "field5": {
              "title": "Country",
              "description": "Country",
              "readOnly": false,
              "type": "string",
              "$comment": "{\"term\":\"field5\",\"@id\":\"https://www.schema.org/text\",\"orderPosition\":5}"
            },
            "field6": {
              "title": "Contact person",
              "description": "Contact person",
              "readOnly": false,
              "type": "string",
              "$comment": "{\"term\":\"field6\",\"@id\":\"https://www.schema.org/text\",\"orderPosition\":6}"
.....
```
{% endtab %}
{% endtabs %}

<mark style="color:green;">`POST`</mark> `/policies/{policyId}/blocks/{uuid}`

#### Request Body

| Name                                       | Type   | Description        |
| ------------------------------------------ | ------ | ------------------ |
| document<mark style="color:red;">\*</mark> | Object | Credential Subject |
| ref                                        | String | ID of linked VC    |
