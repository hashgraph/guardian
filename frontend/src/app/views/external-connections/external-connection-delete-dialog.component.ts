import { Component } from '@angular/core';
import { DynamicDialogConfig, DynamicDialogRef } from 'primeng/dynamicdialog';
import { IExternalConnection, IExternalConnectionUsage } from '@guardian/interfaces';
import { canConfirmDelete } from './external-connection-form';

@Component({
    selector: 'app-external-connection-delete-dialog',
    templateUrl: './external-connection-delete-dialog.component.html',
    styleUrls: ['./external-connection-delete-dialog.component.scss'],
    standalone: false
})
export class ExternalConnectionDeleteDialogComponent {
    public connection: IExternalConnection;
    public usedBy: IExternalConnectionUsage[];
    public typed: string = '';

    constructor(
        public ref: DynamicDialogRef,
        public config: DynamicDialogConfig
    ) {
        this.connection = this.config.data.connection;
        this.usedBy = this.connection.usedBy || [];
    }

    public get canDelete(): boolean {
        return canConfirmDelete(this.connection.name, this.usedBy.length, this.typed);
    }

    public statusLabel(item: IExternalConnectionUsage): string {
        return item.status === 'PUBLISH' ? 'published'
            : item.status === 'DRY-RUN' ? 'dry run'
                : item.status === 'DRAFT' ? 'draft'
                    : (item.status || '').toLowerCase();
    }

    public onClose(): void {
        this.ref.close(null);
    }

    public onDelete(): void {
        if (this.canDelete) {
            this.ref.close('Delete');
        }
    }
}
