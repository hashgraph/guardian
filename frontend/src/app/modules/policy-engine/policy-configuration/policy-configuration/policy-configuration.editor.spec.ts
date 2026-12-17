import { ChangeDetectorRef, Component, inject, ViewChild } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { FormsModule } from '@angular/forms';
import { CodemirrorComponent, CodemirrorModule } from '@ctrl/ngx-codemirror';
import '../../policy-lang-modes/policy-json-lang.mode';
import '../../policy-lang-modes/policy-yaml-lang.mode';
import { PolicyConfigurationComponent } from './policy-configuration.component';

const blocks = Array.from({ length: 2000 }, (_, i) => `block${i}`);
const json = JSON.stringify(blocks, null, 2);
const yaml = blocks.map(block => `- ${block}`).join('\n');

// Render just the policy tab, recreating the editor on each format change.
@Component({
    imports: [CodemirrorModule, FormsModule],
    template: `
        <div class="policy-configuration" style="height: 400px">
            <div class="pc-tabs minimized-tabs">
                <div class="pc-tabs-content">
                    @for (format of [policy.currentView]; track format) {
                        @if (format !== 'blocks') {
                            <div class="textarea-code">
                                <ngx-codemirror [options]="policy.codeMirrorOptions" [ngModel]="policy.code" />
                            </div>
                        }
                    }
                </div>
            </div>
        </div>
    `,
    styleUrls: ['./policy-configuration.component.scss', '../../../../app.component.scss']
})
class PolicyEditorHost {
    readonly policy = Object.assign(Object.create(PolicyConfigurationComponent.prototype), {
        currentView: 'blocks',
        loading: false,
        changeDetector: inject(ChangeDetectorRef),
        openFolder: { getJSON: () => blocks },
        codeViewPosition: {},
        codeMirrorOptions: { viewportMargin: 50, lineWrapping: true },
        policyViewConvert: { convert: async (op: string) => op === 'jsonToYaml' ? yaml : json }
    });

    @ViewChild(CodemirrorComponent) set editor(editor: CodemirrorComponent | undefined) {
        this.policy.codeEditor = editor;
    }

    async switchTo(format: 'json' | 'yaml') {
        this.policy.onView(format);
        await vi.waitFor(() => {
            expect(this.policy.loading).toBe(false);
            expect(this.policy.currentView).toBe(format);
        });
        const editor: CodemirrorComponent = this.policy.codeEditor;
        return editor.codeMirror!;
    }
}

describe('Large policy editor', () => {
    function openPolicy() {
        const fixture = TestBed.createComponent(PolicyEditorHost);
        fixture.detectChanges();
        return fixture.componentInstance;
    }

    for (const format of ['json', 'yaml'] as const) {
        it(`keeps the full ${format} document accessible while rendering only the viewport and buffer`, async () => {
            const editor = await openPolicy().switchTo(format);
            expect(editor.getValue()).toBe(format === 'json' ? json : yaml);
            expect(editor.getViewport().to).toBeLessThan(200);
            editor.scrollIntoView({ line: editor.lastLine(), ch: 0 });
            expect(editor.getViewport().from).toBeGreaterThan(0);
        });
    }

    it('restores independent scroll positions for JSON and YAML', async () => {
        const host = openPolicy();
        (await host.switchTo('json')).scrollTo(0, 420);
        (await host.switchTo('yaml')).scrollTo(0, 80);
        expect((await host.switchTo('json')).getScrollInfo().top).toBe(420);
        expect((await host.switchTo('yaml')).getScrollInfo().top).toBe(80);
    });

    it('leaves the current editor in place when conversion fails', async () => {
        const host = openPolicy();
        (await host.switchTo('yaml')).scrollTo(0, 80);
        const editor = await host.switchTo('json');
        editor.scrollTo(0, 420);
        host.policy.policyViewConvert.convert = async () => { throw new Error('Invalid JSON'); };

        host.policy.onView('yaml');
        await vi.waitFor(() => expect(host.policy.loading).toBe(false));
        expect(host.policy.currentView).toBe('json');
        expect(host.policy.errors).toEqual(['Invalid JSON']);
        expect(editor.getScrollInfo().top).toBe(420);
    });
});
