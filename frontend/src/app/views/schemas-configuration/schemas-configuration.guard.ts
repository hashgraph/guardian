import { CanDeactivateFn } from '@angular/router';
import { SchemasConfigurationShellComponent } from './schemas-configuration-shell.component';

/** Asks before leaving the schema editor with unsaved changes. */
export const schemasConfigurationLeaveGuard: CanDeactivateFn<SchemasConfigurationShellComponent> =
    (component) => component.canLeave();
