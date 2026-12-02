---
tags:
  - concept
  - tag: new
    primary: true
---

# GeoJSON Field

A GeoJSON field holds the locations of a document - points, lines and polygons - in the standard GeoJSON format. A schema author adds it by choosing **GeoJSON** as the field type, and a user fills it in the document form by importing a `.geojson`, `.json`, `.kml` or `.kmz` file or by entering shapes manually.

#### The problem it solves

Almost every carbon project is tied to a place: a forest plot, a field, a project boundary. Stored as text or as a plain file, such a place cannot be checked, shown on a map, or read by another program. The GeoJSON field stores the location in a standard format, so Guardian can check it and draw it, and the Indexer and other programs can read it.

#### How it works

**The schema author decides which shapes are allowed.** Under **GeoJSON types** in the field settings, the author can pick the types the field accepts, for example only `Polygon`. This is stored in the field property `availableOptions`. With no choice made, every type is allowed.

**The form shows the value; a dialog edits it.** A filled field shows the shapes on a map with a short summary, such as `2 shapes · 1 polygon · 7 points`. The shapes are added and changed in a dialog with a preview map, and the field changes only when the dialog is saved. A value above the shape or point preview limit cannot be edited in the browser: the field still shows it, adds its size to the summary, and can only be cleared. The same applies to a value from a file uploaded without preview.

**A user can add locations in two ways.**

* **Import a file.** A `.geojson`, `.json`, `.kml` or `.kmz` file is read in the browser. Its shapes are candidates on the map, and only the shapes the user picks become the field's value. A field links to one file.
* **Enter manually.** Each shape is entered as a type and its coordinates. Clicking an empty part of the map adds a point to the first shape (for a Point, it moves the point).

**Files are checked when they are chosen.** Guardian reads the whole file. A GeoJSON file must follow the GeoJSON standard (RFC 7946), and a KML or KMZ file must be well-formed; otherwise the file is refused. From a KMZ, Guardian reads `doc.kml`, or else the first `.kml` at the root of the archive. A KML or KMZ file may link to external content (`NetworkLink`); this content is not imported, and the user can continue with the rest of the file. The server checks the file again when a document is submitted, including through the API.

**The value is checked before it is saved.** A shape of a type the field does not allow cannot be saved, even when it comes from a file. Coordinates must be valid longitude and latitude. A polygon ring must have at least 3 distinct points, no repeated points, no crossing, touching or overlapping edges and a nonzero area; holes must lie inside the outer ring and must not touch or lie inside each other. The dialog lists these errors and cannot be saved until they are fixed. A value stored with such an error, for example from a draft or through the API, shows it under the field, and the document is not created until it is fixed.

**Imported files are checked against size and complexity limits.** A browser cannot draw a very large file without freezing, so every file is compared with five limits before anything is drawn:

| Limit | Default | Applies to |
| --- | --- | --- |
| Preview size, GeoJSON | 5 MB | `.geojson` and `.json` files |
| Preview size, KML and KMZ | 10 MB | `.kml` files, and the uncompressed KML inside a `.kmz` |
| Maximum file size | 100 MB | every file, and for KMZ both the archive and the KML inside it |
| Shapes in preview | 1,500 | every file |
| Points in preview | 20,000 | every file |

A file above the maximum size is refused; the server checks the same maximum again when the document is submitted. A file above a preview limit can still be uploaded without preview: it is not drawn, and the map shows only the first point of the first shape of an allowed type, which the user can put into the value. A file with no coordinates, or with no shape of an allowed type, is refused.

**An imported file is kept with the document.** Until the form is submitted, the file stays in the user's browser, so reloading the page or saving a draft does not lose it. When the document is created, Guardian stores the whole uploaded file in its database and, outside Dry Run, also in IPFS, separately from the document. The document's field holds the selected shapes with all their coordinates - or one point, for a file without preview - plus a link to that file. The value stays ordinary GeoJSON, so a program that does not know about the link still reads it correctly. Guardian never changes the file itself: GeoJSON and KML files are stored compressed only to save space, KMZ files are already compressed and are stored as they are, and a download always returns the uploaded file byte for byte.

**The field is shown on a map when the document is read.** In the read-only document view, Guardian draws the stored shapes, and the field's shapes can be downloaded as a GeoJSON file. When the value came from an imported file, the original file can be downloaded too, under its original name and format (`.geojson`, `.json`, `.kml` or `.kmz`). The Indexer shows the value as GeoJSON text and, for a value from an imported file, offers the original file for download.

#### Configuring the limits

The limits are environment variables of the Guardian services. Set them in `configs/.env.<GUARDIAN_ENV>.guardian.system` (Docker), or in the `.env` files of api-gateway and policy-service when the services run natively, with the same `GEOSPATIAL_MAX_FILESIZE_MB` in both: api-gateway gives all five to the browser, and policy-service checks the maximum file size again on submit. A missing, empty, non-numeric, zero or negative value falls back to the default.

| Variable | Default |
| --- | --- |
| `GEOJSON_PREVIEW_MAX_FILESIZE_MB` | `5` |
| `KML_PREVIEW_MAX_FILESIZE_MB` | `10` |
| `GEOSPATIAL_MAX_FILESIZE_MB` | `100` |
| `GEOSPATIAL_PREVIEW_MAX_FEATURES` | `1500` |
| `GEOSPATIAL_PREVIEW_MAX_POINTS` | `20000` |

The browser reads the current values from `GET /settings/geospatial-limits`, so a change applies to the form after the services restart, with no frontend rebuild.

**Log entries.** When policy-service checks a geospatial file on submit (a new or changed value), it writes an Error entry for every refused file, a Warning entry for a file with `NetworkLink` content and an Info entry for a file accepted without preview. With `LOG_LEVEL=debug` it also writes a Debug entry for every file it checks: file name, format, policy, number of shapes and points, and file size (uncompressed, and compressed or archive size). On the **Logs** page, set **Message Type** to **Debug** to see these entries.

#### Key distinctions

* **The field value and the original file are two different things.** The value holds the shapes the user picked or entered. The original file holds everything the user uploaded. They can differ, and both can be downloaded.
* **A preview limit is not an upload limit.** Above a preview limit the file is still accepted - it is only not drawn. Of the five limits, only the maximum file size refuses a file.
* **The point of a file without preview is accepted in any field.** Even in a field that allows only `Polygon`, the first point of the file is accepted, because it is taken from a shape of an allowed type and marks where the file lies. Shapes the user adds are checked as usual.
* **For KMZ, the uncompressed size counts.** A small archive can hold a very large KML. Both the archive and the KML inside it must be under the maximum.
* **A value that was entered manually has no original file.** Neither does a document saved before original files were stored. Such a value is drawn, checked and downloaded as GeoJSON, with no **Download original file** button.
* **The drawable file size depends on device resources.** The defaults keep the map responsive on a typical device. Raising them lets larger files be drawn, but the real limit depends on the memory and performance of the user's device.

#### Related

* Task: [Fill in a GeoJSON Field](fill-in-geojson-field.md)
* Reference: [Available Schema Types](../../available-schema-types.md) - every schema field type, including GeoJSON.
