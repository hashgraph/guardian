import { Component, ElementRef, ViewChild } from '@angular/core';
import { DialogService, DynamicDialogConfig, DynamicDialogRef } from 'primeng/dynamicdialog';
import { SchemaFormViewComponent } from '@components/schema-form-view/schema-form-view.component';
import { CommentsComponent } from '@components/comments/comments.component';

@Component({
    standalone: true,
    selector: 'vc-fullscreen-dialog',
    templateUrl: './vc-fullscreen-dialog.component.html',
    styleUrls: ['./vc-fullscreen-dialog.component.scss'],
    imports: [
        SchemaFormViewComponent,
        CommentsComponent
    ]
})
export class VCFullscreenDialog {
    @ViewChild(SchemaFormViewComponent) private form?: SchemaFormViewComponent;

    public loading = true;
    public title: string;
    public schema: any;
    public credentialSubject: any;
    public analytics: unknown;
    public formulasResults: any | null;
    public targetId: string;
    public discussionId: string;
    public discussion: any;
    public key: string;
    public privateFields = {
        '@context': true,
        'type': true,
        'policyId': true,
        'ref': true
    };

    constructor(
        public ref: DynamicDialogRef,
        public config: DynamicDialogConfig,
        private dialogService: DialogService,
        private el: ElementRef
    ) {
        this.title = this.config.data?.title;
        this.schema = this.config.data?.schema;
        this.credentialSubject = this.config.data?.credentialSubject;
        this.analytics = this.config.data?.analytics;
        this.formulasResults = this.config.data?.formulasResults;

        this.targetId = this.config.data?.targetId;
        this.discussionId = this.config.data?.discussionId;
        this.discussion = this.config.data?.discussion;
        this.key = this.config.data?.key;
    }

    ngOnInit() {

    }

    ngOnDestroy() {
    }

    public onClose(): void {
        this.ref.close(null);
    }

    public onLinkField($event: any) {
        setTimeout(() => {
            this.form?.openField($event);
            this.el.nativeElement
                ?.querySelector('.form')
                ?.querySelector(`[field-id="${$event}"]`)
                ?.scrollIntoView();
        }, 0);
    }
}
