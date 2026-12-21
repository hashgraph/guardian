import { CommonModule } from '@angular/common';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Subject } from 'rxjs';
import { TooltipModule } from 'primeng/tooltip';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PolicyProgressService } from '../../services/policy-progress.service';
import { ProgressTrackerComponent } from './progress-tracker.component';

const STEPS: any[] = [
    { index: 0, level: 1, label: 'Create Account', blockId: 'b0' },
    { index: 1, level: 2, label: 'Waiting for Approval', blockId: 'b1' },
    { index: 2, level: 1, label: 'Project Description', blockId: 'b2' },
    { index: 3, level: 1, label: 'Validation Report', blockId: 'b3' },
    { index: 4, level: 2, label: 'Waiting for VVB', blockId: 'b4' },
];

describe('ProgressTrackerComponent', () => {
    let fixture: ComponentFixture<ProgressTrackerComponent>;
    let progress: any;
    const marks: HTMLElement[] = [];

    function activate(...blockIds: string[]): void {
        for (const id of blockIds) {
            const mark = document.createElement('div');
            mark.setAttribute('block-uuid', id);
            document.body.appendChild(mark);
            marks.push(mark);
        }
        progress.data$.next();
        fixture.detectChanges();
    }

    function railLabels(): string[] {
        const items = fixture.nativeElement.querySelectorAll('.progress-rail .step-item .step-label');
        return Array.from(items).map((el: any) => el.textContent.trim());
    }

    beforeEach(() => {
        progress = {
            data$: new Subject<void>(),
            reach: new Set<string>(),
            stepHasAction(id: string) { return this.reach.has(id); },
            setActiveStep: vi.fn(),
            runStepAction: vi.fn(),
        };
        TestBed.configureTestingModule({
            declarations: [ProgressTrackerComponent],
            imports: [CommonModule, TooltipModule],
            providers: [{ provide: PolicyProgressService, useValue: progress }],
        });
        fixture = TestBed.createComponent(ProgressTrackerComponent);
        fixture.componentInstance.steps = STEPS;
        fixture.detectChanges();
    });

    afterEach(() => {
        marks.splice(0).forEach(mark => mark.remove());
    });

    it('hides a finished step together with its sub-steps', () => {
        activate('b2');
        expect(railLabels()).toEqual(['Project Description', 'Validation Report', 'Waiting for VVB']);
    });

    it('keeps a finished step that can still be opened', () => {
        progress.reach.add('b0');
        activate('b2');
        expect(railLabels()).toEqual(['Create Account', 'Waiting for Approval', 'Project Description', 'Validation Report', 'Waiting for VVB']);
    });

    it('keeps a parent whose own sub-step is the current one', () => {
        activate('b1');
        expect(railLabels()).toContain('Create Account');
        expect(railLabels()).toContain('Waiting for Approval');
    });

    it('gives a kept parent a tooltip that says a stage below is open', () => {
        activate('b1');
        const parent = fixture.componentInstance.visibleSteps.find(step => step.label === 'Create Account')!;
        const tooltip = fixture.componentInstance.getTooltip(parent);
        expect(tooltip).toContain('Has a stage in progress or available');
        expect(tooltip).not.toContain('Not available yet');
    });

    it('shows no "Earlier" legend entry and no tick indicator', () => {
        activate('b2');
        expect(fixture.nativeElement.querySelector('.nav-legend').textContent).not.toContain('Earlier');
        expect(fixture.nativeElement.querySelector('.progress-rail .step-item .ring:not(.dashed)')).toBeNull();
    });

    it('has no hide button in the rail head', () => {
        activate('b2');
        expect(fixture.nativeElement.querySelector('.progress-rail .nav-hide')).toBeNull();
    });

    it('still offers Close in the drawer', () => {
        activate('b2');
        fixture.componentInstance.toggleDrawer();
        fixture.detectChanges();
        const close = fixture.nativeElement.querySelector('.progress-drawer .nav-hide');
        expect(close?.textContent.trim()).toBe('Close');
    });
});
