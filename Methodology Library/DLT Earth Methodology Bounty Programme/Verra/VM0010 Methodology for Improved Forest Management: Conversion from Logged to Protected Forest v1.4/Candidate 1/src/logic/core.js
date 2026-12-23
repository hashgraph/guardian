/**
 * VM0010 v1.4 calculation library, with the corrections that Verra requires for v1.4:
 *   C1  Correction to VM0010 v1.2 - v1.4, updated 11 June 2026: no averaging of the baseline over the crediting period.
 *   C2  Corrections and Clarifications to VM0010 v1.3 and v1.4, 4 September 2026: C_FUEL is in tCO2e (Eqs 12, 37),
 *       Eq (26) covers all years, the grouping of Eqs (40) and (41), and no exclusion where VM0045 is applicable.
 *
 * Every credited quantity is derived here from the harvest plan, the inventory and the monitored data.
 * Where the published text leaves an index or a time step open, the reading that is used is marked INT-n and
 * explained in README.md, "Interpretation of the methodology".
 *
 * Units: tC/ha for stocks per area, tCO2e for all annual and cumulative results.
 */
const VM0010 = (function () {
    const TO_CO2 = 44 / 12;
    const SLASH_YEARS = 10;     // section 8.1.2: ten-year linear decay of dead wood
    const PRODUCT_YEARS = 20;   // section 8.1.3: twenty-year linear decay of retired wood products
    const NO_DEDUCTION = 0.15;  // section 8.5
    const SAMPLING_YEARS = 5;   // section 8.2.2.2: illegal logging is sampled every five years and divided by five
    const GWP_CH4 = 28;         // VCS Standard v5.0, section 3.14.4: AR5, for reductions and removals from 2021 onwards
    const MIN_RISK = 12; const MAX_RISK = 60;
    const CREDITING_YEARS = [20, 100]; // VCS Standard v5.0, section 3.8.4, for IFM
    const MAX_PERIOD = 10;      // section 5.2: a monitoring period is one to ten years
    const MAX_BASELINE_YEARS = 10; // longest baseline validity; new registrations from 2027 use 5 years
    const MAX_INVENTORY_YEARS = 10; // section 8.1.1
    const PRA_THRESHOLD = 10;   // section 9.3: share of the interviewed people that triggers field sampling, per cent
    // Plausibility limits. They are not values of the methodology: they only stop unit and typing errors, and the
    // validator still has to check every value against its source.
    const MAX_KL_PER_KWH = 0.001;      // 1 litre per kWh
    const MAX_KL_PER_M3 = 0.1;         // 100 litres per m3 of timber
    const MAX_T_PER_KL = 4;            // t CO2e per kl of fuel
    const MAX_T_PER_KWH = 0.002;       // t CO2e per kWh
    const MAX_RESIDUAL_DAMAGE = 5;     // the published values of section 9.1 end at 3.10
    const MAX_EXPANSION = 5;           // BCEF_R / D_j
    const MAX_ALLOMETRIC_EXPONENT = 3.5; // growth of the biomass of a tree relative to its DBH
    const MIN_SAMPLED = 0.03;   // section 8.2.2.2: at least 3 per cent of the buffer area
    // Section 9.1, wood product fractions (Winjum et al. 1998).
    const WOOD_WASTE = { 'Developed country': 0.19, 'Developing country': 0.24 };
    const PRODUCTS = {
        'Sawnwood': { slf: 0.12, Boreal: 0.39, Temperate: 0.62, Tropical: 0.86 },
        'Wood-based panels': { slf: 0.06, Boreal: 0.62, Temperate: 0.86, Tropical: 0.98 },
        'Other industrial roundwood': { slf: 0.18, Boreal: 0.86, Temperate: 0.98, Tropical: 0.99 },
        'Paper and paperboard': { slf: 0.24, Boreal: 0.39, Temperate: 0.62, Tropical: 0.99 },
    };
    const APPLICABILITY = [
        ['plannedSelectiveLogging', 'the baseline is planned selective logging'],
        ['offtakeFromInventory', 'the allowable offtake is estimated as timber volume with forest inventory methods'],
        ['boundariesDocumented', 'the boundaries of the forest land are defined and documented'],
        ['toolConditionsMet', 'the applicability conditions of the VCS and CDM tools are met'],
        ['noPlantedForest', 'the project area has no planted forest'],
        ['noHarvestInProject', 'the project has no commercial harvest or activity that degrades the forest'],
        ['noConversionToPlantation', 'the baseline has no conversion to managed plantations'],
        ['noWetlandOrPeatland', 'the project is not in wetlands or peatlands'],
        ['legalRightToHarvest', 'the legal right to harvest existed before the project (section 4.1)'],
        ['intentToHarvest', 'the intent to harvest is demonstrated (section 4.1)'],
    ];

    function fail(message) { throw new Error('VM0010: ' + message); }
    function absent(v) { return v === undefined || v === null; }
    function num(source, key, label, min, max) {
        const v = absent(source) ? undefined : source[key];
        const name = label + ' (' + key + ')';
        if (absent(v)) { fail(name + ' is required'); }
        if (typeof v !== 'number' || !isFinite(v)) { fail(name + ' must be a finite number'); }
        if (min !== undefined && v < min) { fail(name + ' must be >= ' + min); }
        if (max !== undefined && v > max) { fail(name + ' must be <= ' + max); }
        return v;
    }
    function positive(source, key, label) {
        const v = num(source, key, label, 0);
        if (v === 0) { fail(label + ' (' + key + ') must be greater than 0'); }
        return v;
    }
    function whole(source, key, label, min) {
        const v = num(source, key, label, min);
        if (Math.floor(v) !== v) { fail(label + ' (' + key + ') must be a whole number'); }
        return v;
    }
    function list(value) { return Array.isArray(value) ? value : []; }
    function nonEmpty(value, label) {
        if (!Array.isArray(value) || value.length === 0) { fail(label + ' needs at least one entry'); }
        return value;
    }
    function sum(rows, fn) { return rows.reduce(function (s, r) { return s + fn(r); }, 0); }
    /** Rows by ID; species, strata and parcels can be any number. */
    function index(rows, key, label) {
        const map = {};
        nonEmpty(rows, label).forEach(function (r) {
            if (!r[key]) { fail(label + ': ' + key + ' is required'); }
            if (Object.prototype.hasOwnProperty.call(map, r[key])) { fail(label + ': ' + r[key] + ' is listed twice'); }
            map[r[key]] = r;
        });
        return map;
    }
    function known(map, id, label) {
        if (!Object.prototype.hasOwnProperty.call(map, id)) { fail(label + ' refers to ' + id + ', which is not defined'); }
        return map[id];
    }

    function checkApplicability(pd) {
        const a = pd.applicability || {};
        const unmet = APPLICABILITY.filter(function (c) { return a[c[0]] !== true; });
        if (unmet.length) { fail('the project does not meet the applicability conditions: ' + unmet.map(function (c) { return c[1]; }).join('; ')); }
        const b = pd.baselineScenario || {};
        if (b.additionalityDemonstrated !== true) { fail('additionality has not been demonstrated with VT0001 (section 7)'); }
        if (b.scenario === 'Historical' && !(b.yearsOfRecords >= 5 && b.surpassesLegalRequirements === true && b.surpassesFinancialBarriers === true)) {
            fail('the historical baseline needs at least 5 years of records and evidence for the legal and financial requirements (section 6.2.1)');
        }
        if (b.scenario !== 'Historical' && b.scenario !== 'Common practice') { fail('baselineScenario.scenario is not valid'); }
    }

    /** Activity-shifting leakage is not allowed, section 8.3.1. */
    function checkActivityShifting(s) {
        if (absent(s)) { fail('the activity-shifting leakage assessment is required (section 8.3.1)'); }
        if (s.shiftingDetected === true) { fail('activity shifting was detected: the project does not meet the requirements for verification (section 8.3.1)'); }
        if (typeof s.controlsOtherLand !== 'boolean') { fail('state whether the proponent controls other land (section 8.3.1)'); }
        if (!s.controlsOtherLand) { return; }
        if (s.documentationProvided !== true) { fail('documentation on the other lands controlled by the proponent is required (section 8.3.1)'); }
        if (s.shiftingDetected !== false) { fail('the result of the activity-shifting assessment is required (section 8.3.1)'); }
    }

    /** Eqs (1) and (2): mean merchantable volume per species in a stratum, m3/ha. */
    function merchantableVolume(plots, stratumId, speciesId) {
        const own = plots.filter(function (p) { return p.stratumId === stratumId; });
        if (!own.length) { fail('stratum ' + stratumId + ' has no inventory plot'); }
        return sum(own, function (p) {
            const trees = list(p.trees).filter(function (t) { return t.speciesId === speciesId; });
            return sum(trees, function (t) { return num(t, 'volumeM3', 'plot ' + p.plotId + ' tree volume', 0); }) / positive(p, 'areaHa', 'plot ' + p.plotId + ' area');
        }) / own.length;
    }

    /** Stocks per stratum, Eqs (1) to (11). */
    function stratumStocks(pd) {
        const species = index(pd.species, 'speciesId', 'species');
        const strata = index(pd.strata, 'stratumId', 'strata');
        const damage = num(pd.parameters, 'residualDamageFactor', 'F_RSD|BSL', 0, MAX_RESIDUAL_DAMAGE);
        const waste = WOOD_WASTE[pd.parameters.countryType];
        if (waste === undefined) { fail('parameters.countryType is not valid'); }
        const plots = nonEmpty(pd.inventoryPlots, 'inventory plots');
        index(plots, 'plotId', 'inventory plots');
        plots.forEach(function (p) {
            known(strata, p.stratumId, 'inventory plot ' + p.plotId);
            nonEmpty(p.trees, 'inventory plot ' + p.plotId + ' trees').forEach(function (t) { known(species, t.speciesId, 'inventory plot ' + p.plotId); });
        });
        const seen = {};
        nonEmpty(pd.harvestVolumes, 'harvest volumes').forEach(function (v) {
            known(strata, v.stratumId, 'harvest volume'); known(species, v.speciesId, 'harvest volume');
            const key = v.stratumId + '\u0000' + v.speciesId;
            if (seen[key]) { fail('the harvest volume of ' + v.speciesId + ' in ' + v.stratumId + ' is listed twice'); }
            seen[key] = true;
        });
        return Object.keys(strata).map(function (id) {
            const s = strata[id]; const at = 'stratum ' + id;
            const share = positive(s, 'merchantableShare', at + ' PMP_i') / 100; let merchantable = 0;
            const r = { stratumId: id, extracted: 0, infrastructure: 0, harvested: 0, extractedCarbon: 0, slash: 0, burnableBiomass: 0 };
            nonEmpty(pd.harvestVolumes.filter(function (v) { return v.stratumId === id; }), at + ' harvest volumes').forEach(function (v) {
                const j = species[v.speciesId]; const label = at + ', ' + v.speciesId;
                const vEx = num(v, 'extractedM3PerHa', label + ' V_EX', 0);
                const vInf = num(v, 'infrastructureExtractedM3PerHa', label + ' V_EX,INF', 0);
                const vNot = num(v, 'infrastructureNotExtractedM3PerHa', label + ' V_notEX,INF', 0);
                if (vEx === 0 && vInf > 0) { fail(label + ': timber from infrastructure needs an extracted volume, Eq (37) uses their ratio'); }
                const available = merchantableVolume(plots, id, v.speciesId);
                if (vEx + vInf + vNot > available * (1 + 1e-9)) { fail(label + ': the planned volume exceeds the merchantable volume of the inventory (' + available + ' m3/ha)'); }
                const bcef = positive(j, 'bcefR', v.speciesId + ' BCEF_R');
                const cf = positive(j, 'carbonFraction', v.speciesId + ' CF_j');
                if (cf > 1) { fail(v.speciesId + ' CF_j must be <= 1'); }
                const cHb = (vEx + vInf) * bcef * cf;                                   // Eq (3)
                const cEx = (vEx + vInf) * positive(j, 'woodDensity', v.speciesId + ' D_j') * cf; // Eq (4)
                const cRsd = cEx * damage;                                              // Eq (6)
                const cNot = vNot * bcef * cf;                                          // Eq (7)
                if (bcef > MAX_EXPANSION * j.woodDensity) { fail(v.speciesId + ' BCEF_R is more than ' + MAX_EXPANSION + ' times the wood density D_j, check the unit'); }
                if (cHb < cEx) { fail(label + ': BCEF_R must not be lower than the wood density D_j'); }
                merchantable += available * bcef * cf;
                r.extracted += vEx; r.infrastructure += vInf; r.harvested += cHb; r.extractedCarbon += cEx; // Eq (8)
                r.slash += cHb - cEx + cRsd + cNot;                                     // Eq (5)
                r.burnableBiomass += vEx * bcef;                                        // Eq (34)
            });
            if (r.extractedCarbon + r.slash > merchantable / share * (1 + 1e-9)) { fail(at + ': the baseline removes or kills more biomass than the stratum has, check F_RSD|BSL and PMP_i'); }
            const products = nonEmpty(s.woodProducts, at + ' wood products');
            index(products, 'productClass', at + ' wood products');
            if (Math.abs(sum(products, function (k) { return num(k, 'share', at + ' ' + k.productClass + ' share', 0, 1); }) - 1) > 1e-6) { fail(at + ': the wood product shares must add up to 1'); }
            r.emittedAtHarvest = 0; r.retired = 0;
            products.forEach(function (k) {
                const d = PRODUCTS[k.productClass]; const label = at + ' ' + k.productClass;
                const region = pd.parameters.forestRegion;
                const slf = d ? d.slf : num(k, 'shortLivedFraction', label + ' SLF', 0, 1);
                const of = d ? d[region] : num(k, 'oxidizedFraction', label + ' OF', 0, 1);
                if (of === undefined) { fail('parameters.forestRegion is not valid'); }
                if (waste + slf > 1) { fail(label + ' WW + SLF must not exceed 1'); }
                const carbon = r.extractedCarbon * k.share;                             // INT-1: class share of the extracted carbon
                r.emittedAtHarvest += carbon * (waste + slf);                           // Eq (9)
                r.retired += carbon * (1 - waste - slf) * of;                           // Eqs (10), (11); INT-2: per product class
            });
            r.regrowth = positive(s, 'regrowthTcPerHaYr', at + ' RGR_i');
            num(s, 'combustionFactor', at + ' COMF_i', 0, 1); positive(s, 'ch4GPerKg', at + ' G_g,i');
            r.source = s;
            return r;
        });
    }

    /** Harvest plan: the area of each stratum harvested per project year (land parcels p). */
    function harvests(pd, stocks) {
        const strata = {}; stocks.forEach(function (s) { strata[s.stratumId] = 0; });
        const parcels = index(pd.parcels, 'parcelId', 'land parcels');
        const horizon = whole(pd.parameters, 'creditingYears', 'crediting period', CREDITING_YEARS[0]);
        if (horizon > CREDITING_YEARS[1]) { fail('the crediting period must be 20 to 100 years'); }
        const events = [];
        Object.keys(parcels).forEach(function (id) {
            const year = whole(parcels[id], 'harvestYear', 'parcel ' + id + ' harvest year', 1);
            if (year > horizon) { fail('parcel ' + id + ' is harvested after the crediting period'); }
            const used = {};
            nonEmpty(parcels[id].areas, 'parcel ' + id + ' areas').forEach(function (a) {
                if (!Object.prototype.hasOwnProperty.call(strata, a.stratumId)) { fail('parcel ' + id + ' refers to ' + a.stratumId + ', which is not defined'); }
                if (used[a.stratumId]) { fail('parcel ' + id + ' lists stratum ' + a.stratumId + ' twice'); }
                used[a.stratumId] = true;
                const area = num(a, 'areaHa', 'parcel ' + id + ' area', 0);
                strata[a.stratumId] += area;
                events.push({ year: year, stratumId: a.stratumId, area: area });
            });
        });
        const plotted = index(pd.samplePlots, 'plotId', 'permanent sample plots of the project');
        Object.keys(plotted).forEach(function (id) {
            if (!Object.prototype.hasOwnProperty.call(strata, plotted[id].stratumId)) { fail('permanent sample plot ' + id + ' refers to ' + plotted[id].stratumId + ', which is not defined'); }
            index(plotted[id].trees, 'treeId', 'plot ' + id + ' trees');
        });
        stocks.forEach(function (s) {
            if (strata[s.stratumId] > 0 && !pd.samplePlots.some(function (p) { return p.stratumId === s.stratumId; })) { fail('stratum ' + s.stratumId + ' has no permanent sample plot'); }
            if (strata[s.stratumId] > num(s.source, 'areaHa', 'stratum ' + s.stratumId + ' area', 0) * (1 + 1e-9)) { fail('the parcels of stratum ' + s.stratumId + ' exceed its area'); }
            s.loggingArea = strata[s.stratumId];
        });
        return events;
    }
    function areaHarvested(events, stratumId, from, to) {
        return sum(events, function (e) { return e.stratumId === stratumId && e.year >= from && e.year <= to ? e.area : 0; });
    }

    /** Net change in the baseline in project year t, tCO2e, Eqs (23) to (28). INT-3: one term per stratum and parcel. */
    function baselineYear(stocks, events, t) {
        const out = { deadWood: 0, woodProducts: 0, regrowth: 0 };
        stocks.forEach(function (s) {
            const a1 = areaHarvested(events, s.stratumId, t, t);
            const a2 = areaHarvested(events, s.stratumId, t - 9, t - 1);
            const a11 = areaHarvested(events, s.stratumId, t - 19, t - 10);
            out.deadWood += (a1 + a2) * s.slash / SLASH_YEARS * TO_CO2;
            out.woodProducts += (a1 * s.emittedAtHarvest + (a1 + a2 + a11) * s.retired / PRODUCT_YEARS) * TO_CO2;
            out.regrowth += areaHarvested(events, s.stratumId, 1, t) * s.regrowth * TO_CO2; // Eqs (22), (26); INT-4: annual increment
        });
        out.total = out.regrowth - out.deadWood - out.woodProducts;
        return out;
    }

    /** C_FUEL of the harvests of year t, tCO2e, Eqs (12) to (21). Each source is optional, omission is conservative. */
    function fuelYear(pd, stocks, events, t) {
        const f = pd.fossilFuel || {};
        if (pd.fossilFuel && f.significanceTested !== true) { fail('emissions of fossil fuel can be included only if the CDM significance test shows that they are significant (section 5.4)'); }
        const out = { harvest: 0, hauling: 0, transport: 0, processing: 0 };
        const volume = sum(stocks, function (s) { return s.extracted * areaHarvested(events, s.stratumId, t, t); });
        if (volume === 0) { out.total = 0; return out; }
        if (f.harvesting) { out.harvest = num(f.harvesting, 'fuelKlPerM3', 'FC_HARVEST', 0, MAX_KL_PER_M3) * num(f.harvesting, 'fuelEmissionFactor', 'harvesting EF_FUEL', 0, MAX_T_PER_KL) * volume; }
        if (f.hauling) { out.hauling = num(f.hauling, 'fuelKlPerM3', 'FC_HAULING', 0, MAX_KL_PER_M3) * num(f.hauling, 'fuelEmissionFactor', 'hauling EF_FUEL', 0, MAX_T_PER_KL) * volume; }
        if (f.transport) {
            const trips = volume / positive(f.transport, 'truckCapacityM3', 'CAP_TRUCK');
            out.transport = num(f.transport, 'distanceKm', 'KM_TRANSPORT', 0) * trips * 2 / positive(f.transport, 'vehicleKmPerKl', 'EFF_VEHICLE') * num(f.transport, 'fuelEmissionFactor', 'transport EF_FUEL', 0, MAX_T_PER_KL);
        }
        if (f.processing) {
            const p = f.processing;
            if (p.plantInProjectArea !== true) { fail('emissions of processing count only when the plant is in the project area (section 8.1.4.4)'); }
            const kwh = volume * num(p, 'demandKwhPerM3', 'E_DEMAND', 0);
            if (p.source === 'Grid') { out.processing = kwh * num(p, 'gridEmissionFactor', 'EF_ELECTRICITY', 0, MAX_T_PER_KWH); }
            else if (p.source === 'On-site generator') {
                // Eqs (19) to (21): FC_GENERATOR x T_GENERATOR with PR_GENERATOR = Q_PROCESSING / T_GENERATOR is
                // Q_PROCESSING x (FC_GENERATOR / PR_GENERATOR), the consumption per kWh read from the chart of the generator.
                const specific = positive(p, 'generatorKlPerKwh', 'FC_GENERATOR / PR_GENERATOR');
                if (specific > MAX_KL_PER_KWH) { fail('the generator consumption exceeds 1 litre per kWh, check the unit (kl/kWh)'); }
                out.processing = kwh * specific * num(p, 'fuelEmissionFactor', 'generator EF_FUEL', 0, MAX_T_PER_KL);
            } else { fail('the electricity source of the processing plant is not valid'); }
        }
        out.total = out.harvest + out.hauling + out.transport + out.processing;
        return out;
    }

    function marketLeakageExcluded(pd) {
        const m = pd.marketLeakage || {};
        return m.noNewConcessions === true && m.noVolumeIncrease === true && m.noIllegalLogging === true;
    }
    /** LF_ME, section 8.3.2, Box 2, weighted by stratum area. INT-6: the 15 per cent is relative to PMP_i. */
    function leakageFactor(pd, stocks, monitored) {
        const m = pd.marketLeakage || {};
        if (marketLeakageExcluded(pd)) { return 0; }
        const reference = num(m, 'merchantableShareForestType', 'PML_FT', 0, 100);
        const total = sum(stocks, function (s) { return s.source.areaHa; });
        const current = monitored ? index(monitored, 'stratumId', 'monitored PMP_i') : null;
        return sum(stocks, function (s) {
            const own = positive(current ? known(current, s.stratumId, 'PMP_i of the leakage factor') : s.source, 'merchantableShare', 'stratum ' + s.stratumId + ' PMP_i');
            if (own > 100) { fail('stratum ' + s.stratumId + ' PMP_i must be <= 100'); }
            const difference = (reference - own) / own;
            const factor = difference < -0.15 - 1e-12 ? 0.7 : difference > 0.15 + 1e-12 ? 0.2 : 0.4;
            return factor * s.source.areaHa / total;
        });
    }

    /**
     * Uncertainty of one scenario, section 8.5. The weights are the sizes of the calculated components, so the user
     * enters only the percentage uncertainty of each one. INT-9: errors are weighted by the absolute size.
     */
    function scenarioUncertainty(source, sizes, label) {
        const total = sum(Object.keys(sizes), function (k) { return Math.abs(sizes[k]); });
        const squares = sum(Object.keys(sizes), function (k) {
            const u = num(source, k, label + ' uncertainty of ' + k, 0);
            if (sizes[k] !== 0 && u === 0 && k !== 'fossilFuel') { fail(label + ' uncertainty of ' + k + ' must be greater than 0: errors must always be quantified (section 8.5)'); }
            return Math.pow(sizes[k] * u, 2);
        });
        return total === 0 ? 0 : Math.sqrt(squares) / total;
    }
    /** Eq (42) and the rule of section 8.5: no deduction up to 0.15, the whole U_total above. */
    function uncertainty(baseline, project) {
        const total = Math.sqrt(baseline * baseline + project * project);
        if (total > 1) { fail('the total uncertainty exceeds 100 per cent'); }
        return { total: total, deduction: total <= NO_DEDUCTION + 1e-12 ? 0 : total };
    }

    function disturbanceArea(rows, stratumId, stocks, label) {
        list(rows).forEach(function (r) { if (!stocks.some(function (s) { return s.stratumId === r.stratumId; })) { fail(label + ' refers to ' + r.stratumId + ', which is not defined'); } });
        return sum(list(rows).filter(function (r) { return r.stratumId === stratumId; }), function (r) {
            if (num(r, 'areaHa', label + ' area', 0) > stocks.filter(function (s) { return s.stratumId === stratumId; })[0].source.areaHa) { fail(label + ': the disturbed area exceeds the area of stratum ' + stratumId); }
            return r.areaHa;
        });
    }

    /** Eqs (33) and (35), tCO2e over the period. */
    function disturbances(pd, stocks, d, label) {
        const gwp = positive(pd.parameters, 'gwpCh4', 'GWP_CH4');
        const out = { fire: 0, other: 0 };
        [['firesOccurred', 'fires'], ['otherDisturbancesOccurred', 'otherDisturbances']].forEach(function (k) {
            if (typeof d[k[0]] !== 'boolean') { fail('state whether ' + (k[1] === 'fires' ? 'fires' : 'other natural disturbances') + ' occurred in the period (' + k[0] + ')'); }
            if (d[k[0]] !== (list(d[k[1]]).length > 0)) { fail('the list of ' + k[1] + ' does not agree with ' + k[0]); }
        });
        stocks.forEach(function (s) {
            const burnt = disturbanceArea(d.fires, s.stratumId, stocks, label + ' fire');
            const disturbed = disturbanceArea(d.otherDisturbances, s.stratumId, stocks, label + ' disturbance');
            if (burnt > 0) {
                out.fire += burnt * s.burnableBiomass * num(s.source, 'combustionFactor', 'stratum ' + s.stratumId + ' COMF_i', 0, 1)
                    * num(s.source, 'ch4GPerKg', 'stratum ' + s.stratumId + ' G_g,i', 0) * 1e-3 * gwp;
            }
            out.other += disturbed * (s.extractedCarbon + s.slash) * TO_CO2; // INT-7: C_AB,i,j|BSL is all the biomass that the baseline removes or kills
        });
        return out;
    }

    /** Eqs (36) and (37), tCO2e per year. */
    function illegalLogging(il, stocks, fuelTotal) {
        if (absent(il)) { fail('the assessment of illegal logging is required (section 8.2.2.2)'); }
        if (il.assessment === 'PRA: no potential for illegal logging' || il.assessment === 'Limited sampling: not significant') { return 0; } // Eq (36)
        if (il.assessment !== 'Systematic sampling') { fail('the illegal logging assessment is not valid'); }
        let expanded = 0; let withInfrastructure = 0;
        const rows = index(il.strata, 'stratumId', 'illegal logging strata');
        stocks.forEach(function (s) { if (!rows[s.stratumId]) { fail('the illegal logging survey must state the buffer area of stratum ' + s.stratumId + ', 0 when it has none'); } });
        il.strata.forEach(function (r) {
            const s = stocks.filter(function (x) { return x.stratumId === r.stratumId; })[0];
            if (!s) { fail('illegal logging refers to ' + r.stratumId + ', which is not defined'); }
            const buffer = num(r, 'bufferAreaHa', 'A_DIST_IL,i', 0); if (buffer === 0) { return; }
            const sampled = positive(r, 'sampledAreaHa', 'AP_i');
            if (sampled > buffer * (1 + 1e-9)) { fail('stratum ' + r.stratumId + ': the sampled area exceeds the buffer area'); }
            if (sampled < buffer * MIN_SAMPLED * (1 - 1e-9)) { fail('stratum ' + r.stratumId + ': at least 3 % of the buffer area must be sampled'); }
            const loss = buffer * num(r, 'removedTCo2e', 'C_DIST_IL,i,t', 0) / sampled;
            expanded += loss;
            withInfrastructure += loss * (1 + (s.extracted > 0 ? s.infrastructure / s.extracted : 0)); // INT-8: ratio per stratum
        });
        const logged = sum(stocks, function (s) { return s.extractedCarbon * s.loggingArea; }) * TO_CO2;
        return (withInfrastructure + (logged > 0 ? fuelTotal * expanded / logged : 0)) / SAMPLING_YEARS;
    }

    /** Eqs (29) to (31): mean aboveground carbon of the trees that the baseline would harvest, tC/ha. */
    function plotStock(pd, plots, stratumId, key) {
        const own = plots.filter(function (p) { return p.stratumId === stratumId; });
        if (!own.length) { fail('stratum ' + stratumId + ' has no permanent sample plot'); }
        const species = index(pd.species, 'speciesId', 'species');
        return sum(own, function (p) {
            return sum(nonEmpty(p.trees, 'plot ' + p.plotId + ' trees'), function (t) {
                return num(t, key, 'plot ' + p.plotId + ' tree ' + t.treeId + ' biomass', 0) * known(species, t.speciesId, 'plot ' + p.plotId).carbonFraction;
            }) / positive(p, 'areaHa', 'plot ' + p.plotId + ' area');
        }) / own.length;
    }

    function shiftYears(time, years) { const d = new Date(time); d.setUTCFullYear(d.getUTCFullYear() + years); return d.getTime(); }

    function plan(pd, monitoredShares) {
        checkApplicability(pd);
        if (positive(pd.parameters, 'gwpCh4', 'GWP_CH4') !== GWP_CH4) { fail('GWP_CH4 must be ' + GWP_CH4 + ' (VCS Standard, section 3.14.4)'); }
        const start = Date.parse(pd.projectStartDate); const until = Date.parse(pd.baselineValidUntil); const inventory = Date.parse(pd.inventoryDate);
        if (isNaN(start) || isNaN(until) || isNaN(inventory)) { fail('the project start date, the inventory date and the end of the validity of the baseline are required'); }
        if (new Date(start).getUTCMonth() === 1 && new Date(start).getUTCDate() === 29) { fail('project years cannot start on 29 February'); }
        if (until <= start || until >= shiftYears(start, MAX_BASELINE_YEARS)) { fail('the baseline must be reassessed at least every ' + MAX_BASELINE_YEARS + ' years'); }
        if (inventory > Date.now()) { fail('the inventory date is in the future'); }
        if (inventory < shiftYears(start, -MAX_INVENTORY_YEARS) && pd.inventoryValidatedBySampling !== true) { fail('a forest inventory older than ' + MAX_INVENTORY_YEARS + ' years must be validated by limited sampling (section 8.1.1)'); }
        const stocks = stratumStocks(pd); const events = harvests(pd, stocks);
        if (Math.abs(sum(stocks, function (s) { return s.source.areaHa; }) - positive(pd, 'projectAreaHa', 'project area')) > 1e-6 * pd.projectAreaHa) { fail('the areas of the strata must add up to the project area'); }
        const years = pd.parameters.creditingYears;
        const fuelTotal = sum(events.map(function (e) { return e.year; }).filter(function (y, i, a) { return a.indexOf(y) === i; }), function (y) { return fuelYear(pd, stocks, events, y).total; });
        return { stocks: stocks, events: events, years: years, fuelTotal: fuelTotal, leakageFactor: leakageFactor(pd, stocks, monitoredShares) };
    }

    /**
     * Cumulative results at t*, Eqs (40), (41) and (43) to (46). INT-5: all operands are cumulative since the project start.
     * Leakage, uncertainty and buffer reduce a gain; they never make a loss smaller.
     */
    function credits(fuel, baseline, project, lf, deduction, npr) {
        const reductionsBase = -Math.min(0, baseline) + Math.min(0, project);
        const removalsBase = Math.max(0, project) - Math.max(0, baseline);
        const discounted = function (x, factor) { return x > 0 ? x * factor : x; };
        const er = discounted(fuel + reductionsBase, (1 - lf) * (1 - deduction));
        const cr = discounted(removalsBase, 1 - deduction);
        const bufferEr = Math.max(0, reductionsBase) * npr; const bufferCr = Math.max(0, removalsBase) * npr;
        return { reductions: er, removals: cr, bufferReductions: bufferEr, bufferRemovals: bufferCr, vcuReductions: er - bufferEr, vcuRemovals: cr - bufferCr, reductionsBase: reductionsBase, removalsBase: removalsBase };
    }
    /** AFOLU Non-Permanence Risk Tool v4.2: the rating is at least 12 (section 2.5.2) and a project above 60 fails (2.5.3). */
    /**
     * INT-10: buffer credits are added with the rating of each period and never released by a lower rating or by a
     * loss; their release is a decision of the program. With a constant rating and no loss this is Eqs (43) and (44).
     */
    function withBuffer(c, before, npr) {
        c.bufferReductions = before.bufferReductionsCumulative + Math.max(0, Math.max(0, c.reductionsBase) - Math.max(0, before.reductionsBase)) * npr;
        c.bufferRemovals = before.bufferRemovalsCumulative + Math.max(0, Math.max(0, c.removalsBase) - Math.max(0, before.removalsBase)) * npr;
        c.vcuReductions = c.reductions - c.bufferReductions; c.vcuRemovals = c.removals - c.bufferRemovals;
        return c;
    }
    const START = {
        baselineCumulative: 0, projectCumulative: 0, fuelCumulative: 0, vcuReductionsCumulative: 0, vcuRemovalsCumulative: 0, bufferReductionsCumulative: 0, bufferRemovalsCumulative: 0,
        reductionsBase: 0, removalsBase: 0, leakageFactor: 0, issuedReductions: 0, issuedRemovals: 0,
    };
    function risk(source) { return num(source, 'nonPermanenceRiskPct', 'NPR%', MIN_RISK, MAX_RISK) / 100; }

    function exAnte(pd) {
        const p = plan(pd); const e = pd.exAnte || {};
        checkActivityShifting(pd.activityShifting);
        const npr = risk(e); const losses = num(e, 'annualDisturbanceTCo2e', 'expected annual disturbance emissions', 0);
        const growth = {};
        nonEmpty(e.growth, 'expected growth').forEach(function (g) { growth[g.stratumId] = num(g, 'growthTcPerHaYr', 'expected growth of ' + g.stratumId, 0); });
        const sizes = { deadWood: 0, woodProducts: 0, regrowth: 0, fossilFuel: 0 }; const projectSizes = { growth: 0, disturbance: 0 };
        const annual = []; let baseline = 0; let project = 0; let fuel = 0;
        for (let t = 1; t <= p.years; t++) {
            const b = baselineYear(p.stocks, p.events, t); const annualBaseline = b.total; const annualFuel = fuelYear(pd, p.stocks, p.events, t).total;
            const annualGrowth = sum(p.stocks, function (s) {
                if (growth[s.stratumId] === undefined) { fail('the expected growth of stratum ' + s.stratumId + ' is required'); }
                return areaHarvested(p.events, s.stratumId, 1, t) * growth[s.stratumId] * TO_CO2;
            });
            ['deadWood', 'woodProducts', 'regrowth'].forEach(function (k) { sizes[k] += b[k]; }); sizes.fossilFuel += annualFuel;
            projectSizes.growth += annualGrowth; projectSizes.disturbance += losses;
            annual.push({ t: t, baseline: annualBaseline, fuel: annualFuel, project: annualGrowth - losses });
        }
        const u = uncertainty(scenarioUncertainty(e.baselineUncertainty, sizes, 'baseline'), scenarioUncertainty(e.projectUncertainty, projectSizes, 'project'));
        let last = START;
        const rows = annual.map(function (y) {
            baseline += y.baseline; fuel += y.fuel; project += y.project;
            const c = withBuffer(credits(fuel, baseline, project, p.leakageFactor, u.deduction, 0), last, npr);
            last = { bufferReductionsCumulative: c.bufferReductions, bufferRemovalsCumulative: c.bufferRemovals, reductionsBase: c.reductionsBase, removalsBase: c.removalsBase };
            return {
                projectYear: y.t, baselineChange: y.baseline, projectChange: y.project, fuelEmissions: y.fuel, cumulativeReductions: c.reductions, cumulativeRemovals: c.removals,
                cumulativeVcuReductions: c.vcuReductions, cumulativeVcuRemovals: c.vcuRemovals,
            };
        });
        const final = rows[rows.length - 1];
        return {
            years: rows, strata: strataReport(p.stocks), leakageFactor: p.leakageFactor, totalUncertainty: u.total, uncertaintyDeduction: u.deduction,
            baselineTotal: baseline, projectTotal: project, fuelTotal: fuel, emissionReductions: final.cumulativeReductions, removals: final.cumulativeRemovals,
            estimatedVcus: Math.max(0, final.cumulativeVcuReductions + final.cumulativeVcuRemovals),
        };
    }
    function strataReport(stocks) {
        return stocks.map(function (s) {
            return {
                stratumId: s.stratumId, harvestedCarbon: s.harvested, extractedCarbon: s.extractedCarbon, slashCarbon: s.slash,
                emittedAtHarvest: s.emittedAtHarvest, retiredProducts: s.retired, loggingAreaHa: s.loggingArea,
            };
        });
    }

    function yearsBetween(from, to) {
        const a = new Date(from); const b = new Date(to); b.setUTCDate(b.getUTCDate() + 1);
        if (isNaN(a.getTime()) || isNaN(b.getTime())) { fail('valid dates are required'); }
        const whole12 = (b.getUTCFullYear() - a.getUTCFullYear()) * 12 + b.getUTCMonth() - a.getUTCMonth();
        if (a.getUTCDate() !== b.getUTCDate() || whole12 % 12 !== 0) { fail('the monitoring period must cover whole project years: ' + from + ' to ' + to); }
        return whole12 / 12;
    }

    /** Section 8.2.2.2: appraisal every two years, its 10 per cent threshold, and field sampling every five years. */
    function checkIllegalLogging(il, report) {
        if (absent(il)) { fail('the assessment of illegal logging is required (section 8.2.2.2)'); }
        const end = Date.parse(report.periodEnd);
        const repeated = function (rows, key, years, name) {
            const dates = nonEmpty(rows, name).map(function (r) { return Date.parse(r[key]); }).sort(function (x, y) { return x - y; });
            if (dates.some(function (d) { return isNaN(d) || d > end; })) { fail('a date of the ' + name + ' is missing or after the monitoring period'); }
            const gap = function (x, y) { return y > shiftYears(x, years) + 86400000; };
            if (gap(Date.parse(report.periodStart), dates[0]) || gap(dates[dates.length - 1], end) || dates.some(function (x, n) { return n > 0 && gap(dates[n - 1], x); })) {
                fail('the ' + name + ' must be repeated every ' + years + ' years (section 8.2.2.2)');
            }
        };
        repeated(il.appraisals, 'praDate', 2, 'participatory rural appraisal');
        il.appraisals.forEach(function (r) { num(r, 'positivePct', 'share of the interviews that report illegal logging', 0, 100); });
        const potential = il.appraisals.some(function (r) { return r.positivePct >= PRA_THRESHOLD; });
        if (il.assessment === 'PRA: no potential for illegal logging') {
            if (potential) { fail('at least ' + PRA_THRESHOLD + ' % of the interviews report illegal logging: field sampling is required (section 9.3)'); }
            return;
        }
        repeated(il.samplings, 'samplingDate', SAMPLING_YEARS, 'field sampling');
        if (il.assessment === 'Limited sampling: not significant' && num(il, 'transectSharePct', 'share of the buffer area covered by the transects', 0, 100) < 1) {
            fail('the transects must cover at least 1 % of the buffer area (section 8.2.2.2)');
        }
    }

    /**
     * Permanent sample plots: the validated project fixes the plots, the trees and their stock at the project start.
     * Each period starts with the closing stock of the one before, and a tree that died stays dead.
     */
    function checkPlots(pd, plots, previous) {
        const trees = function (p) { return index(p.trees, 'treeId', 'plot ' + p.plotId + ' trees'); };
        const opening = previous ? (previous.activity || {}).samplePlots : nonEmpty(pd.samplePlots, 'permanent sample plots of the project').map(function (p) {
            return { plotId: p.plotId, stratumId: p.stratumId, areaHa: p.areaHa, trees: nonEmpty(p.trees, 'plot ' + p.plotId + ' trees').map(function (t) { return { treeId: t.treeId, speciesId: t.speciesId, dbhEndCm: t.dbhCm, biomassEndT: t.biomassT }; }) };
        });
        const now = index(plots, 'plotId', 'permanent sample plots'); const before = index(opening, 'plotId', 'permanent sample plots at the start of the period');
        if (Object.keys(now).length !== Object.keys(before).length) { fail('the permanent sample plots must be those of the validated project'); }
        Object.keys(before).forEach(function (id) {
            if (!Object.prototype.hasOwnProperty.call(now, id)) { fail('permanent sample plot ' + id + ' is missing'); }
            if (now[id].stratumId !== before[id].stratumId || now[id].areaHa !== before[id].areaHa) { fail('permanent sample plot ' + id + ' changed its stratum or area'); }
            const a = trees(before[id]); const b = trees(now[id]);
            if (Object.keys(b).length !== Object.keys(a).length) { fail('plot ' + id + ' must have the same trees as at the start of the period, with 0 for a tree that died'); }
            Object.keys(a).forEach(function (t) {
                const at = 'tree ' + t + ' of plot ' + id;
                if (!Object.prototype.hasOwnProperty.call(b, t) || b[t].speciesId !== a[t].speciesId) { fail(at + ' is missing or changed its species'); }
                [['biomassStartT', 'biomassEndT', 'biomass'], ['dbhStartCm', 'dbhEndCm', 'DBH']].forEach(function (k) {
                    const from = num(b[t], k[0], at, 0); const closing = num(a[t], k[1], at, 0); num(b[t], k[1], at, 0);
                    // A higher opening value only lowers the growth: a small margin allows for rounding.
                    if (from < closing * (1 - 1e-9) || from > closing * 1.001) { fail(at + ' must start with the ' + k[2] + ' at the end of the previous period: ' + closing); }
                    if (from === 0 && b[t][k[1]] > 0) { fail(at + ' was dead at the start of the period'); }
                });
                if ((b[t].dbhEndCm === 0) !== (b[t].biomassEndT === 0)) { fail(at + ': DBH and biomass must both be 0 when the tree died'); }
                if (b[t].biomassEndT > b[t].biomassStartT && b[t].dbhEndCm <= b[t].dbhStartCm) { fail(at + ' has more biomass without a larger DBH'); }
                if (b[t].biomassEndT > b[t].biomassStartT && b[t].biomassEndT / b[t].biomassStartT > Math.pow(b[t].dbhEndCm / b[t].dbhStartCm, MAX_ALLOMETRIC_EXPONENT) * (1 + 1e-9)) { fail(at + ': the biomass increases more than the DBH allows'); }
            });
        });
    }

    /** previous: the last result that was not rejected, or null for the first period. */
    function exPost(pd, report, previous, today) {
        const a = report.activity || {}; const p = plan(pd, a.merchantableShares);
        if (!marketLeakageExcluded(pd) && absent(a.merchantableShares)) { fail('PMP_i is monitored at each verification (section 9.3)'); }
        checkActivityShifting(a.activityShifting);
        const begin = previous ? previous.projectYearEnd : 0;
        const dayBefore = new Date(report.periodStart); dayBefore.setUTCDate(dayBefore.getUTCDate() - 1);
        const elapsed = report.periodStart === pd.projectStartDate ? 0 : yearsBetween(pd.projectStartDate, dayBefore.toISOString().slice(0, 10));
        if (elapsed !== begin) { fail('the monitoring period must start where the previous one ended (project year ' + begin + ')'); }
        const length = yearsBetween(report.periodStart, report.periodEnd); const end = begin + length;
        if (length < 1 || length > MAX_PERIOD) { fail('the monitoring period must cover 1 to ' + MAX_PERIOD + ' years (section 5.2)'); }
        if (Date.parse(report.periodEnd) > (today === undefined ? Date.now() : Date.parse(today))) { fail('the monitoring period has not ended yet'); }
        if (Date.parse(report.periodEnd) > Date.parse(pd.baselineValidUntil)) { fail('the baseline is valid until ' + pd.baselineValidUntil + ': it must be reassessed first (VCS Standard; corrections of 4 September 2026)'); }
        if (end > p.years) { fail('the monitoring period is outside the crediting period'); }
        checkIllegalLogging(a.illegalLogging, report);
        const from = Date.parse(report.periodStart); const to = Date.parse(report.periodEnd);
        list(a.fires).concat(list(a.otherDisturbances)).forEach(function (e) {
            const date = Date.parse(e.eventDate);
            if (!(date >= from && date <= to)) { fail('a natural disturbance has a date outside the monitoring period: ' + e.eventDate); }
        });

        let baselinePeriod = 0; let fuelPeriod = 0; let gain = 0;
        const rate = {};
        const plots = nonEmpty(a.samplePlots, 'permanent sample plots');
        checkPlots(pd, plots, previous);
        const sizes = { deadWood: 0, woodProducts: 0, regrowth: 0, fossilFuel: 0 };
        p.stocks.forEach(function (s) {
            if (areaHarvested(p.events, s.stratumId, 1, end) > 0) {
                rate[s.stratumId] = (plotStock(pd, plots, s.stratumId, 'biomassEndT') - plotStock(pd, plots, s.stratumId, 'biomassStartT')) / length;
            }
        });
        for (let t = begin + 1; t <= end; t++) {
            const b = baselineYear(p.stocks, p.events, t);
            baselinePeriod += b.total; fuelPeriod += fuelYear(pd, p.stocks, p.events, t).total;
            ['deadWood', 'woodProducts', 'regrowth'].forEach(function (k) { sizes[k] += b[k]; });
            // Eq (32): growth counts only on areas that the baseline would have harvested by year t
            gain += sum(p.stocks, function (s) { return rate[s.stratumId] === undefined ? 0 : areaHarvested(p.events, s.stratumId, 1, t) * rate[s.stratumId]; }) * TO_CO2;
        }
        const d = disturbances(pd, p.stocks, a, 'monitored');
        const illegal = illegalLogging(a.illegalLogging, p.stocks, p.fuelTotal) * length;
        const projectPeriod = gain - (d.fire + d.other + illegal);      // Eq (38), summed over the years of the period
        const before = previous || START;
        const baseline = before.baselineCumulative + baselinePeriod; const project = before.projectCumulative + projectPeriod; // Eq (39)
        const fuel = before.fuelCumulative + fuelPeriod;
        sizes.fossilFuel = fuelPeriod;
        const u = uncertainty(
            scenarioUncertainty(a.baselineUncertainty, sizes, 'baseline'),
            scenarioUncertainty(a.projectUncertainty, { growth: gain, disturbance: d.fire + d.other, illegalLogging: illegal }, 'project')
        );
        // INT-11: LF_ME never falls below the value assigned at validation or used before, so past leakage is not reversed.
        const lf = Math.max(p.leakageFactor, leakageFactor(pd, p.stocks), before.leakageFactor);
        const c = withBuffer(credits(fuel, baseline, project, lf, u.deduction, 0), before, risk(a));
        // Whole credits up to t* minus all the credits of the earlier periods. The limit applies to the sum of reductions
        // and removals: when one of them falls below what was issued, the other cannot be issued on top of it.
        const entitled = Math.max(0, Math.floor(c.vcuReductions + c.vcuRemovals + 1e-9)); const issued = before.issuedReductions + before.issuedRemovals;
        const available = Math.max(0, entitled - issued);
        const removals = Math.min(available, Math.max(0, Math.floor(c.vcuRemovals + 1e-9) - before.issuedRemovals));
        const reductions = Math.min(available - removals, Math.max(0, Math.floor(c.vcuReductions + 1e-9) - before.issuedReductions));
        return {
            projectYearStart: begin, projectYearEnd: end, baselinePeriod: baselinePeriod, fuelPeriod: fuelPeriod, growthPeriod: gain, firePeriod: d.fire, otherDisturbancePeriod: d.other,
            illegalLoggingPeriod: illegal, projectPeriod: projectPeriod, baselineCumulative: baseline, projectCumulative: project, fuelCumulative: fuel, reductionsBase: c.reductionsBase, removalsBase: c.removalsBase, leakageFactor: lf,
            totalUncertainty: u.total, uncertaintyDeduction: u.deduction, reductionsCumulative: c.reductions, removalsCumulative: c.removals, bufferReductionsCumulative: c.bufferReductions,
            bufferRemovalsCumulative: c.bufferRemovals, vcuReductionsCumulative: c.vcuReductions, vcuRemovalsCumulative: c.vcuRemovals,
            emissionReductions: c.vcuReductions - before.vcuReductionsCumulative, removals: c.vcuRemovals - before.vcuRemovalsCumulative,
            creditsReductions: reductions, creditsRemovals: removals, creditsToIssue: reductions + removals, issuedInExcess: Math.max(0, issued - entitled),
            issuedReductions: before.issuedReductions + reductions, issuedRemovals: before.issuedRemovals + removals, strata: strataReport(p.stocks),
        };
    }
    return { exAnte: exAnte, exPost: exPost, credits: credits, uncertainty: uncertainty };
})();
