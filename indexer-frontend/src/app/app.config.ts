// _DEV
import { StatusService } from '@dev/services/status.service';
import { LogsService } from '@dev/services/logs.service';

//
import { ApplicationConfig, isDevMode, provideZoneChangeDetection } from '@angular/core';
import { provideRouter } from '@angular/router';
import { routes } from './app.routes';
import { provideHttpClient } from '@angular/common/http';
import { provideEchartsCore } from 'ngx-echarts';
import { provideTransloco } from '@jsverse/transloco';
import { TranslocoHttpLoader } from './transloco-loader';
import { SearchService } from '@services/search.service';
import { EntitiesService } from '@services/entities.service';
import { FiltersService } from '@services/filters.service';
import { LandingService } from '@services/landing.service';
import { SettingsService } from '@services/settings.service';
import { IndexerDialogService } from '@services/indexer-dialog.service';
import { DialogService } from 'primeng/dynamicdialog';
import { providePrimeNG } from 'primeng/config';
import { GuardianPreset } from './themes/guardian-preset';

export const appConfig: ApplicationConfig = {
    providers: [
        StatusService,
        LogsService,
        SearchService,
        EntitiesService,
        FiltersService,
        LandingService,
        SettingsService,
        { provide: DialogService, useClass: IndexerDialogService },
        provideZoneChangeDetection(),
        provideHttpClient(),
        provideRouter(routes),
        providePrimeNG({
            theme: {
                preset: GuardianPreset,
                options: {
                    cssLayer: {
                        name: 'primeng',
                        order: 'app-styles, primeng'
                    },
                    darkModeSelector: false
                }
            },
            pt: {
                chip: {
                    removeIcon: { tabindex: null, 'aria-hidden': true }
                }
            }
        }),
        provideEchartsCore({ echarts: () => import('echarts') }),
        provideHttpClient(),
        provideTransloco({
            config: {
                availableLangs: ['en'],
                defaultLang: 'en',
                // reRenderOnLangChange: true,
                prodMode: !isDevMode(),
            },
            loader: TranslocoHttpLoader
        }),
    ]
};
