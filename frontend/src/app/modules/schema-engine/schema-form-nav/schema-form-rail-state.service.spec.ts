import { SchemaFormRailState } from './schema-form-rail-state.service';
import { SCHEMA_FORM_RAIL_HIDDEN } from './schema-form-nav.component';

describe('SchemaFormRailState', () => {
    beforeEach(() => localStorage.removeItem(SCHEMA_FORM_RAIL_HIDDEN));
    afterEach(() => localStorage.removeItem(SCHEMA_FORM_RAIL_HIDDEN));

    it('flips, stores and announces the hidden flag', () => {
        const state = new SchemaFormRailState();
        const changes = vi.fn();
        state.changes$.subscribe(changes);
        expect(state.hidden).toBe(false);
        state.toggle();
        expect(state.hidden).toBe(true);
        expect(localStorage.getItem(SCHEMA_FORM_RAIL_HIDDEN)).toBe('true');
        expect(changes).toHaveBeenCalledTimes(1);
        expect(new SchemaFormRailState().hidden).toBe(true);
    });

    it('is available while at least one nav reports its rail', () => {
        const state = new SchemaFormRailState();
        const a = {};
        const b = {};
        expect(state.railAvailable).toBe(false);
        state.setAvailable(a, true);
        state.setAvailable(b, true);
        state.setAvailable(a, false);
        expect(state.railAvailable).toBe(true);
        state.setAvailable(b, false);
        expect(state.railAvailable).toBe(false);
    });
});
