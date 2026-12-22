// Joins numbered lists that an unindented block (image, paragraph, bullet list, code) splits in two,
// by indenting that block under the previous step. markdownlint's own MD029 fix would renumber
// every split step to "1." instead.
// Usage: node join-ordered-lists.mjs <file.md>...
import fs from "node:fs";
import { fileURLToPath } from "node:url";

const ORDERED_ITEM = /^( *)(\d+)[.)]( +)/;
const HEADING = /^ {0,3}#{1,6}(\s|$)/;
const FENCE = /^ *(```|~~~)/;

const indentOf = (line) => line.length - line.trimStart().length;
const isBlank = (line) => line.trim() === "";

// For each line: "text", "open" (opening fence), "code" (inside a fence) or "close" (closing fence).
function lineKinds(lines) {
    let insideFence = false;
    return lines.map((line) => {
        if (!FENCE.test(line)) return insideFence ? "code" : "text";
        insideFence = !insideFence;
        return insideFence ? "open" : "close";
    });
}

function findPreviousStep(lines, kinds, stepIndex) {
    const [, indent, number] = lines[stepIndex].match(ORDERED_ITEM);
    for (let index = stepIndex - 1; index >= 0; index--) {
        const line = lines[index];
        if (kinds[index] !== "text" || isBlank(line)) continue;
        if (HEADING.test(line) || indentOf(line) < indent.length) return null;
        const item = line.match(ORDERED_ITEM);
        if (item && item[1].length === indent.length) {
            return Number(item[2]) === Number(number) - 1 ? index : null;
        }
    }
    return null;
}

function indentBlock(lines, kinds, previousStepIndex, stepIndex) {
    const contentColumn = lines[previousStepIndex].match(ORDERED_ITEM)[0].length;
    const startsOutsideStep = (index) =>
        (kinds[index] === "text" || kinds[index] === "open") &&
        !isBlank(lines[index]) &&
        indentOf(lines[index]) < contentColumn;
    const gapIndexes = Array.from({ length: stepIndex - previousStepIndex - 1 }, (_, offset) => previousStepIndex + 1 + offset);
    const outsideIndexes = gapIndexes.filter(startsOutsideStep);
    if (outsideIndexes.length === 0) return;
    const shift = contentColumn - Math.min(...outsideIndexes.map((index) => indentOf(lines[index])));
    let isShiftingFence = false;
    for (const index of gapIndexes) {
        // Code inside a fence keeps its own indentation, so the fence moves as a whole with its opening line.
        const shouldShift = startsOutsideStep(index) || (isShiftingFence && kinds[index] !== "text");
        if (shouldShift && !isBlank(lines[index])) lines[index] = " ".repeat(shift) + lines[index];
        if (kinds[index] === "open") isShiftingFence = shouldShift;
        if (kinds[index] === "close") isShiftingFence = false;
    }
}

export function joinOrderedLists(source) {
    const lines = source.split("\n");
    const kinds = lineKinds(lines);
    lines.forEach((line, stepIndex) => {
        if (kinds[stepIndex] !== "text" || !ORDERED_ITEM.test(line)) return;
        const previousStepIndex = findPreviousStep(lines, kinds, stepIndex);
        if (previousStepIndex !== null) indentBlock(lines, kinds, previousStepIndex, stepIndex);
    });
    return lines.join("\n");
}

function main(filePaths) {
    let changedFiles = 0;
    for (const filePath of filePaths) {
        const source = fs.readFileSync(filePath, "utf8");
        const joined = joinOrderedLists(source);
        if (joined !== source) {
            fs.writeFileSync(filePath, joined);
            changedFiles++;
        }
    }
    console.log(`join-ordered-lists: ${changedFiles} file(s) changed`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
    main(process.argv.slice(2));
}
