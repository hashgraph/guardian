import { ComponentFixture, TestBed } from '@angular/core/testing';
import { TooltipModule } from 'primeng/tooltip';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { RailToggleComponent } from './rail-toggle.component';

describe('RailToggleComponent', () => {
    let fixture: ComponentFixture<RailToggleComponent>;
    let button: () => HTMLButtonElement;

    beforeEach(() => {
        TestBed.configureTestingModule({
            declarations: [RailToggleComponent],
            imports: [TooltipModule],
        });
        fixture = TestBed.createComponent(RailToggleComponent);
        button = () => fixture.nativeElement.querySelector('button');
    });

    it('labels the button after the rail and its state', () => {
        fixture.componentRef.setInput('rail', 'workflow');
        fixture.detectChanges();
        expect(button().getAttribute('aria-label')).toBe('Hide workflow');
        expect(button().getAttribute('aria-expanded')).toBe('true');

        fixture.componentRef.setInput('rail', 'sections');
        fixture.componentRef.setInput('expanded', false);
        fixture.detectChanges();
        expect(button().getAttribute('aria-label')).toBe('Show sections');
        expect(button().getAttribute('aria-expanded')).toBe('false');
    });

    it('emits toggled on click', () => {
        const spy = vi.fn();
        fixture.componentInstance.toggled.subscribe(spy);
        fixture.detectChanges();
        button().click();
        expect(spy).toHaveBeenCalledTimes(1);
    });
});
