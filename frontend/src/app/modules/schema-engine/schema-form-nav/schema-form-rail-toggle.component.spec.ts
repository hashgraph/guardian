import { ComponentFixture, TestBed } from '@angular/core/testing';
import { TooltipModule } from 'primeng/tooltip';
import { RailToggleComponent } from '../rail-toggle/rail-toggle.component';
import { SCHEMA_FORM_RAIL_HIDDEN } from './schema-form-nav.component';
import { SchemaFormRailState } from './schema-form-rail-state.service';
import { SchemaFormRailToggleComponent } from './schema-form-rail-toggle.component';

describe('SchemaFormRailToggleComponent', () => {
    let fixture: ComponentFixture<SchemaFormRailToggleComponent>;
    let state: SchemaFormRailState;
    const button = (): HTMLButtonElement | null => fixture.nativeElement.querySelector('button');

    beforeEach(async () => {
        localStorage.removeItem(SCHEMA_FORM_RAIL_HIDDEN);
        await TestBed.configureTestingModule({
            declarations: [SchemaFormRailToggleComponent, RailToggleComponent],
            imports: [TooltipModule],
            providers: [SchemaFormRailState],
        }).compileComponents();
        state = TestBed.inject(SchemaFormRailState);
        fixture = TestBed.createComponent(SchemaFormRailToggleComponent);
        fixture.detectChanges();
    });

    afterEach(() => localStorage.removeItem(SCHEMA_FORM_RAIL_HIDDEN));

    it('renders nothing while no nav can show its rail', () => {
        expect(button()).toBeNull();
    });

    it('shows "Hide sections" once a rail is available and toggles the state', () => {
        state.setAvailable({}, true);
        fixture.detectChanges();
        expect(button()!.getAttribute('aria-label')).toBe('Hide sections');
        button()!.click();
        fixture.detectChanges();
        expect(state.hidden).toBe(true);
        expect(button()!.getAttribute('aria-label')).toBe('Show sections');
    });
});
