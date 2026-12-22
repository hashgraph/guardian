import { ChangeDetectorRef, Component, ViewChild } from '@angular/core';
import { Observable } from 'rxjs';
import { SchemasConfigurationComponent } from './schemas-configuration.component';

@Component({
    selector: 'app-schemas-configuration-shell',
    template: `
        @if (shown) {
            <app-schemas-configuration #editor (sync)="recreate()"></app-schemas-configuration>
        }
    `,
    styles: [':host { display: block; position: relative; height: 100%; }'],
    standalone: false
})
export class SchemasConfigurationShellComponent {
    @ViewChild('editor') private editor?: SchemasConfigurationComponent;

    public shown: boolean = true;

    constructor(private readonly cdr: ChangeDetectorRef) {
    }

    public recreate(): void {
        const editor = this.editor;
        this.shown = false;
        this.cdr.detectChanges();
        editor?.keepPlace();
        this.shown = true;
    }

    public canLeave(): Observable<boolean> | boolean {
        return this.editor ? this.editor.canLeave() : true;
    }
}
