import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { provideRouter } from '@angular/router';
import { provideTransloco, TRANSLOCO_LOADER, TranslocoService } from '@jsverse/transloco';
import { UIChart } from 'primeng/chart';
import { Subject } from 'rxjs';
import en from '../../../assets/i18n/en.json';
import { StatCardComponent } from './stat-card.component';

describe('StatCardComponent', () => {
    let fixture: ComponentFixture<StatCardComponent>;
    let texts: Subject<typeof en>;

    const options = () =>
        Array.from<HTMLElement>(fixture.nativeElement.querySelectorAll('.sub-tabs .p-togglebutton'));

    const labels = () => options().map((option) => option.textContent!.trim());

    const stat = (tabLabel: string, count: number) => ({
        label: 'stat.projects_issuance',
        count,
        upcount: 0,
        tabLabel,
        chartData: { labels: ['2026-01-01', '2026-01-02'], data: [1, count], datasets: [] }
    });

    const showNumbers = () => {
        fixture.componentRef.setInput('statData', [
            stat('stat.total_fungible', 100),
            stat('stat.total_serialized', 20)
        ]);
        fixture.detectChanges();
    };

    const openGraph = () => {
        fixture.nativeElement.querySelectorAll('.card-title .p-togglebutton')[1].click();
        fixture.detectChanges();
    };

    const axisTitles = () => {
        const { x, y } = fixture.debugElement.query(By.directive(UIChart)).componentInstance.chart.options.scales;
        return [x.title.text, y.title.text];
    };

    const sendTexts = () => {
        texts.next(en);
        texts.complete();
    };

    beforeEach(() => {
        texts = new Subject();
        TestBed.configureTestingModule({
            imports: [StatCardComponent],
            providers: [
                provideRouter([]),
                provideTransloco({ config: { availableLangs: ['en'], defaultLang: 'en' } }),
                { provide: TRANSLOCO_LOADER, useValue: { getTranslation: () => texts } }
            ]
        });
        fixture = TestBed.createComponent(StatCardComponent);
    });

    it('names both parts of the switch when the texts arrive after the numbers', () => {
        showNumbers();
        sendTexts();
        fixture.detectChanges();

        expect(labels()).toEqual([en.stat.total_fungible, en.stat.total_serialized]);
    });

    it('names both parts of the switch when the texts arrive before the numbers', () => {
        TestBed.inject(TranslocoService).load('en').subscribe();
        sendTexts();
        showNumbers();

        expect(labels()).toEqual([en.stat.total_fungible, en.stat.total_serialized]);
    });

    it('shows the number of the chosen part', () => {
        showNumbers();
        sendTexts();
        fixture.detectChanges();

        options()[1].click();
        fixture.detectChanges();

        expect(fixture.nativeElement.querySelector('.card-value__value').getAttribute('data-target')).toBe('20');
    });

    it('names the axes of an open graph when the texts arrive after the numbers', () => {
        showNumbers();
        openGraph();
        sendTexts();
        fixture.detectChanges();

        expect(axisTitles()).toEqual([en.stat.x, en.stat.y]);
    });

    it('names the axes of a graph that is opened after late texts', () => {
        showNumbers();
        sendTexts();
        fixture.detectChanges();
        openGraph();

        expect(axisTitles()).toEqual([en.stat.x, en.stat.y]);
    });

    it('names the axes when the texts arrive before the numbers', () => {
        TestBed.inject(TranslocoService).load('en').subscribe();
        sendTexts();
        showNumbers();
        openGraph();

        expect(axisTitles()).toEqual([en.stat.x, en.stat.y]);
    });
});
