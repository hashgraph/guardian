import { Component, EventEmitter, OnDestroy, OnInit, Output } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { SchemasConfigurationShellComponent } from './schemas-configuration-shell.component';
import { schemasConfigurationLeaveGuard } from './schemas-configuration.guard';

const events: string[] = [];
let created = 0;

@Component({
    selector: 'app-schemas-configuration',
    template: '',
    standalone: false
})
class EditorStubComponent implements OnInit, OnDestroy {
    @Output() public sync = new EventEmitter<void>();
    public readonly id = ++created;
    public leave = true;

    public ngOnInit(): void {
        events.push(`start ${this.id}`);
    }

    public keepPlace(): void {
        events.push(`keep ${this.id}`);
    }

    public canLeave(): boolean {
        return this.leave;
    }

    public ngOnDestroy(): void {
        events.push(`destroy ${this.id}`);
    }
}

describe('SchemasConfigurationShellComponent', () => {
    beforeEach(async () => {
        events.length = 0;
        created = 0;
        await TestBed.configureTestingModule({
            declarations: [SchemasConfigurationShellComponent, EditorStubComponent],
        }).compileComponents();
    });

    function editors(fixture: any): EditorStubComponent[] {
        return fixture.debugElement.queryAll(By.directive(EditorStubComponent)).map((d: any) => d.componentInstance);
    }

    it('destroys the editor, keeps its place, then starts one new editor on Sync', () => {
        const fixture = TestBed.createComponent(SchemasConfigurationShellComponent);
        fixture.detectChanges();
        const [first] = editors(fixture);

        first.sync.emit();
        fixture.detectChanges();

        const shown = editors(fixture);
        expect(shown.length).toBe(1);
        expect(shown[0]).not.toBe(first);
        expect(events).toEqual(['start 1', 'destroy 1', 'keep 1', 'start 2']);
    });

    it('asks the editor shown after Sync before the route is left', () => {
        const fixture = TestBed.createComponent(SchemasConfigurationShellComponent);
        fixture.detectChanges();
        const [first] = editors(fixture);
        first.sync.emit();
        fixture.detectChanges();
        const [second] = editors(fixture);
        second.leave = false;
        const none: any = null;

        expect(schemasConfigurationLeaveGuard(fixture.componentInstance, none, none, none)).toBe(false);
        second.leave = true;
        expect(schemasConfigurationLeaveGuard(fixture.componentInstance, none, none, none)).toBe(true);
    });
});
