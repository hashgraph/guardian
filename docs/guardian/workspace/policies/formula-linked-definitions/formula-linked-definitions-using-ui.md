# Formula Linked Definitions using UI

## **1. Creation**

### **1.1 Existing formulas**

The **Formulas** page lists the formula documents with their policy, topic and status. The **Policy** filter limits the list to one policy. The icons at the end of each row open the formula in the Formula Editor, export it, and delete it. A published formula cannot be deleted.

<figure><img src="../../../../.gitbook/assets/ui-formulas-list.png" alt="The Formulas page: the Policy filter, Create New and Import, and a formula row with its status and the edit, export and delete icons"><figcaption></figcaption></figure>

### **1.2 New formulas**

Click **Create New**, enter a **Name**, an optional **Description**, select the **Policy** the formula belongs to, and click **Create**. The new formula appears in the list in Draft status. Click its edit icon to open it in the Formula Editor.

<figure><img src="../../../../.gitbook/assets/ui-formulas-create-dialog.png" alt="The Create New dialog of a formula, with a name, a description and the policy"><figcaption></figcaption></figure>

### **1.3 Configuration**

The Formula Editor has a top bar, the list of the formula's items on the left, and the editor of the selected item on the right.

#### **1.3.1 Top bar**

<figure><img src="../../../../.gitbook/assets/ui-formula-editor-overview.png" alt="The Formula Editor: top bar with the formula name, status, Files and Save; the item list with type chips; the editor of a variable"><figcaption></figcaption></figure>

* **Formula details**: click the formula name to edit its **Name** and **Description**. The **Policy** cannot be changed. Use meaningful texts, so that viewers can easily understand the meaning and the purpose of the formula.
* **Status**: the badge shows **Draft**, **In Dry Run**, **Published** or **Error**. Click it to change the status (see [Publishing](#id-2.-publishing)).
* **Save**: changes are stored only when you click **Save**. The button is enabled, and an **Unsaved changes** marker is shown, only while there are changes to save. Changing the status saves pending changes first.
* **Files**: shows the number of attached files and opens the **Attached files** dialog. **Upload file** attaches a file uploaded from your computer (**Import from file**) or a file referenced by its URL (**Import from IPFS**). Viewers find the files on the **Files** tab of the View Formula dialog.

#### **1.3.2 Items**

A formula is composed of any number of items of 4 types:

* Constants
* Variables
* Formulas
* Text

Click **Add** and choose a type to add an item. The new item opens in the editor.

<figure><img src="../../../../.gitbook/assets/ui-formula-editor-add-menu.png" alt="The item list of the Formula Editor with the Add menu open: Constant, Variable, Formula and Text"><figcaption></figcaption></figure>

The item list on the left helps to find items in large formulas:

* **Search items** matches the name, value, formula, text, link, display condition, source and description of each item, ignoring case. Press Esc to clear the search.
* The **Constant**, **Variable**, **Formula** and **Text** chips show how many items of each type there are. Click a chip to hide or show the items of that type.
* Each row shows the item name and its first link, or _No link_. **+N more** and a link counter appear when the item has several links, a filter icon when some of its links have a display condition, and a warning icon when a link points to a field that no longer exists.
* Drag rows to change their order. Reordering is not available while a search or a type filter is active.

Click a row to open the item in the editor. The editor header shows the item type and its position among the items of the same type, plus the **Duplicate** and **Delete** buttons. When other items list the deleted item in their **Relationships**, Guardian names them and asks for confirmation (**Delete anyway**); the item is then removed from their relationships too.

Every item has a **Name**, an optional **Source** (see [Source](#id-1.3.6-source)) and an optional **Description**. The other fields depend on the type.

**1.3.2.1 Constants**

Constants are items with a fixed **Value**.

<figure><img src="../../../../.gitbook/assets/ui-formula-editor-constant.png" alt="The editor of a constant: name, value, source and description"><figcaption></figcaption></figure>

**1.3.2.2 Variables**

Variables represent data from documents. **Links (Input)** tells where the data comes from: a schema field, or an item of a formula (see [Links](#id-1.3.3-links)).

<figure><img src="../../../../.gitbook/assets/ui-formula-editor-variable.png" alt="The editor of a variable, with its input link, source and description"><figcaption></figcaption></figure>

**1.3.2.3 Formulas**

Formula definitions can be re-used in other formulas. Formulas are defined in the **Formula** field using LaTeX notation.

<figure><img src="../../../../.gitbook/assets/ui-formula-editor-formula.png" alt="The editor of a formula item: the LaTeX expression, output links, relationships and source"><figcaption></figcaption></figure>

![](<../../../../.gitbook/assets/12 (16).png>)

![](<../../../../.gitbook/assets/13 (16).png>)

**Links (Output)** indicates the fields in the document schemas where the result of the calculation is located (see [Links](#id-1.3.3-links)).

**Relationships** lists the items the formula uses, so that viewers can navigate from the formula to them (see [Relationships](#id-1.3.5-relationships)).

**1.3.2.4 Text**

Text describes the calculation algorithm without mathematical notation. The **Text** field does not require any specific syntax. Like a formula, a text item has **Links (Output)** and **Relationships**.

<figure><img src="../../../../.gitbook/assets/ui-formula-editor-text.png" alt="The editor of a text item, with its output link, relationships and source"><figcaption></figcaption></figure>

#### **1.3.3 Links**

An item can have several links, for example when the same value is stored in more than one schema. Click **Add link** to open the **Set Link** dialog:

1. Choose **Schemas** or **Formulas**, select a schema or a formula, and click **Next**.
2. Select the field of the schema, or the variable of the formula, and click **Confirm**.

   <figure><img src="../../../../.gitbook/assets/ui-formula-editor-set-link.png" alt="The Set Link dialog, selecting the field of a schema"><figcaption></figcaption></figure>

For a Table field with declared columns (see [Table Field Columns](../../schemas/schema-fields-reference/table-field-columns/)), the dialog lists **Link to the whole table** and each column, so a formula can be linked to a single column.

Each link is a row that shows the schema and the field and opens with a click. The first link and the links that need attention are open by default. In an open schema link you can pick another schema from the list and type the **Field path** directly; the input suggests the paths of the schema, and its **Browse schema fields** button opens the **Set Link** dialog. The × button removes the link.

<figure><img src="../../../../.gitbook/assets/ui-formula-editor-links.png" alt="The links of a formula item as collapsed rows, one with the has condition tag"><figcaption></figcaption></figure>

A link whose field is not in the schema anymore, for example because the field was renamed or deleted, shows the warning **Linked field not found – it may have been renamed or deleted**. A link to a Table column that the schema no longer declares shows the same warning. When the linked schema itself is not in the policy, the link shows the schema identifier and the **Previously linked field:** path, so that the link can be restored.

#### **1.3.4 Display conditions**

A link to a schema field can have a **Display condition for this link**. Without a condition, the formula is always shown on the linked field. With a condition, the formula is shown only when the values of the form being filled in, or of the document being viewed, match it. For example, a formula that applies only to one project type is shown only when that project type is selected.

To add a condition, open the link and click **Add display condition**:

<figure><img src="../../../../.gitbook/assets/ui-formula-editor-display-condition.png" alt="A link with its display condition: IF the Project type equals Reforestation"><figcaption></figcaption></figure>

1. Choose **IF** for a single rule, **IF ALL** when all rules must match, or **IF ANY** when one rule is enough. Use **Add condition row** to add rules to **IF ALL** and **IF ANY**.
2. In each rule, select a field of the linked schema or of its sub-schemas, the comparison, and the value.

The trash button removes the condition. A link with a condition shows the **has condition** tag. Selecting another schema for a link removes its condition, because the condition refers to the fields of the previous schema; changing the field path within the same schema keeps it.

#### **1.3.5 Relationships**

Relationships list the items a formula or text item uses. Their order is the order of the **Where** table that explains the formula on forms. Click **Edit** to change them:

<figure><img src="../../../../.gitbook/assets/ui-formula-editor-relationships.png" alt="The relationships of a formula in edit mode: ordered rows with move and remove buttons, and Add relationship"><figcaption></figcaption></figure>

* Pick another item in a row's list to replace it, or select an item in **Add relationship…** to add it. Both lists search item names and descriptions.
* Drag rows, or use the **Move up** and **Move down** buttons, to change the order. The **Remove** button removes a row.
* Click **Done** when finished.

#### **1.3.6 Source**

The optional **Source** section records where the item comes from in the methodology: **Methodology** (for example `VM0042 v2.1`), **Section**, **Equation** and **Page**. **Apply to all** sets the same methodology on every item of the formula, after a confirmation, and overwrites the methodologies already set. Viewers find the source on the **Info** tab of the View Formula dialog.

### **1.4 Assigning formulas in the Schema Editor**

Formulas can also be linked to a field while the schema is edited. In the [Schema Editor](../../schemas/schema-editor.md), select a field of a schema that belongs to a policy: the right panel has a **Formulas** section, shown to users who can create formulas. The section is not available for help text fields and in schema templates.

* **Save the schema first to assign formulas.** appears for a schema that has not been saved yet.
* **This is a sub-schema – assign formulas from a document schema that uses it.** appears when the open schema is a sub-schema. Formulas link to a field through the document schema that contains it, so open the document schema and drill into the sub-schema field instead.

The section lists the formula items linked to the field, with the name of their formula document. The link icon (**Open this formula in the Formula Editor in a new tab**) opens the item in the Formula Editor. The × button (**Remove from this field**) removes the link; items of published formulas show **Published** and cannot be removed. When the field has no linked items, the section shows **No formulas on this field.**

<figure><img src="../../../../.gitbook/assets/ui-schema-editor-formulas-section.png" alt="The Formulas section of the field properties, listing a linked formula item with the options to assign or create one"><figcaption></figcaption></figure>

* **Assign an existing formula…** lists the variables, formulas and text items of the policy's Draft and Dry Run formula documents, grouped by document, with the field each item is linked to now. Selecting an item adds a link to this field; the item keeps its other links.
* **New formula** creates an empty formula item linked to the field. Enter its **Name**, choose in **Add to** an existing formula document or **New formula document**, and click **Create**. A new document is named after the policy (`<policy name> formulas`). Write the expression afterwards in the Formula Editor.

Assignments made here are marked **unsaved** and are written to the formula documents when the schema is saved. Renaming the key of a field moves its links in Draft and Dry Run formulas to the new key, and deleting a field removes them, also when the schema is saved. The field cards on the canvas show how many formula items are linked to each field.

## **2. Publishing**

Formulas are linked to Policies and are only meaningful in the context of a Policy. The status of a formula decides where it is shown:

* **Draft**: the formula is not shown in policy forms and documents.
* **In Dry Run**: the formula is shown in the forms and documents of its policy, both while the policy runs in Dry Run and once it is published. It can still be edited. **Stop** returns it to Draft.
* **Published**: the formula is shown in the forms and documents of the published policy and can no longer be changed.

Click the status in the Formula Editor and choose **Dry Run** or **Publish**. **Publish** is available only when the policy is published, and asks for confirmation.

Publishing a policy also publishes its formulas. Formulas created after the policy has been published are published separately, from the Formula Editor. In the latter case the Policy archive file will not include the Formula definitions but otherwise will also be fully functional.

<figure><img src="../../../../.gitbook/assets/ui-formulas-status-menu.png" alt="The status menu of a formula in the Formulas list, opened from the Draft status"><figcaption></figcaption></figure>

## **3. Viewing**

Formulas are shown next to the fields they are linked to:

* **Request forms**: under a linked field, a card shows the formula expression (or the text). Click the card to see the item name, its description and the **Where** table, which lists the related items in the order of their **Relationships**, with the value of constants. **Open details** opens the View Formula dialog. Formulas with a display condition appear and disappear as the user fills in the form. Formulas generated from Math Blocks are not shown on request forms.

  <figure><img src="../../../../.gitbook/assets/ui-formula-card-form.png" alt="A field of a request form with its formula card opened: the item name and the Where table of its relationships"><figcaption></figcaption></figure>

* **Documents**: read-only documents show the same cards, filtered by the display conditions against the document values. A field written by a Math Block also has an Fx button (**Formulas**) next to its label, which opens the formulas generated from the Math Block (see [Math Block](../policy-creation/introduction/mathblock.md#id-1.2-visualization-at-policy-runtime)).
* **Tables**: a Table field with declared columns shows an Fx button next to each column header that has a linked formula, in forms and in documents. In documents, cells filled by a Math Block grid have their own Fx button. The button tooltip names the column and, for a cell, the row.

  <figure><img src="../../../../.gitbook/assets/ui-formula-fx-table-column.png" alt="A Table field with the Fx button next to the header of a column that has a linked formula"><figcaption></figcaption></figure>

* **Schema Editor preview**: the **Preview** tab shows the cards of the schema being edited, including assignments not yet saved.

The View Formula dialog shows the linked formulas and provides facilities to navigate through their components. It has these tabs:

* **Diagram**: opens first. It shows the formula components as a graph, with the values of the document; see [Formulas Graphical View](formulas-graphical-view.md).
* **Formulas**: a navigation tree of the formula components, with the details of the selected one. Click a link or a relationship to move to that component. This tab is not shown when the dialog is opened from a request form, because the form has no stored values yet.
* **Files**: the files attached to the formula.
* **Info**: where the formula comes from in the methodology (the **Source** of the item), or **No source information.**

  <figure><img src="../../../../.gitbook/assets/ui-formula-view-info.png" alt="The Info tab of the View Formula dialog: methodology, section, equation and page"><figcaption></figcaption></figure>

## **4. Access**

Policy Author users can create and edit formulas. Formulas are visible to all users who have access to the documents to which formulas are linked.

## **5. Import\Export**

Formula definitions can be exported into a file.

<figure><img src="../../../../.gitbook/assets/image (799).png" alt=""><figcaption></figcaption></figure>

Correspondingly, Formula definitions can be imported from a file with **Import**.

<figure><img src="../../../../.gitbook/assets/image (800).png" alt=""><figcaption></figcaption></figure>

### **5.1 Formula links and schema import**

Importing schemas into a policy can replace existing schemas whose fields are linked to formulas. Guardian warns about the links that would break:

* When the import offers to replace existing schemas, the **Schemas for replace** dialog lists, under each schema, the formula links its replacement would break, for example `Formula "Baseline", item "BE_y": field "emissions.total" will no longer exist in the schema.` A link breaks when its field, its Table column, or a field of its display condition no longer exists. When checked schemas break links, the dialog shows **Replacing the checked schemas will break N formula links. Close this dialog to cancel, or replace and fix the formulas afterwards.**
* After a schema import into a policy (from a file, an IPFS message or an Excel file), and after an Excel file is imported into an existing policy, a warning **Formula links are invalid after schema import** lists the links that no longer match the imported schemas. The warning stays until it is closed.

Fix the reported links in the Formula Editor. Links to a field or a column that no longer exists show the **Linked field not found – it may have been renamed or deleted** warning there.

API clients get the same lists: `POST /schemas/import/schemas/duplicates` returns them in `formulaWarnings` when the request includes the imported `schemas`, and the results of the import tasks contain a `formulaWarnings` list.
