import assert from "node:assert/strict";
import { test } from "node:test";
import { joinOrderedLists } from "./join-ordered-lists.mjs";

const lines = (...rows) => rows.join("\n");

test("indents an image that splits two numbered steps under the first step", () => {
    const source = lines("1. First step", "", "![image](a.png)", "", "2. Second step");
    const expected = lines("1. First step", "", "   ![image](a.png)", "", "2. Second step");
    assert.equal(joinOrderedLists(source), expected);
});

test("aligns the split block to the content column of a wider marker", () => {
    const source = lines("9. Ninth", "", "Note", "", "10. Tenth", "", "More", "", "11. Eleventh");
    const expected = lines("9. Ninth", "", "   Note", "", "10. Tenth", "", "    More", "", "11. Eleventh");
    assert.equal(joinOrderedLists(source), expected);
});

test("keeps the relative nesting of a bullet list between steps", () => {
    const source = lines("1. Step", "", "- bullet", "  - nested", "", "2. Step");
    const expected = lines("1. Step", "", "   - bullet", "     - nested", "", "2. Step");
    assert.equal(joinOrderedLists(source), expected);
});

test("moves a partially indented block without turning it into indented code", () => {
    const source = lines("- Group", "  1. Step", "", "    <img src=\"a.png\">", "", "  2. Step");
    const expected = lines("- Group", "  1. Step", "", "     <img src=\"a.png\">", "", "  2. Step");
    assert.equal(joinOrderedLists(source), expected);
});

test("shifts a fenced code block as a whole, keeping its inner indentation", () => {
    const source = lines("1. Step", "", "```json", "{", "    \"a\": 1", "}", "```", "", "2. Step");
    const expected = lines("1. Step", "", "   ```json", "   {", "       \"a\": 1", "   }", "   ```", "", "2. Step");
    assert.equal(joinOrderedLists(source), expected);
});

test("moves a fence only by its opening line, even when the closing line is less indented", () => {
    const source = lines("1. Step", "", "   ```text", "   code", "```", "", "Note", "", "2. Step");
    const expected = lines("1. Step", "", "   ```text", "   code", "```", "", "   Note", "", "2. Step");
    assert.equal(joinOrderedLists(source), expected);
});

test("leaves lists separated by a heading untouched", () => {
    const source = lines("1. Step", "", "## Next section", "", "2. Step");
    assert.equal(joinOrderedLists(source), source);
});

test("leaves non-consecutive numbers untouched", () => {
    const source = lines("1. Step", "", "Text", "", "3. Step");
    assert.equal(joinOrderedLists(source), source);
});

test("ignores numbered lines inside fenced code blocks", () => {
    const source = lines("1. Step", "", "```text", "Text", "2. not a list item", "```");
    assert.equal(joinOrderedLists(source), source);
});

test("leaves an already continuous list unchanged", () => {
    const source = lines("1. Step", "", "   ![image](a.png)", "", "2. Step", "3. Step");
    assert.equal(joinOrderedLists(source), source);
});
