import assert from 'node:assert/strict';
import { SchemaHelper } from '../dist/helpers/schema-helper.js';
import { SchemaToJson, JsonToSchema, ErrorContext } from '../dist/helpers/schema-json.js';

const helpText = (extra = {}) => ({
    name: 'note', type: 'null', description: 'Note', availableOptions: [],
    textColor: '#000000', textSize: '18px', ...extra,
});
const property = (extra) => ({ type: 'null', $comment: SchemaHelper.buildFieldComment(helpText(extra), 'note', 'ctx') });
const fromJson = (json) => JsonToSchema.fromField(json, 0, [], 'VC', new Set(), new ErrorContext());

describe('Help text italic option', () => {
    it('saves the option and reads it back', () => {
        const prop = property({ textItalic: true });
        assert.equal(JSON.parse(prop.$comment).textItalic, true);
        const field = SchemaHelper.parseField('note', prop, false, 'ctx');
        assert.equal(field.textItalic, true);
        assert.equal(field.font.italic, true);
    });

    for (const textItalic of [undefined, false]) {
        it(`is off by default (${textItalic})`, () => {
            const prop = property({ textItalic });
            assert.equal(Object.hasOwn(JSON.parse(prop.$comment), 'textItalic'), false);
            const field = SchemaHelper.parseField('note', prop, false, 'ctx');
            assert.ok(!field.textItalic);
            assert.ok(!field.font?.italic);
        });
    }

    it('reads schemas saved before the option existed', () => {
        const $comment = '{"textBold":true,"textSize":"18px","textColor":"#000000"}';
        const field = SchemaHelper.parseField('note', { type: 'null', $comment }, false, 'ctx');
        assert.equal(field.textBold, true);
        assert.ok(!field.textItalic);
    });

    it('survives the visual and JSON editors round trip', () => {
        const json = SchemaToJson.fieldToJson(helpText({ textItalic: true }), 0);
        assert.equal(json.textItalic, true);
        assert.equal(fromJson({ ...json, type: 'Help Text' }).textItalic, true);
        const plain = SchemaToJson.fieldToJson(helpText(), 0);
        assert.equal(plain.textItalic, undefined);
        assert.ok(!fromJson({ ...plain, type: 'Help Text' }).textItalic);
    });

    it('is rejected on fields that are not help text', () => {
        const json = { ...SchemaToJson.fieldToJson(helpText({ textItalic: true }), 0), type: 'String' };
        assert.throws(() => fromJson(json));
    });
});
