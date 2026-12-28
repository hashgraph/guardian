import { Component } from '@angular/core';
import { DynamicDialogConfig } from 'primeng/dynamicdialog';

export interface DialogData {
    data: string;
}

@Component({
    selector: 'app-data-dialog',
    templateUrl: './data-dialog.html',
    styleUrl: './data-dialog.scss',
    standalone: true,
    imports: []
})
export class DataDialog {
    public text?: string;

    constructor(
        public config: DynamicDialogConfig<DialogData>,
    ) {
        this.text = config.data?.data;
    }
}
