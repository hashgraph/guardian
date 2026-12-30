/**
 * ACM0010 v09.0 calculation library. The only place where a methodology quantity is resolved:
 * the ex-ante block (project description) and the ex-post block (monitoring report) both call it,
 * so VS_LT,y, N_LT, NEX_LT,y, LE_AD,y and the emission terms cannot differ between them.
 *
 * Equation, section and data-table numbers are those of ACM0010 version 09.0 as adopted (CDM-EB126-A01, EB 126 Annex 1).
 */
const ACM0010 = (function () {
    const D_CH4 = 0.00067;      // t/m3, data table 11 (20 C, 1 atm)
    const CF_N2O = 44 / 28;     // N2O-N to N2O
    const MCF_D = 1;            // data table 12: MCF_d is equal to 1, it is not an input
    const MCF_CONSERVATIVENESS = 0.94; // data tables 13 and 20
    const AEROBIC_CH4 = 0.001;  // section 5.4.2: 0.1 per cent of the methane potential
    const DAYS = 365;           // Eqs (6) and (7)
    const GWP = { gwpCh4: 28, gwpN2o: 265 }; // VCS Standard v5.0, section 3.14.4: AR5, for reductions from 2021 onwards
    const MAX_CREDITING_YEARS = 10; // longest period that the VCS Program has accepted without a new baseline assessment
    const LAGOON = 'Uncovered anaerobic lagoon';
    const STORAGE = ['Digestate storage', 'Digestate storage, not anaerobic'];
    const UNCHANGED = 'Unchanged baseline system';
    const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
    const STOCK = 'Daily stock (Eq 6)'; const PRESENT = 'Animals present (Eq 7)';
    const HOURS = 8760;         // Eq (21): EC = CP x 8760 when consumption is not metered

    // TOOL14 v03.0 default factors.
    const EF_CH4_DIGESTER = {
        'Steel, lined concrete or fibreglass digester with gas holder': 0.028,
        'UASB or floating gas holder without external water seal': 0.05,
        'Unlined concrete, ferrocement or brick, fixed dome, or covered lagoon': 0.10,
        'Unknown': 0.10,
    };
    const F_WW_LIQUID = {
        'None': 0, 'Covered anaerobic lagoon': 0.10, 'UASB, anaerobic filter or fluidized bed': 0.15,
        'Conventional digester': 0.20, 'Two-stage digester': 0.05,
    };
    const F_SD_SOLID = { 'None': 0, 'Two-phase digester': 0.15, 'All other technologies': 0.35 };
    // Section 5.4.5 allows 100 per cent within the project boundary; TOOL06 defaults otherwise.
    const FLARE_EFFICIENCY = {
        '100% within the project boundary (section 5.4.5)': 1,
        'TOOL06 enclosed flare default (90%)': 0.9,
        'TOOL06 open flare default (50%)': 0.5,
    };
    // TOOL12 default CO2 emission factors, g CO2 per tonne-km.
    const EF_FREIGHT = { 'Light vehicle': 245, 'Heavy vehicle': 129 };
    const ELECTRICITY_CREDITED = ['E3', 'E4', 'E5']; // section 5.2.2
    const HEAT_CREDITED = ['H4'];                    // section 5.2.2
    /**
     * MCF in per cent, 2019 Refinement to the 2006 IPCC Guidelines, volume 4, chapter 10, table 10.17 (updated), as
     * data tables 13 and 20 require. The table is by climate zone. Verra's clarification of 5 July 2024 replaces every
     * reference to the 2006 Guidelines, whose table was by temperature, with the latest version.
     * The boreal columns are left out: the methodology excludes sites at or below 5 C.
     */
    const ZONES = ['Cool temperate moist', 'Cool temperate dry', 'Warm temperate moist', 'Warm temperate dry', 'Tropical montane', 'Tropical wet', 'Tropical moist', 'Tropical dry'];
    const PIT = 'Liquid or slurry, or pit storage below animal confinements, ';
    const byClimate = function (cool, temperate, warm) { return [cool, cool, temperate, temperate, warm, warm, warm, warm]; };
    const MCF_TABLE = {};
    MCF_TABLE[LAGOON] = [60, 67, 73, 76, 76, 80, 80, 80];
    MCF_TABLE[PIT + '1 month'] = [6, 8, 13, 15, 25, 38, 36, 42];
    MCF_TABLE[PIT + '3 months'] = [12, 16, 24, 28, 43, 61, 57, 62];
    MCF_TABLE[PIT + '4 months'] = [15, 19, 29, 32, 50, 67, 64, 68];
    MCF_TABLE[PIT + '6 months'] = [21, 26, 37, 41, 59, 76, 73, 74];
    MCF_TABLE[PIT + '12 months'] = [31, 42, 55, 64, 73, 80, 80, 80];
    MCF_TABLE['Cattle and swine deep bedding, more than 1 month'] = [21, 26, 37, 41, 59, 76, 73, 74];
    MCF_TABLE['Cattle and swine deep bedding, less than 1 month'] = byClimate(2.75, 6.5, 18);
    MCF_TABLE['Solid storage'] = byClimate(2, 4, 5);
    MCF_TABLE['Solid storage, covered or compacted'] = byClimate(2, 4, 5);
    MCF_TABLE['Solid storage, bulking agent addition'] = byClimate(0.5, 1, 1.5);
    MCF_TABLE['Solid storage, additives'] = byClimate(1, 2, 2.5);
    MCF_TABLE['Dry lot'] = byClimate(1, 1.5, 2);
    MCF_TABLE['Daily spread'] = byClimate(0.1, 0.5, 1);
    MCF_TABLE['Composting, in-vessel'] = byClimate(0.5, 0.5, 0.5);
    MCF_TABLE['Composting, static pile'] = byClimate(1, 2, 2.5);
    MCF_TABLE['Composting, intensive windrow'] = byClimate(0.5, 1, 1.5);
    MCF_TABLE['Composting, passive windrow'] = byClimate(1, 2, 2.5);
    MCF_TABLE['Poultry manure with or without litter'] = byClimate(1.5, 1.5, 1.5);
    MCF_TABLE['Burned for fuel'] = byClimate(10, 10, 10);
    const NO_SLUDGE = 'No sludge is stored';

    /**
     * Minimum monitoring frequency of the parameters of section 6.2. `when` tells whether the report uses the parameter.
     * meter: the instrument needs a calibration date.
     */
    const FREQUENCIES = ['Continuous', 'Daily', 'Weekly', 'Monthly', 'Annually'];
    const EVERY_BATCH = 'Every batch';
    const anyLivestock = function (a, test) { return a.farms.some(function (f) { return list(f.livestock).some(test); }); };
    const anySystem = function (a, type) { return a.farms.some(function (f) { return list(f.projectSystems).some(function (s) { return s.systemType === type; }); }); };
    const MONITORED = [
        { name: 'T, ambient temperature', frequency: 'Monthly', when: function () { return true; } },
        { name: 'nd_y, operational days', frequency: 'Daily', when: function () { return true; } },
        { name: 'MS%_j, manure per project system', frequency: 'Annually', when: function () { return true; } },
        { name: 'N_AA,LT, daily stock of animals', frequency: 'Daily', when: function (a) { return anyLivestock(a, function (l) { return l.populationOption === STOCK; }); } },
        { name: 'N_p,LT and N_da,LT, animals present and days alive', frequency: 'Monthly', when: function (a) { return anyLivestock(a, function (l) { return l.populationOption === PRESENT; }); } },
        { name: 'B_0,LT, methane producing potential', frequency: 'Annually', when: function () { return true; } },
        { name: 'CP_LT,y, crude protein of the feed', frequency: 'Annually', when: function (a) { return anyLivestock(a, function (l) { return l.nexOption === 'Nitrogen intake (Appendix 2, option 1)'; }); } },
        { name: 'W_site,LT, average animal weight', frequency: 'Monthly', when: function (a) { return anyLivestock(a, function (l) { return l.weightMonitored === true; }); } },
        { name: 'GE_LT, gross energy intake', frequency: 'Daily', when: function (a) { return anyLivestock(a, function (l) { return l.vsOption === 'Option 2' || l.nexOption === 'Nitrogen intake (Appendix 2, option 1)'; }); } },
        { name: 'F_Aer, volatile solids to aerobic treatment', frequency: 'Annually', when: function (a) { return anySystem(a, 'Aerobic'); } },
        { name: 'V_f, biogas flow', frequency: 'Continuous', meter: true, when: function (a) { return !absent(a.digester); } },
        { name: 'BG_burnt,y, biogas flared or combusted', frequency: 'Continuous', meter: true, when: function () { return true; } },
        { name: 'w_CH4,y, methane in the biogas', frequency: 'Annually', when: function () { return true; } }, // continuous analyser, or sampling at 90/10
        { name: 'Q_EM,m, effluent volume', frequency: 'Continuous', meter: true, when: function (a, p) { return p.n2oOption !== 'Option 1: nitrogen excretion'; } },
        { name: '[N]_EM,m, nitrogen in the effluent', frequency: 'Weekly', when: function (a, p) { return p.n2oOption !== 'Option 1: nitrogen excretion'; } },
        { name: 'Q_DM and N_DM, disposed manure', frequency: EVERY_BATCH, when: function (a) { return a.farms.some(function (f) { return list((f.projectLand || {}).disposedBatches).length > 0; }); } },
        { name: 'EG_d,y, electricity generated with biogas', frequency: 'Annually', when: function (a) { return !!a.displacedEnergy && a.displacedEnergy.electricityMwh > 0; } },
        { name: 'HG_PJ,k,y, heat generated with biogas', frequency: 'Daily', when: function (a) { return !!a.displacedEnergy && list(a.displacedEnergy.heat).length > 0; } },
    ];
    const DEVELOPED = [
        ['annexIGenetics', '(a) the genetic source of the livestock originates from an Annex I Party'], ['formulatedFeed', '(b) the farm uses formulated feed rations'],
        ['feedCanBeValidated', '(c) the use of the feed rations can be validated'], ['similarWeights', '(d) the animal weights are more similar to the developed-country default values'],
    ];
    const APPLICABILITY = [
        ['confinedLivestock', '(a) livestock is managed under confined conditions'],
        ['noDischargeToWater', '(b) manure is not discharged into natural water resources'],
        ['lagoonDepthAtLeast1m', '(c) baseline anaerobic lagoons are at least 1 m deep'],
        ['temperatureAbove5C', '(d) the annual average temperature is higher than 5 C'],
        ['retentionAtLeast12Months', '(e) manure is retained at least 12 months in a baseline uncovered lagoon'],
        ['noLeakageToGroundwater', '(f) the project systems do not leak into ground water'],
        ['noCoDigestion', '(g) manure is not co-digested with other organic waste'],
        ['storageAtMost45Days', '(h) manure is stored at most 45 days before treatment'],
        ['allBiogasUsedOrFlared', '(i) all biogas is used or flared'],
        ['creditsClaimedByAwmsEntity', '(j) credits are claimed only by the entity that manages the AWMS'],
        ['toolConditionsMet', '(paragraph 4) the applicability conditions of the tools are met'],
    ];

    function fail(message) { throw new Error('ACM0010: ' + message); }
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
    function pick(table, value, label) {
        if (!Object.prototype.hasOwnProperty.call(table, value)) { fail(label + ' is not a valid option: ' + value); }
        return table[value];
    }
    function list(value) { return Array.isArray(value) ? value : []; }
    function nonEmpty(value, label) {
        if (!Array.isArray(value) || value.length === 0) { fail(label + ' needs at least one entry'); }
        return value;
    }
    function blank(v) { return absent(v) || v === ''; }
    function sum(rows, fn) { return rows.reduce(function (s, r) { return s + fn(r); }, 0); }
    /**
     * The twelve values of a year, one field per month. They are fields of one object and not rows of a list, because
     * Guardian cannot sign a document with many equal rows, such as the records of two farms with the same climate.
     */
    function year(values, label, min, max) {
        if (absent(values)) { fail(label + ' is required for each of the 12 months'); }
        return MONTHS.map(function (m) { return num(values, m.toLowerCase(), label + ', ' + m, min, max); });
    }
    /** Product of (1 - R) over the preceding treatment stages (sections 5.3.1 and 5.3.2). */
    function remaining(reductions, label) {
        return list(reductions).reduce(function (product, r, n) {
            if (typeof r !== 'number' || !isFinite(r) || r < 0 || r >= 1) { fail(label + ' ' + (n + 1) + ' must be a number from 0 to less than 1'); }
            return product * (1 - r);
        }, 1);
    }

    /**
     * Climate zone of the 2019 Refinement (volume 4, annex 3A.5, figure 3A.5.2) for the monitored annual average
     * temperature (data table 24) and the long-term climate data of the site, which are fixed at validation.
     */
    function climateZone(farm, temperature, at) {
        const c = farm.climate; if (absent(c)) { fail(at + ' needs the climate data of the site'); }
        const elevation = num(c, 'elevationM', at + ' elevation', -500, 6000); const rain = num(c, 'precipitationMm', at + ' annual precipitation', 0);
        const ratio = num(c, 'precipitationToPet', at + ' ratio of precipitation to potential evapotranspiration', 0); const frost = num(c, 'frostDays', at + ' frost days', 0, 366);
        if (temperature > 18 && frost <= 7) { return elevation > 1000 ? 'Tropical montane' : rain > 2000 ? 'Tropical wet' : rain > 1000 ? 'Tropical moist' : 'Tropical dry'; }
        return (temperature > 10 ? 'Warm' : 'Cool') + ' temperate ' + (ratio > 1 ? 'moist' : 'dry');
    }
    /** IPCC MCF as a fraction. Between 5 and 10 C this is the value for 10 C, the upper end of the interpolation. */
    function mcfAt(systemType, farm, temperature, at) {
        return pick(MCF_TABLE, systemType, at + ' system type of IPCC table 10.17')[ZONES.indexOf(climateZone(farm, temperature, at))] / 100;
    }

    /** MCF_j and MCF_sl: IPCC value, interpolated between 5 C (0) and 10 C, times 0.94 (tables 13 and 20). */
    function adjustedMcf(ipccMcf, temperature) {
        if (!(temperature > 5)) { fail('the annual average temperature must be higher than 5 C (applicability condition d)'); }
        return ipccMcf * (temperature < 10 ? (temperature - 5) / 5 : 1) * MCF_CONSERVATIVENESS;
    }

    /**
     * VS_LT,y in kg dm per animal and year (section 5.3.1, options 1 to 4).
     * It is per animal in every equation; N_LT is applied by the caller, once.
     */
    function volatileSolids(lt, weight, nd, at) {
        switch (lt.vsOption) {
            case 'Option 1': return num(lt, 'vsDailyKg', at + ' country-specific VS, kg dm/animal/day', 0) * nd;
            case 'Option 2': { // Eq (3)
                const ge = num(lt, 'grossEnergyMj', at + ' GE_LT', 0);
                const de = num(lt, 'digestibleEnergyPct', at + ' DE_LT', 0, 100);
                const ue = num(lt, 'urinaryEnergyFraction', at + ' UE', 0, 1);
                const ash = num(lt, 'ashFraction', at + ' ASH', 0, 1);
                const ed = positive(lt, 'energyDensityMjPerKg', at + ' ED_LT');
                return (ge * (1 - de / 100) + ue * ge) * ((1 - ash) / ed) * nd;
            }
            case 'Option 3': // Eq (4)
                if (lt.weightMonitored !== true) { fail(at + ' option 3 can be used only if the average animal weight is monitored (section 5.3.1.1, footnote 1)'); }
                // (W_site / W_default) x VS_default x nd_y. The adopted text gives VS_default through VS_rate,LT,y, which is per
                // 1,000 kg of animal, so the default animal excretes VS_rate / 1000 x W_default kg per day (IPCC Eq 10.22A).
                // Read literally, without that weight, Eq (4) would give kg per kg of animal and not per animal.
                return weight / positive(lt, 'defaultWeightKg', at + ' W_default,LT') * (num(lt, 'vsRateKgPer1000Kg', at + ' VS_rate,LT,y', 0) / 1000 * lt.defaultWeightKg) * nd;
            case 'Option 4': // Eq (5)
                return num(lt, 'vsRateKgPer1000Kg', at + ' VS_rate,LT,y', 0) / 1000 * weight * nd;
            default: return fail(at + ' vsOption must be Option 1, 2, 3 or 4');
        }
    }

    /** N_LT, Eqs (6) and (7). A report has monthly records, which annual() has added to the animal-days of the year. */
    function animals(lt, at) {
        if (lt.populationOption !== STOCK && lt.populationOption !== PRESENT) { fail(at + ' populationOption must be Eq 6 or Eq 7'); }
        if (!absent(lt.animalDays)) { return lt.animalDays / DAYS; }
        if (lt.populationOption === STOCK) { return num(lt, 'dailyStockSum', at + ' sum of the daily stock N_AA,LT', 0) / DAYS; }
        return num(lt, 'daysAlive', at + ' N_da,LT', 0, 366) * num(lt, 'animalsPresent', at + ' N_p,LT', 0) / DAYS;
    }

    /** NEX_LT,y in kg N per animal and year, Appendix 2. */
    function nitrogenExcretion(lt, weight, nd, at) {
        switch (lt.nexOption) {
            case 'Nitrogen intake (Appendix 2, option 1)': {
                const intake = num(lt, 'grossEnergyMj', at + ' GE_LT', 0) / 18.45 * (num(lt, 'crudeProteinPct', at + ' CP_LT', 0, 100) / 100 / 6.25);
                return intake * (1 - num(lt, 'nitrogenRetentionFraction', at + ' N_retention', 0, 1)) * nd;
            }
            case 'National or regional value': return num(lt, 'nexValueKg', at + ' NEX_LT,y', 0);
            case 'IPCC default corrected for weight':
                return weight / positive(lt, 'defaultWeightKg', at + ' W_default,LT') * num(lt, 'nexDefaultKg', at + ' NEX_IPCC,default', 0);
            default: return fail(at + ' nexOption is not valid');
        }
    }

    /**
     * Livestock of one farm. The baseline side uses the lower and the project side the upper bound of the
     * 95 % confidence interval of the average weight (data tables 29 and 42).
     */
    function resolveLivestock(farm, nd) {
        const seen = {};
        return nonEmpty(farm.livestock, 'farm ' + farm.farmId + ' livestock').map(function (lt) {
            const at = 'farm ' + farm.farmId + ', ' + lt.livestockType + ':';
            if (!lt.livestockType) { fail('farm ' + farm.farmId + ': livestockType is required'); }
            const key = String(lt.livestockType).trim().toLowerCase();
            if (Object.prototype.hasOwnProperty.call(seen, key)) { fail(at + ' the livestock type is listed twice'); }
            seen[key] = true;
            if (lt.developedCountryValues === true) { // paragraph 33 and data table 21
                const missing = DEVELOPED.filter(function (c) { return (lt.developedCountryConditions || {})[c[0]] !== true; });
                if (missing.length) { fail(at + ' developed-country values of VS_LT,y or B_0,LT can be used only if ' + missing.map(function (c) { return c[1]; }).join('; ')); }
            }
            const low = positive(lt, 'weightLowerKg', at + ' average weight, lower 95 % bound');
            const high = positive(lt, 'weightUpperKg', at + ' average weight, upper 95 % bound');
            if (low > high) { fail(at + ' weightLowerKg must not exceed weightUpperKg'); }
            const n = animals(lt, at);
            const b0 = num(lt, 'b0', at + ' B_0,LT', 0);
            const vsBaseline = volatileSolids(lt, low, nd, at);
            const vsProject = volatileSolids(lt, high, nd, at);
            return {
                livestockType: lt.livestockType, animals: n,
                vsBaseline: vsBaseline, vsProject: vsProject,
                nexBaseline: nitrogenExcretion(lt, low, nd, at), nexProject: nitrogenExcretion(lt, high, nd, at),
                // B_0,LT x N_LT x VS_LT,y, m3 CH4 per year
                potentialBaseline: b0 * n * vsBaseline, potentialProject: b0 * n * vsProject,
            };
        });
    }

    /**
     * Treatment chain of a farm. A system either receives raw manure or names the system before it. A later stage
     * carries the reductions of the stages before it plus one of its own and cannot treat more than they pass on,
     * so manure is never counted again without the reduction of the earlier stage.
     */
    function manureShares(systems, label, project) {
        const byName = {};
        nonEmpty(systems, label).forEach(function (s) {
            if (blank(s.systemName)) { fail(label + ': systemName is required'); }
            if (Object.prototype.hasOwnProperty.call(byName, s.systemName)) { fail(label + ': ' + s.systemName + ' is listed twice'); }
            byName[s.systemName] = s;
            if (positive(s, 'manureFraction', label + ' ' + s.systemName + ' MS%') > 1) { fail(label + ' ' + s.systemName + ' MS% must be <= 1'); }
            remaining(s.precedingVsReductions, label + ' ' + s.systemName + ' R_VS'); remaining(s.precedingNReductions, label + ' ' + s.systemName + ' R_N');
        });
        systems.forEach(function (s) {
            const at = label + ' ' + s.systemName; const vs = list(s.precedingVsReductions); const n = list(s.precedingNReductions);
            if (isFirstStage(s)) {
                if (vs.length || n.length) { fail(at + ' has reductions of earlier stages but names no preceding system'); }
                return;
            }
            if (!Object.prototype.hasOwnProperty.call(byName, s.precedingSystem)) { fail(at + ' names a preceding system that is not listed: ' + s.precedingSystem); }
            const parent = byName[s.precedingSystem];
            [[vs, list(parent.precedingVsReductions), 'R_VS'], [n, list(parent.precedingNReductions), 'R_N']].forEach(function (c) {
                const inherited = c[1].every(function (r, k) { return r === c[0][k]; });
                if (c[0].length !== c[1].length + 1 || !inherited) { fail(at + ' needs the ' + c[2] + ' values of ' + s.precedingSystem + ' followed by the reduction in ' + s.precedingSystem); }
            });
            if (!project && vs[vs.length - 1] === 0) { fail(at + ': R_VS of the preceding stage must be greater than 0'); }
        });
        systems.forEach(function (parent) {
            const passed = sum(systems.filter(function (s) { return s.precedingSystem === parent.systemName; }), function (s) { return s.manureFraction; });
            if (passed > parent.manureFraction + 1e-9) { fail(label + ': the systems after ' + parent.systemName + ' treat more manure than it receives'); }
        });
        const total = sum(systems.filter(isFirstStage), function (s) { return s.manureFraction; });
        if (total > 1 + 1e-6) { fail(label + ': the manure fractions of the first stage add up to more than 1'); }
        if (project && total < 1 - 1e-6) { fail(label + ': the manure fractions of the first stage must add up to 1, manure left out would understate project emissions'); }
        return systems;
    }

    /** Direct and indirect N2O of a set of systems, kg N2O-N (Eqs 9-10 and 17-18). */
    function n2oFromExcretion(systems, excretedN, p, label) {
        return systems.map(function (s) {
            const at = label + ' ' + s.systemName;
            const n = excretedN * num(s, 'manureFraction', at + ' MS%', 0, 1) * remaining(s.precedingNReductions, at + ' R_N');
            return {
                direct: num(s, 'efN2oDirect', at + ' EF_N2O,D,j', 0) * n,
                indirect: num(p, 'efN2oIndirect', 'EF_N2O,ID', 0) * num(s, 'fGasMs', at + ' F_gasMS,j', 0, 1) * n,
            };
        });
    }

    /** N2O from land application, kg N2O-N (Eqs 24-26 and 28-30). */
    function landN2o(nitrogen, p) {
        return nitrogen * (num(p, 'ef1', 'EF_1', 0) + num(p, 'ef5', 'EF_5', 0) * num(p, 'fLeach', 'F_leach', 0, 1)
            + num(p, 'ef4', 'EF_4', 0) * num(p, 'fGasm', 'F_gasm', 0, 1));
    }

    function electricity(use, label) {
        if (absent(use)) { return 0; }
        let mwh;
        if (use.option === 'Metered consumption') { mwh = num(use, 'consumptionMwh', label + ' electricity consumption', 0); }
        else if (use.option === 'Rated capacity x 8760 h') { mwh = num(use, 'ratedCapacityMw', label + ' rated capacity', 0) * HOURS; }
        else { fail(label + ' electricity option is not valid'); }
        // TOOL05: EC x EF x (1 + TDL)
        return mwh * num(use, 'gridEmissionFactor', label + ' grid emission factor, t CO2/MWh', 0) * (1 + num(use, 'tdLosses', label + ' TDL', 0, 1));
    }
    /** TOOL03: sum of FC x COEF. */
    function fuels(rows, label) {
        return sum(list(rows), function (f) {
            return num(f, 'quantity', label + ' ' + f.fuelType + ' quantity', 0) * num(f, 'co2Coefficient', label + ' ' + f.fuelType + ' CO2 coefficient', 0);
        });
    }

    /** TOOL14: PE_AD,y and LE_AD,y. The flare is counted once, in PE_flare,y. */
    function digester(ad, gwpCh4) {
        if (absent(ad)) { return { qCh4: 0, project: 0, leakage: 0, present: false }; }
        if (absent(ad.electricity)) { fail('the electricity consumption of the digester is required, enter 0 when there is none'); }
        const qCh4 = num(ad, 'biogasProducedM3', 'digester biogas production', 0) * num(ad, 'methaneFraction', 'digester methane fraction', 0, 1) * D_CH4;
        const fugitive = qCh4 * pick(EF_CH4_DIGESTER, ad.digesterType, 'digester type') * gwpCh4;
        const energy = electricity(ad.electricity, 'digester') + fuels(ad.fuels, 'digester');
        const storage = qCh4 * gwpCh4 * (pick(F_WW_LIQUID, ad.liquidDigestateStorage, 'liquid digestate storage')
            + pick(F_SD_SOLID, ad.solidDigestateDisposal, 'solid digestate disposal'));
        return {
            qCh4: qCh4, project: fugitive + energy,
            leakage: storage + num(ad, 'compostingLeakageTCo2e', 'digestate composting leakage (TOOL13)', 0),
            present: true,
        };
    }

    /** TOOL06 / section 5.4.5: only the methane that is not destroyed is emitted. */
    function flare(f, methaneFraction, gwpCh4) {
        if (absent(f)) { return 0; }
        const eff = f.efficiencyOption === 'Measured' ? num(f, 'measuredEfficiency', 'measured flare efficiency', 0, 1)
            : pick(FLARE_EFFICIENCY, f.efficiencyOption, 'flare efficiency option');
        return gwpCh4 * D_CH4 * num(f, 'biogasM3', 'flared biogas', 0) * methaneFraction * (1 - eff);
    }

    function checkApplicability(pd) {
        const a = pd.applicability || {};
        const unmet = APPLICABILITY.filter(function (c) { return a[c[0]] !== true; });
        if (unmet.length) { fail('the project does not meet the applicability conditions: ' + unmet.map(function (c) { return c[1]; }).join('; ')); }
        const b = pd.baselineScenario || {};
        if (b.facilityType !== 'Existing' && b.facilityType !== 'Greenfield') { fail('baselineScenario.facilityType is not valid'); }
        if (b.facilityType === 'Greenfield') {
            if (blank(b.lagoonDesign)) { fail('a Greenfield facility needs the lagoon design options and their economic assessment (section 5.2.1.2)'); }
            list(pd.farms).forEach(function (f) {
                if (list(f.baselineSystems).some(function (s) { return isFirstStage(s) && s.systemType !== LAGOON; })) {
                    fail('farm ' + f.farmId + ': a Greenfield facility requires an uncovered anaerobic lagoon as baseline (section 5.2.1.2)');
                }
            });
        }
        const start = Date.parse(pd.creditingPeriodStart); const end = Date.parse(pd.creditingPeriodEnd);
        if (isNaN(start) || isNaN(end) || end <= start) { fail('the crediting period needs a start date and a later end date'); }
        const limit = new Date(start); limit.setUTCFullYear(limit.getUTCFullYear() + MAX_CREDITING_YEARS);
        if (end >= limit.getTime()) { fail('the baseline must be reassessed at the renewal of the crediting period (section 5.7): at most ' + MAX_CREDITING_YEARS + ' years per validated project'); }
        if (b.additionalityDemonstrated !== true) { fail('additionality has not been demonstrated with TOOL02 (section 5.2.3)'); }
    }

    function joinFarms(pd, activity) {
        const fixed = nonEmpty(pd.farms, 'farms');
        const active = nonEmpty(activity.farms, 'farm activity data');
        const seen = {};
        fixed.forEach(function (f) { if (seen[f.farmId]) { fail('farm ' + f.farmId + ' is listed twice'); } seen[f.farmId] = 1; });
        active.forEach(function (f) {
            if (!seen[f.farmId]) { fail('farm ' + f.farmId + ' is not part of the validated project'); }
            if (seen[f.farmId] === 2) { fail('farm ' + f.farmId + ' has activity data twice'); }
            seen[f.farmId] = 2;
        });
        return fixed.map(function (f) {
            const a = active.filter(function (x) { return x.farmId === f.farmId; })[0];
            if (!a) { fail('farm ' + f.farmId + ' has no activity data'); }
            return { fixed: f, active: a };
        });
    }

    /** All emission terms for one year of activity data. */
    function compute(pd, activity) {
        checkApplicability(pd);
        const p = pd.parameters || {};
        const gwpCh4 = positive(p, 'gwpCh4', 'GWP_CH4');
        const gwpN2o = positive(p, 'gwpN2o', 'GWP_N2O');
        if (gwpCh4 !== GWP.gwpCh4 || gwpN2o !== GWP.gwpN2o) { fail('GWP_CH4 must be ' + GWP.gwpCh4 + ' and GWP_N2O ' + GWP.gwpN2o + ' (VCS Standard, section 3.14.4)'); }
        const nd = num(activity, 'operationalDays', 'nd_y', 0, 366);
        const toN2o = gwpN2o * CF_N2O / 1000;
        const toCh4 = gwpCh4 * D_CH4;
        const optionTwo = p.n2oOption === 'Option 2: effluent measurements';
        if (!optionTwo && p.n2oOption !== 'Option 1: nitrogen excretion') { fail('parameters.n2oOption is not valid'); }

        const farms = joinFarms(pd, activity).map(function (pair) {
            const fixed = pair.fixed; const active = pair.active; const at = 'farm ' + fixed.farmId;
            const temperature = num(active, 'annualTemperatureC', at + ' annual average temperature');
            const livestock = resolveLivestock(active, nd);
            const potentialBl = sum(livestock, function (l) { return l.potentialBaseline; });
            const potentialPj = sum(livestock, function (l) { return l.potentialProject; });
            const nitrogenBl = sum(livestock, function (l) { return l.nexBaseline * l.animals; });
            const nitrogenPj = sum(livestock, function (l) { return l.nexProject * l.animals; });
            const baseline = manureShares(fixed.baselineSystems, at + ' baseline systems', false);
            const project = manureShares(active.projectSystems, at + ' project systems', true);
            const before = function (s) { return project.filter(function (x) { return !isFirstStage(s) && x.systemName === s.precedingSystem; })[0]; };
            project.forEach(function (s) {
                if (STORAGE.indexOf(s.systemType) !== -1) { // its methane is the digestate storage term of TOOL14
                    let from = before(s);
                    while (from && from.systemType !== 'Anaerobic digester') { from = before(from); }
                    if (!from) { fail(at + ' ' + s.systemName + ' must follow an anaerobic digester'); }
                    if (s.systemType === STORAGE[0] && (!activity.digester || (activity.digester.liquidDigestateStorage === 'None' && activity.digester.solidDigestateDisposal === 'None'))) { fail(at + ' ' + s.systemName + ': the digester needs the TOOL14 type of the digestate storage'); }
                } else if (s.systemType === 'Anaerobic digester') {
                    if (absent(activity.digester)) { fail(at + ' has an anaerobic digester: the digester data of TOOL14 are required'); }
                } else if (s.systemType === 'Aerobic') { positive(s, 'aerobicVsFraction', at + ' F_Aer');
                } else if (s.systemType !== UNCHANGED) { fail(at + ' ' + s.systemName + ': the system type is not valid'); }
            });

            // Eq (2): MCF_j x B_0 x N x VS x MS%_Bl,j, with VS reduced by the preceding stages.
            const converted = function (systems, celsius) { return sum(systems, function (s) {
                const t = celsius === undefined ? temperature : celsius;
                return adjustedMcf(mcfAt(s.systemType, fixed, t, at + ' ' + s.systemName), t)
                    * num(s, 'manureFraction', at + ' MS%_j', 0, 1) * remaining(s.precedingVsReductions, at + ' R_VS');
            }); };
            const baselineShare = sum(baseline.filter(isFirstStage), function (s) { return s.manureFraction; });
            // Checked for every climate zone that the site can reach, so that a conflict appears at validation and not in a warm year.
            const temperatures = [temperature, 10, 18, 25];
            const highest = Math.max.apply(null, temperatures.map(function (t) { return converted(baseline, t); }));
            if (highest > baselineShare) { fail(at + ' baseline systems: more methane than the potential of the manure, check R_VS of the treatment stages'); }
            const beCh4 = toCh4 * potentialBl * converted(baseline);
            // Manure that stays in a system of the baseline. Eq (13) has no term for it, as it expects all the manure to
            // be treated: its methane is counted as a project emission so that it never leads to a credit.
            // It passes through the same systems as in the validated baseline, with their factors and all their later stages.
            const kept = {};
            project.filter(function (s) { return s.systemType === UNCHANGED; }).forEach(function (s) {
                const original = baseline.filter(function (x) { return isFirstStage(x) && x.systemName === s.baselineSystem; })[0];
                if (!original || !isFirstStage(s)) { fail(at + ' ' + s.systemName + ': an unchanged system must receive raw manure and name a first system of the validated baseline (baselineSystem)'); }
                kept[original.systemName] = (kept[original.systemName] || 0) + s.manureFraction;
                if (kept[original.systemName] > original.manureFraction + 1e-9) { fail(at + ': the unchanged systems receive more manure than ' + original.systemName + ' in the baseline'); }
            });
            const firstOf = function (s) { let x = s; while (!isFirstStage(x)) { x = baseline.filter(function (y) { return y.systemName === x.precedingSystem; })[0]; } return x; };
            const unchanged = baseline.filter(function (s) { return kept[firstOf(s).systemName]; }).map(function (s) {
                const first = firstOf(s); const copy = {}; Object.keys(s).forEach(function (k) { copy[k] = s[k]; });
                copy.manureFraction = s.manureFraction * kept[first.systemName] / first.manureFraction; return copy;
            });
            const treated = project.filter(function (s) { return s.systemType !== UNCHANGED; });
            const peUnchanged = toCh4 * potentialPj * converted(unchanged);
            const blN = n2oFromExcretion(baseline, nitrogenBl, p, at); // Eqs (8)-(10)
            const beN2o = toN2o * sum(blN, function (r) { return r.direct + r.indirect; });

            // Eqs (14) and (15)
            let peAer = 0; let peSludge = 0;
            project.filter(function (s) { return s.systemType === 'Aerobic'; }).forEach(function (s) {
                const base = toCh4 * num(s, 'aerobicVsFraction', at + ' F_Aer', 0, 1) * remaining(s.precedingVsReductions, at + ' R_VS')
                    * potentialPj * num(s, 'manureFraction', at + ' MS%_j', 0, 1);
                peAer += base * AEROBIC_CH4;
                peSludge += base * (s.sludgeStorage === NO_SLUDGE ? 0 : adjustedMcf(mcfAt(s.sludgeStorage, fixed, temperature, at + ' MCF_sl,'), temperature));
            });

            // Eqs (16)-(20)
            let pjN; let effluentRatio;
            if (optionTwo) {
                const effluent = active.effluent || {}; const content = year(effluent.nitrogenKgPerM3, at + ' [N]_EM,m', 0);
                const measured = sum(year(effluent.volumeM3, at + ' Q_EM,m', 0).map(function (volume, n) {
                    if (volume * content[n] === 0 && blank(effluent.explanation)) { fail(at + ' ' + MONTHS[n] + ': explain why there was no nitrogen in the effluent'); }
                    return volume * content[n];
                }), function (kg) { return kg; });
                if (measured === 0 && nitrogenPj > 0) { fail(at + ' has animals but no nitrogen in the effluent of the whole year'); }
                effluentRatio = nitrogenPj > 0 ? measured / nitrogenPj : 0;
                pjN = treated.concat(unchanged).map(function (s) {
                    const n = measured * remaining(s.precedingNReductions, at + ' R_N');
                    return { direct: num(s, 'efN2oDirect', at + ' EF_N2O,D,j', 0) * n, indirect: num(p, 'efN2oIndirect', 'EF_N2O,ID', 0) * num(s, 'fGasMs', at + ' F_gasMS,j', 0, 1) * n };
                });
            } else { pjN = n2oFromExcretion(treated.concat(unchanged), nitrogenPj, p, at); }
            const peN2o = toN2o * sum(pjN, function (r) { return r.direct + r.indirect; });

            // Land application, Eqs (23)-(32)
            const blLand = fixed.baselineLand || {}; const pjLand = active.projectLand || {};
            [[blLand, 'baseline'], [pjLand, 'project']].forEach(function (c) {
                nonEmpty(c[0].nReductions, at + ' ' + c[1] + ' land application R_N'); nonEmpty(c[0].vsReductions, at + ' ' + c[1] + ' land application R_VS');
            });
            // Manure applied to land has passed all the stages, so no more can be left than after the preceding stages of the last system.
            const last = baseline.filter(function (s) { return !baseline.some(function (x) { return x.precedingSystem === s.systemName; }); });
            [['vsReductions', 'precedingVsReductions', 'R_VS'], ['nReductions', 'precedingNReductions', 'R_N']].forEach(function (c) {
                const most = sum(last, function (s) { return s.manureFraction * remaining(s[c[1]], at); }) / sum(last, function (s) { return s.manureFraction; });
                if (remaining(blLand[c[0]], at + ' baseline land ' + c[2]) > most + 1e-9) { fail(at + ' baseline land application: ' + c[2] + ' is lower than the reductions of the baseline treatment stages'); }
            });
            // The methane of the systems and that of land application come from the same manure.
            if (highest + baselineShare * remaining(blLand.vsReductions, at) > baselineShare * (1 + 1e-9)) {
                fail(at + ' baseline land application: together with the baseline systems, more methane than the potential of the manure, check R_VS');
            }
            const leBlN2o = toN2o * landN2o(nitrogenBl * remaining(blLand.nReductions, at + ' baseline land R_N'), p);
            const batches = list(pjLand.disposedBatches);
            if (batches.length && pjLand.allBatchesListed !== true) { fail(at + ' measured batches can be used only when every batch of the period is listed (section 5.5.2)'); }
            const landNitrogen = batches.length
                ? sum(batches, function (b) { const n = positive(b, 'nitrogenKgPerKg', at + ' N_DM'); if (n > 1) { fail(at + ' N_DM must be <= 1'); } return positive(b, 'massKg', at + ' Q_DM') * n; })
                : nitrogenPj * remaining(pjLand.nReductions, at + ' project land R_N');
            const lePjN2o = toN2o * landN2o(landNitrogen, p);
            const leBlCh4 = toCh4 * MCF_D * remaining(blLand.vsReductions, at + ' baseline land R_VS') * potentialBl
                * sum(baseline.filter(isFirstStage), function (s) { return s.manureFraction; });
            const lePjCh4 = toCh4 * MCF_D * remaining(pjLand.vsReductions, at + ' project land R_VS') * potentialPj
                * sum(project.filter(isFirstStage), function (s) { return s.manureFraction; });
            return {
                farmId: fixed.farmId, livestock: livestock, beCh4: beCh4, beN2o: beN2o, peAer: peAer + peSludge, peSludge: peSludge, peN2o: peN2o, peUnchanged: peUnchanged,
                landNitrogenShare: nitrogenPj > 0 ? landNitrogen / nitrogenPj : 0, effluentNitrogenShare: effluentRatio,
                leBlN2o: leBlN2o, lePjN2o: lePjN2o, leBlCh4: leBlCh4, lePjCh4: lePjCh4,
            };
        });
        function total(key) { return sum(farms, function (f) { return f[key]; }); }

        // Displaced electricity and heat, Eqs (11) and (12); only for the scenarios of section 5.2.2.
        const scenario = pd.baselineScenario || {}; const displaced = activity.displacedEnergy || {};
        let beElectricity = 0;
        if (!absent(displaced.electricityMwh) && displaced.electricityMwh !== 0) {
            if (ELECTRICITY_CREDITED.indexOf(scenario.electricityScenario) === -1) { fail('BE_EC,y can be counted only if the baseline scenario is E3, E4 or E5'); }
            beElectricity = num(displaced, 'electricityMwh', 'EG_d,y', 0) * num(displaced, 'electricityEmissionFactor', 'EF_BL for electricity, t CO2/MWh', 0)
                * (1 + num(displaced, 'tdLosses', 'baseline TDL', 0, 1));
        }
        const heat = list(displaced.heat);
        if (heat.length && HEAT_CREDITED.indexOf(scenario.heatScenario) === -1) { fail('BE_HG,y can be counted only if the baseline scenario is H4'); }
        const beHeat = sum(heat, function (h) {
            const efficiency = positive(h, 'baselineEfficiency', h.equipment + ' baseline efficiency');
            if (efficiency > 1) { fail(h.equipment + ' baseline efficiency must be <= 1'); }
            return num(h, 'heatTj', h.equipment + ' HG_PJ,k,y', 0) * num(h, 'fuelEmissionFactor', h.equipment + ' EF_CO2,BL,HG,k', 0) / efficiency;
        });

        const ad = digester(activity.digester, gwpCh4);
        const other = activity.otherEnergy;
        if (absent(other) || absent(other.electricity)) { fail('the other energy use of the project (section 5.4.4) is required, enter 0 when there is none'); }
        if (ad.present && other.excludesDigester !== true) {
            fail('PE_EC,y counts only consumption not related to the digester (section 5.4.4): confirm excludesDigester or remove the overlap');
        }
        const peEnergy = electricity(other.electricity, 'other project') + fuels(other.fuels, 'other project');
        if (typeof activity.biogasFlared !== 'boolean') { fail('biogasFlared is required: state whether biogas is flared'); }
        if (activity.biogasFlared === absent(activity.flare)) { fail('the flare data do not agree with the answer to biogasFlared (section 5.4.5)'); }
        if (!absent(activity.flare) && (!ad.present || activity.flare.biogasM3 > activity.digester.biogasProducedM3)) { fail('the biogas sent to the flare exceeds the biogas produced in the digester'); }
        const peFlare = flare(activity.flare, absent(activity.flare) ? 0 : num(activity.biogasDestroyed || activity.digester, 'methaneFraction', 'methane content of the biogas', 0, 1), gwpCh4);
        if (typeof activity.manureTransported !== 'boolean') { fail('manureTransported is required: state whether manure or residues are transported by road'); }
        if (activity.manureTransported !== (list(activity.transport).length > 0)) { fail('the road transportation data do not agree with the answer to manureTransported (TOOL12)'); }
        const peTransport = sum(list(activity.transport), function (t) { // TOOL12
            return positive(t, 'freightT', t.route + ' freight') * positive(t, 'returnDistanceKm', t.route + ' return distance') * pick(EF_FREIGHT, t.vehicleClass, 'vehicle class') / 1e6;
        });

        const be = { ch4: total('beCh4'), n2o: total('beN2o'), electricity: beElectricity, heat: beHeat };
        be.total = be.ch4 + be.n2o + be.electricity + be.heat; // Eq (1)
        const pe = { digester: ad.project, aerobic: total('peAer'), sludge: total('peSludge'), n2o: total('peN2o'), energy: peEnergy, flare: peFlare, transport: peTransport, unchanged: total('peUnchanged') };
        pe.total = pe.digester + pe.aerobic + pe.n2o + pe.energy + pe.flare + pe.transport + pe.unchanged; // Eq (13)
        // Eq (22), review question of issue #7700. Paragraph 53 counts net leakage (it uses the plural) only when positive.
        // Eq (22) has two net terms, project minus baseline: N2O (Eqs 23 to 30) and CH4 (Eqs 31 and 32). The adopted text
        // does not say whether the condition applies to each of them or to their sum. Verra's
        // clarification of 5 July 2024 does not deal with leakage. Of the two readings,
        //     max(0, dN2O) + max(0, dCH4)   and   max(0, dN2O + dCH4),
        // the first is never lower, so it can only reduce the credits. It is used on purpose. LE_AD,y is added in full,
        // because it has no baseline term and cannot be negative.
        const le = {
            n2oBaseline: total('leBlN2o'), n2oProject: total('lePjN2o'), ch4Baseline: total('leBlCh4'), ch4Project: total('lePjCh4'), digester: ad.leakage,
        };
        le.total = Math.max(0, le.n2oProject - le.n2oBaseline) + Math.max(0, le.ch4Project - le.ch4Baseline) + le.digester;
        return { farms: farms, be: be, pe: pe, le: le, methaneProducedT: ad.qCh4, gwpCh4: gwpCh4 };
    }
    function isFirstStage(s) { return blank(s.precedingSystem); }

    function methaneDestroyed(biogas, gwpCh4) { // Eq (35)
        if (absent(biogas)) { fail('the ex-post calculation needs the biogas flared or combusted (BG_burnt,y and w_CH4,y) to determine MD_y'); }
        return num(biogas, 'burntM3', 'BG_burnt,y', 0) * num(biogas, 'methaneFraction', 'w_CH4,y', 0, 1) * D_CH4 * gwpCh4;
    }

    function report(r) {
        return {
            baselineCh4: r.be.ch4, baselineN2o: r.be.n2o, baselineElectricity: r.be.electricity, baselineHeat: r.be.heat, baselineTotal: r.be.total,
            projectDigester: r.pe.digester, projectAerobic: r.pe.aerobic, projectSludge: r.pe.sludge, projectN2o: r.pe.n2o, projectEnergy: r.pe.energy,
            projectFlare: r.pe.flare, projectTransport: r.pe.transport, projectUnchanged: r.pe.unchanged, projectTotal: r.pe.total,
            leakageN2oBaseline: r.le.n2oBaseline, leakageN2oProject: r.le.n2oProject, leakageCh4Baseline: r.le.ch4Baseline,
            leakageCh4Project: r.le.ch4Project, leakageDigester: r.le.digester, leakageTotal: r.le.total,
            farmResults: r.farms.map(function (f) {
                const out = {
                    farmId: f.farmId, landNitrogenShare: f.landNitrogenShare, baselineCh4: f.beCh4, baselineN2o: f.beN2o, projectAerobic: f.peAer, projectN2o: f.peN2o,
                    livestockResults: f.livestock.map(function (l) {
                        return { livestockType: l.livestockType, animals: l.animals, vsBaselineKg: l.vsBaseline, vsProjectKg: l.vsProject, nexBaselineKg: l.nexBaseline, nexProjectKg: l.nexProject };
                    }),
                };
                if (f.effluentNitrogenShare !== undefined) { out.effluentNitrogenShare = f.effluentNitrogenShare; }
                return out;
            }),
        };
    }

    /**
     * The monthly records of a report (data tables 24, 27, 28 and 41) as the annual values of the equations:
     * T is the average of the months; Eq (6) adds the daily stock; Eq (7) adds the animals present in the month times
     * the days that they were alive in it. Both are the animal-days of the year, which are divided by 365.
     */
    function annual(activity) {
        const copy = function (o) { const c = {}; Object.keys(o).forEach(function (k) { c[k] = o[k]; }); return c; };
        const out = copy(activity);
        out.farms = nonEmpty(activity.farms, 'farm activity data').map(function (f) {
            const at = 'farm ' + f.farmId; const farm = copy(f);
            farm.annualTemperatureC = sum(year(f.monthlyTemperatures, at + ' T', -60, 60), function (t) { return t; }) / 12;
            farm.livestock = nonEmpty(f.livestock, at + ' livestock').map(function (l) {
                const lt = copy(l); const label = at + ', ' + l.livestockType + ':';
                if (l.weightMonitored === true) {
                    const w = l.weightSampling || {}; // data table 29
                    num(w, 'ageClasses', label + ' age classes of the weight samples', 3); num(w, 'samplesPerClassAndMonth', label + ' weight samples per class and month', 1);
                }
                if (l.populationOption === STOCK) { lt.animalDays = sum(year(l.monthlyStock, label + ' N_AA,LT', 0), function (d) { return d; }); }
                if (l.populationOption === PRESENT) {
                    const days = year(l.monthlyDaysAlive, label + ' N_da,LT', 0, 31);
                    lt.animalDays = sum(year(l.monthlyAnimals, label + ' N_p,LT', 0).map(function (n, m) { return n * days[m]; }), function (d) { return d; });
                }
                return lt;
            });
            return farm;
        });
        return out;
    }
    /** Section 6.2: every parameter that the report uses was recorded at least as often as the methodology requires. */
    function checkMonitoring(activity, p, periodEnd) {
        const rows = list(activity.measurements);
        rows.forEach(function (r) {
            const known = MONITORED.filter(function (m) { return m.name === r.parameter; })[0]; if (!known) { fail('measurements: the parameter is not valid: ' + r.parameter); }
            const ok = known.frequency === EVERY_BATCH ? r.frequency === EVERY_BATCH : FREQUENCIES.indexOf(r.frequency) !== -1 && FREQUENCIES.indexOf(r.frequency) <= FREQUENCIES.indexOf(known.frequency);
            if (!ok) { fail(r.parameter + ' must be recorded at least: ' + known.frequency + ' (section 6.2)'); }
            if (known.meter && !(Date.parse(r.calibrationDate) <= Date.parse(periodEnd))) { fail(r.parameter + ' needs the calibration date of the meter, not after the monitoring period'); }
        });
        if (!absent(activity.digester)) { // data table 31
            const points = num(activity, 'biogasFlowPoints', 'number of points where the biogas flow is measured', 1);
            if (points < 4 && !(points === 3 && activity.pipelineWithoutLeakage === true) && blank(activity.biogasFlowExplanation)) { fail('the biogas flow is measured at four points, or at three if the pipeline has no leakage (data table 31): explain the number of points'); }
        }
        const missing = MONITORED.filter(function (m) { return m.when(activity, p) && !rows.some(function (r) { return r.parameter === m.name; }); });
        if (missing.length) { fail('measurements: no record of how these parameters were monitored (section 6.2): ' + missing.map(function (m) { return m.name; }).join('; ')); }
    }

    /** Eq (33). */
    function exAnte(pd) {
        const r = compute(pd, pd.exAnteActivity || {});
        const out = report(r);
        out.emissionReductions = r.be.total - r.pe.total - r.le.total;
        return out;
    }

    /** Days in the monitoring period, which must be one year y. */
    function days(from, to) {
        const a = Date.parse(from); const b = Date.parse(to);
        if (isNaN(a) || isNaN(b)) { fail('the monitoring period needs a valid start and end date'); }
        const next = new Date(a); next.setUTCFullYear(next.getUTCFullYear() + 1);
        if (b + 86400000 !== next.getTime()) { fail('a monitoring report covers exactly one year y; this one covers ' + from + ' to ' + to); }
        return Math.round((b - a) / 86400000) + 1;
    }

    /**
     * Eq (34): ER_y,ex post = min[(BE_CH4,ex post - PE_y,ex post - LE_y), (MD_y - PE_y - LE_y)].
     * Every operand is computed from the parameters monitored in the period and the values fixed at validation.
     */
    function exPost(pd, mr, today) {
        const activity = mr.activity || {};
        const length = days(mr.periodStart, mr.periodEnd);
        if (Date.parse(mr.periodStart) < Date.parse('2021-01-01')) { fail('the GWP values of this policy apply to reductions from 2021 onwards'); }
        if (Date.parse(mr.periodEnd) + 86400000 > (today === undefined ? Date.now() : Date.parse(today))) { fail('the monitoring period has not ended yet'); }
        if (activity.operationalDays > length) { fail('nd_y exceeds the ' + length + ' days of the monitoring period'); }
        const start = Date.parse(pd.creditingPeriodStart); const end = Date.parse(pd.creditingPeriodEnd);
        if (Date.parse(mr.periodStart) < start || Date.parse(mr.periodEnd) > end) { fail('the monitoring period is outside the crediting period'); }
        list(activity.farms).forEach(function (f) {
            if (!f.inspection || f.inspection.carriedOut !== true) { fail('farm ' + f.farmId + ' has no on-site inspection in this period (section 6.1)'); }
            const date = Date.parse(f.inspection.inspectionDate);
            if (!(date >= Date.parse(mr.periodStart) && date <= Date.parse(mr.periodEnd))) { fail('farm ' + f.farmId + ': the inspection date is outside the monitoring period'); }
        });
        checkMonitoring(activity, pd.parameters || {}, mr.periodEnd);
        const r = compute(pd, annual(activity));
        const md = methaneDestroyed(activity.biogasDestroyed, r.gwpCh4);
        // Mass balance: no more methane can be destroyed than the digester produced.
        const burnt = activity.biogasDestroyed;
        if (md > r.methaneProducedT * r.gwpCh4 * (1 + 1e-9)) { fail('the methane flared or combusted exceeds the methane produced in the digester: enter the lower of the two measurements for BG_burnt,y'); }
        if (!absent(activity.flare) && activity.flare.biogasM3 > burnt.burntM3) { fail('the biogas sent to the flare exceeds all the biogas flared or combusted'); }
        const out = report(r);
        out.methaneDestroyed = md;
        out.baselineTerm = r.be.ch4 - r.pe.total - r.le.total;
        out.methaneDestroyedTerm = md - r.pe.total - r.le.total;
        out.emissionReductions = Math.min(out.baselineTerm, out.methaneDestroyedTerm);
        // The CCB Program certifies benefits and issues no units of its own: without the VCS Program there is no VCU.
        out.creditsToIssue = pd.programTemplate === 'CCB' ? 0 : Math.max(0, Math.floor(out.emissionReductions));
        return out;
    }
    return { exAnte: exAnte, exPost: exPost, annual: annual, climateZone: climateZone, mcfTable: MCF_TABLE, zones: ZONES, noSludge: NO_SLUDGE, monitored: MONITORED, frequencies: FREQUENCIES.concat(EVERY_BATCH) };
})();
