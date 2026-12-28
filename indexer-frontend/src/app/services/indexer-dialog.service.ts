import { Injectable, Type } from '@angular/core';
import { DialogService, DynamicDialogConfig, DynamicDialogRef } from 'primeng/dynamicdialog';

@Injectable()
export class IndexerDialogService extends DialogService {
    public override open<T, DataType = any, InputValuesType extends Record<string, any> = {}>(
        componentType: Type<T>,
        config: DynamicDialogConfig<DataType, InputValuesType>
    ): DynamicDialogRef<T> | null {
        return super.open(componentType, { closable: true, draggable: false, resizable: false, ...config });
    }
}
