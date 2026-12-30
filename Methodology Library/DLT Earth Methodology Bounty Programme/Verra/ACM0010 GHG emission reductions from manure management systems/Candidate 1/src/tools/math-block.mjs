/** Turns the formulas of src/logic/math.mjs into the expression of a Guardian mathBlock. */
export function mathExpression({ variables, formulas }) {
    const names = [...variables.map((x) => x[0]), ...formulas.map((x) => x[0])];
    if (new Set(names).size !== names.length) { throw new Error('a name of a math block is used twice'); }
    return {
        variables: variables.map(([name, field, description]) => ({ type: 'link', name, field, schema: '', description })),
        formulas: formulas.map(([name, description, , body]) => ({ type: 'variable', name, body, params: [], relationships: names.filter((n) => body.includes(`{${n}}`)), description })),
        outputs: formulas.filter((x) => x[2]).map(([name, description, field]) => ({ type: 'link', name, field, schema: '', description })),
        code: '',
    };
}
