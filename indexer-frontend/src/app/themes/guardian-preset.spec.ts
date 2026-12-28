import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { FormsModule } from '@angular/forms';
import { AutoCompleteModule } from 'primeng/autocomplete';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { SelectModule } from 'primeng/select';
import { SelectButtonModule } from 'primeng/selectbutton';
import { TextareaModule } from 'primeng/textarea';
import { appConfig } from '../app.config';

@Component({
    template: `
        <input pInputText>
        <textarea pTextarea></textarea>
        <p-select />
        <p-autocomplete [multiple]="true" [typeahead]="false" />
        <button pButton class="p-button-outlined">Cancel</button>
        <p-selectButton [options]="['count', 'graph']" [(ngModel)]="view" />
    `,
    imports: [
        FormsModule,
        AutoCompleteModule,
        ButtonModule,
        InputTextModule,
        SelectModule,
        SelectButtonModule,
        TextareaModule
    ]
})
class ControlsComponent {
    public view = 'count';
}

describe('Look of the fields and the buttons', () => {
    const primaryColor = 'rgb(65, 105, 226)';
    const root = document.documentElement;
    const fields = {
        'a text field': 'input.p-inputtext',
        'a text area': '.p-textarea',
        'a select': '.p-select',
        'the keywords': '.p-autocomplete-input-multiple'
    };

    let page: HTMLElement;

    const look = (selector: string) => getComputedStyle(page.querySelector(selector)!);

    beforeEach(() => {
        root.style.setProperty('--primary-color', primaryColor);
        TestBed.configureTestingModule({ providers: appConfig.providers });
        const fixture = TestBed.createComponent(ControlsComponent);
        fixture.detectChanges();
        page = fixture.nativeElement;
    });

    afterEach(() => {
        root.style.removeProperty('--primary-color');
    });

    for (const [name, selector] of Object.entries(fields)) {
        it(`draws ${name} with the corners of the main interface and without a shadow`, () => {
            expect(look(selector).borderRadius).toBe('8px');
            expect(look(selector).boxShadow).toBe('none');
        });
    }

    it('keeps the height of the fields', () => {
        const space = 0.75 * parseFloat(getComputedStyle(root).fontSize);

        for (const selector of ['input.p-inputtext', '.p-textarea', '.p-select-label']) {
            expect(parseFloat(look(selector).paddingTop)).toBe(space);
            expect(parseFloat(look(selector).paddingBottom)).toBe(space);
        }
    });

    it('keeps the smaller corners of the buttons', () => {
        expect(look('.p-button').borderRadius).toBe('6px');
        expect(look('.p-togglebutton:first-child').borderTopLeftRadius).toBe('6px');
        expect(look('.p-togglebutton:last-child').borderTopRightRadius).toBe('6px');
    });

    it('draws an outlined button in one colour', () => {
        expect(look('.p-button-outlined').color).toBe(primaryColor);
        expect(look('.p-button-outlined').borderTopColor).toBe(primaryColor);
    });
});
