import { Component, ViewEncapsulation } from '@angular/core';
import { DialogService } from 'primeng/dynamicdialog';
import { RequestConfigComponent } from '../request-config/request-config.component';

/**
 * Settings for block of 'requestVcDocumentBlockAddon' type.
 * The preset mappings and conditions work as in the request block, so the logic is inherited.
 */
@Component({
    selector: 'request-addon-config',
    templateUrl: './request-addon-config.component.html',
    styleUrls: ['./request-addon-config.component.scss', '../request-config/request-config.component.scss'],
    encapsulation: ViewEncapsulation.Emulated,
    standalone: false
})
export class RequestAddonConfigComponent extends RequestConfigComponent {
    public override idTypeOptions = [
        { label: '', value: '' },
        { label: 'DID (New DID)', value: 'DID' },
        { label: 'UUID (New UUID)', value: 'UUID' },
        { label: 'Owner (Owner DID)', value: 'OWNER' }
    ];

    public override accountTypes = [
        { label: '', value: '' },
        { label: 'Pre-set user account', value: 'preset' },
        { label: 'Current user account', value: 'current' },
    ];

    constructor(dialogService: DialogService) {
        super(dialogService);
    }

    /** The addon has no page or edit settings. */
    protected override applyDefaults() { }
}
