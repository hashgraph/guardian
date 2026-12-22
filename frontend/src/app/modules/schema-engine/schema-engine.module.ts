import { TableFormulaButtonComponent } from '../common/table-dialog/table-formula-button.component';
import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule, ReactiveFormsModule } from '@angular/forms';
import { ClipboardModule } from '@angular/cdk/clipboard';
import { CodemirrorModule } from '@ctrl/ngx-codemirror';
import { GeojsonTypeComponent } from './geojson-type/geojson-type.component';
//Modules
import { MaterialModule } from '../common/material.module';
import { CommonComponentsModule } from '../common/common-components.module';
import { ArtifactEngineModule } from '../artifact-engine/artifact-engine.module';
import { DynamicDialogModule } from 'primeng/dynamicdialog';
import { DialogModule } from 'primeng/dialog';
import { AgGridModule } from 'ag-grid-angular';
//Components
import { SchemaFormComponent } from './schema-form/schema-form.component';
import { ImportSchemaDialog } from './import-schema/import-schema-dialog.component';
import { SchemaFormViewComponent } from './schema-form-view/schema-form-view.component';
import { FormTextareaComponent } from './schema-form/form-textarea/form-textarea.component';
import { DocumentViewComponent } from './document-view/document-view.component';
import { SetVersionDialog } from './set-version-dialog/set-version-dialog.component';
import { VCViewerDialog } from './vc-dialog/vc-dialog.component';
import { VCFullscreenDialog } from './vc-fullscreen-dialog/vc-fullscreen-dialog.component';
import { GeoImageComponent } from './geo-image/geo-image.component';
import { SchemaViewDialog } from './schema-view-dialog/schema-view-dialog.component';
import { ExportSchemaDialog } from './export-schema-dialog/export-schema-dialog.component';
import { ExportPlantUMLDialog } from './export-plantuml-dialog/export-plantuml-dialog.component';
import { EnumEditorDialog } from './enum-editor-dialog/enum-editor-dialog.component';
import { CompareSchemaDialog } from './compare-schema-dialog/compare-schema-dialog.component';
import { ButtonModule } from 'primeng/button';
import { TabsModule } from 'primeng/tabs';
import { InputTextModule } from 'primeng/inputtext';
import { Textarea as InputTextareaModule } from 'primeng/textarea';
import { CheckboxModule } from 'primeng/checkbox';
import { SelectModule } from 'primeng/select';
import { DatePickerModule } from 'primeng/datepicker';
import { RadioButtonModule } from 'primeng/radiobutton';
import { ServiceUnavailableDialog } from './service-unavailable-dialog/service-unavailable-dialog.component';
import { SchemaFormDialog } from './schema-form-dialog/schema-form-dialog.component';
import { SchemaTreeComponent } from './schema-tree/schema-tree.component';
import { CopySchemaDialog } from './copy-schema-dialog/copy-schema-dialog';
import { AngularSvgIconModule } from 'angular-svg-icon';
import { SentinelHubTypeComponent } from './sentinel-hub-type/sentinel-hub-type.component';
import { TooltipModule } from 'primeng/tooltip';
import { PopoverModule } from 'primeng/popover';
import { AccordionModule } from 'primeng/accordion';
import { TableModule } from 'primeng/table';
import { DateTimeComponent } from './schema-form/controls/date-time/date-time.component';
import { FormulasModule } from '../formulas/formulas.module';
import { TruncateTooltipDirective } from '../formulas/truncate-tooltip.directive';
import { DialogService } from 'primeng/dynamicdialog';
import { GuardianDialogService } from '../../services/guardian-dialog.service';
import { SchemaFormRootComponent } from './schema-form-root/schema-form-root.component';
import { UploadGeoDataDialog } from './upload-geo-data-dialog/upload-geo-data-dialog.component';
import {TableFieldComponent} from './table-field/table-field.component';
import {TableViewerComponent} from "./table-viewer/table-viewer.component";
import { SchemaDeleteWarningDialogComponent } from './schema-delete-warning-dialog/schema-delete-warning-dialog.component';
import { SchemaDeleteDialogComponent } from './schema-delete-dialog/schema-delete-dialog.component';
import { IwaUpgradeDialogComponent } from './iwa-upgrade-dialog/iwa-upgrade-dialog.component';
import { SchemaFormRailComponent } from './schema-form-rail/schema-form-rail.component';
import { SchemaFormNavComponent } from './schema-form-nav/schema-form-nav.component';
import { SchemaFormOverviewComponent } from './schema-form-nav/schema-form-overview.component';
import { SchemaFormRingComponent } from './schema-form-nav/schema-form-ring.component';
import { RichTextEditorComponent } from './rich-text-editor/rich-text-editor.component';
import { RichTextClipDirective } from './rich-text-editor/rich-text-clip.directive';
import { SchemaFormRailToggleComponent } from './schema-form-nav/schema-form-rail-toggle.component';
import { RailToggleComponent } from './rail-toggle/rail-toggle.component';
import { HideNotProvidedToggleComponent } from './hide-not-provided-toggle/hide-not-provided-toggle.component';

@NgModule({
    declarations: [
        RailToggleComponent,
        SchemaFormRailToggleComponent,
        SchemaFormComponent,
        CopySchemaDialog,
        ImportSchemaDialog,
        SchemaFormViewComponent,
        FormTextareaComponent,
        DocumentViewComponent,
        SetVersionDialog,
        VCViewerDialog,
        VCFullscreenDialog,
        GeoImageComponent,
        SchemaViewDialog,
        ExportSchemaDialog,
        ExportPlantUMLDialog,
        EnumEditorDialog,
        CompareSchemaDialog,
        SchemaDeleteWarningDialogComponent,
        SchemaDeleteDialogComponent,
        IwaUpgradeDialogComponent,
        GeojsonTypeComponent,
        UploadGeoDataDialog,
        SentinelHubTypeComponent,
        ServiceUnavailableDialog,
        SchemaTreeComponent,
        SchemaFormDialog,
        DateTimeComponent,
        SchemaFormRootComponent,
        TableFieldComponent,
        TableViewerComponent,
        SchemaFormRailComponent,
        SchemaFormNavComponent,
        SchemaFormOverviewComponent,
        SchemaFormRingComponent,
        RichTextEditorComponent,
        RichTextClipDirective,
        HideNotProvidedToggleComponent
    ],
    imports: [
        TableFormulaButtonComponent,
        CommonModule,
        FormsModule,
        ReactiveFormsModule,
        CommonComponentsModule,
        MaterialModule,
        ClipboardModule,
        CodemirrorModule,
        ArtifactEngineModule,
        ButtonModule,
        TabsModule,
        InputTextModule,
        InputTextareaModule,
        CheckboxModule,
        SelectModule,
        DatePickerModule,
        TooltipModule,
        PopoverModule,
        RadioButtonModule,
        AccordionModule,
        TableModule,
        FormulasModule,
        AngularSvgIconModule.forRoot(),
        DynamicDialogModule,
        DialogModule,
    ],
    exports: [
        RailToggleComponent,
        SchemaFormRailToggleComponent,
        TruncateTooltipDirective,
        SchemaFormComponent,
        ImportSchemaDialog,
        SchemaFormViewComponent,
        DocumentViewComponent,
        SetVersionDialog,
        VCViewerDialog,
        VCFullscreenDialog,
        GeoImageComponent,
        ExportSchemaDialog,
        SchemaFormDialog,
        SchemaFormRootComponent,
        SchemaFormRailComponent,
        SchemaFormNavComponent,
        SchemaFormOverviewComponent,
        SchemaFormRingComponent,
        RichTextEditorComponent,
        RichTextClipDirective
    ],
    providers: [
        { provide: DialogService, useClass: GuardianDialogService }
    ],
})
export class SchemaEngineModule {
}
