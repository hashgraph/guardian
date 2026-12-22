import { Component } from '@angular/core';
import { DynamicDialogConfig, DynamicDialogRef } from 'primeng/dynamicdialog';

/**
 * Confirmation of the removal of a data source. It closes with `Delete` or `Cancel`.
 */
@Component({
    selector: 'app-data-source-delete-dialog',
    templateUrl: './data-source-delete-dialog.component.html',
    styleUrls: ['./data-source-delete-dialog.component.scss'],
    standalone: false
})
export class DataSourceDeleteDialogComponent {
    public header: string;
    public text: string;
    /**
     * Tags of the blocks that use the data source
     */
    public blocks: string[];

    constructor(
        private ref: DynamicDialogRef,
        private config: DynamicDialogConfig
    ) {
        this.header = this.config.data?.header || '';
        this.text = this.config.data?.text || '';
        this.blocks = this.config.data?.blocks || [];
    }

    public onCancel(): void {
        this.ref.close('Cancel');
    }

    public onDelete(): void {
        this.ref.close('Delete');
    }
}
