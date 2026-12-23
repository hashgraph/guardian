# Methodology Library review prompt

Usage: start a session in the repository root and say "Follow `utils/methodology-library/review-prompt.md`". Everything below the line is the prompt.

---

Review the Methodology Library (`Methodology Library/`) after my changes: verify that every README index is up to date and every link is correct, including the `DLT Earth Methodology Bounty Programme` folder and its candidates. Fix what you find, then run the linter.

## Rules

- Everything you write into the repository is in English. Do not hard-wrap Markdown.
- Scope: fix indexes, links, folder listings and README statements that are wrong. Do not rewrite contributor content beyond a broken link or a stale path. Mention other improvements instead of making them.
- Never invent facts. If a README needs an official methodology URL, find it with a web search, use only an official standard-body page and tell me which one you used so I can confirm it. If you cannot find it, leave it out and say so.
- Ask before deleting files or folders, and before staging or committing. Do not stage or commit anything unless I ask.
- Running `utils/methodology-library/lint-markdown.sh` (it downloads the pinned `markdownlint-cli2` through `npx`) is authorized by this prompt. Do not run it with `--fix`: it would also rewrite community contributions.
- Temporary scripts and outputs go to the session scratchpad, not to the repository.

## Step 1: see what changed

1. `git status --short -- "Methodology Library"` and `git log --oneline -5`. Summarize renames at folder level (filter out `.png`), because most breakage comes from moved or renamed folders.
2. Read the root `README.md`, the README of every folder that changed, and the bounty `README.md`.

## Step 2: run the automatic checks

Save the script below as `verify_library.py` in the scratchpad and run it with `python3 -I verify_library.py "<absolute path of Methodology Library>"`. Fix every finding, then rerun until the only remaining findings are known ones (see "Known findings").

| Finding | Meaning | Usual fix |
| --- | --- | --- |
| BROKEN LINK | A relative link in a `.md` points to a missing path | Point it to the new location; if the target was removed, remove the entry |
| CASE MISMATCH | The link only resolves with different letter case (works on macOS, breaks on GitHub) | Use the exact file name (`README.md`, `readme.md`, `Readme.md` all occur) |
| EMPTY README | A `README.md` with no content | Fill it with a short index of its folder if the folder is linked from an index; otherwise report it |
| CHILD NOT LISTED | An index README does not link a child folder that has a README or policy files | Add the child to that README |
| NOT IN ROOT README | An index README lists a folder that the root README does not reach | Add it to the root README at the matching nesting level |
| CANDIDATE NOT LINKED | A `Candidate N` folder is missing from the bounty README, its methodology README or the root README | Add it everywhere it is missing |

```python
#!/usr/bin/env python3
"""Checks the Methodology Library indexes. Usage: python3 -I verify_library.py "<path to Methodology Library>"

1. BROKEN LINK        relative link in any .md that points to a missing file/folder
2. CHILD NOT LISTED   an index README (folder with no policy file of its own) does not link a child folder that has a README or policy files
3. NOT IN ROOT README a folder that an index README lists is not reached by the root README
4. CANDIDATE NOT LINKED a `Candidate N` folder is missing from the bounty README, its methodology README or the root README
5. EMPTY README       README.md with no content
6. CASE MISMATCH      link whose path exists only with different letter case (breaks on GitHub/Linux)
"""
import os, re, sys, urllib.parse

ROOT = os.path.abspath(sys.argv[1])
ARTEFACTS = ('.policy', '.tool', '.module', '.schema')
LINK = re.compile(r'\[[^\]]*\]\((<[^>]+>|[^)\s]+)(?:\s+"[^"]*")?\)')
SKIP = {'.git', 'node_modules'}

def walk():
    for dp, dn, fn in os.walk(ROOT):
        dn[:] = sorted(d for d in dn if d not in SKIP)
        yield dp, dn, fn

def links_of(path):
    text = re.sub(r'```.*?```', '', open(path, encoding='utf-8').read(), flags=re.S)
    for m in LINK.finditer(text):
        target = m.group(1)
        target = target[1:-1] if target.startswith('<') else target
        if re.match(r'^(https?:|mailto:|#)', target):
            continue
        target = urllib.parse.unquote(target.split('#')[0])
        if target:
            yield target

def exists_exact_case(full):
    """os.path.exists is case-insensitive on macOS; compare each component with the real listing."""
    rel = os.path.relpath(full, '/')
    cur = '/'
    for part in rel.split(os.sep):
        if part in ('', '.'):
            continue
        try:
            names = os.listdir(cur)
        except OSError:
            return False
        if part not in names:
            return False
        cur = os.path.join(cur, part)
    return True

def has_artefacts(folder):
    return any(f.endswith(ARTEFACTS) for _, _, fn in os.walk(folder) for f in fn)

problems = 0
def report(kind, where, detail=''):
    global problems
    problems += 1
    print(f'{kind:18} {os.path.relpath(where, ROOT)}  {detail}'.rstrip())

# 1, 6, 5
for dp, _, fn in walk():
    for f in fn:
        if f.lower() == 'readme.md' and os.path.getsize(os.path.join(dp, f)) == 0:
            report('EMPTY README', os.path.join(dp, f))
        if not f.lower().endswith('.md'):
            continue
        path = os.path.join(dp, f)
        for target in links_of(path):
            full = os.path.normpath(os.path.join(dp, target))
            if not os.path.exists(full):
                report('BROKEN LINK', path, '-> ' + target)
            elif not exists_exact_case(full):
                report('CASE MISMATCH', path, '-> ' + target)

def linked_paths(readme):
    out = set()
    for target in links_of(readme):
        p = os.path.normpath(os.path.join(os.path.dirname(readme), target))
        out.add(p)
        out.add(os.path.dirname(p))
    return out

def covered(folder, linked):
    return any(l == folder or l.startswith(folder + os.sep) for l in linked)

# Subfolders that are part of a policy bundle, never listed in an index
GENERIC = {'policies', 'policy', 'schemas', 'schema', 'assets', 'tests', 'test', 'docs', 'evidence', 'reference',
           'sample-data', 'screenshots', 'calculation', 'logic', 'images', 'v1', 'test-curls', 'test-fixtures'}
def is_generic(name):
    return name.lower() in GENERIC

def holds_policy_files(folder):
    return any(f.endswith(ARTEFACTS) for f in os.listdir(folder))

def is_listable(child):
    """A methodology/section folder: has its own README or policy files, somewhere beneath."""
    return not is_generic(os.path.basename(child)) and (
        os.path.exists(os.path.join(child, 'README.md')) or has_artefacts(child))

# 2. Index READMEs (folders that hold no policy file themselves) must list every listable child folder
index_readmes = []
for dp, dn, fn in walk():
    readme = next((f for f in fn if f.lower() == 'readme.md'), None)
    if not readme or holds_policy_files(dp):
        continue
    path = os.path.join(dp, readme)
    index_readmes.append((dp, path))
    linked = linked_paths(path)
    for d in dn:
        child = os.path.join(dp, d)
        if is_listable(child) and not covered(child, linked):
            report('CHILD NOT LISTED', path, f'-> {d}')

# 3. The root README must also reach every folder that an index README lists (the root repeats the whole tree)
root_linked = linked_paths(os.path.join(ROOT, 'README.md'))
for dp, path in index_readmes:
    if dp == ROOT:
        continue
    for target in links_of(path):
        full = os.path.normpath(os.path.join(os.path.dirname(path), target))
        if not (os.path.isdir(full) or os.path.basename(full).lower() == 'readme.md'):
            continue  # links to plain files (images, pdfs, .policy) are not part of the index tree
        folder = full if os.path.isdir(full) else os.path.dirname(full)
        relative_parts = os.path.relpath(folder, dp).split(os.sep)
        if folder == dp or '..' in relative_parts or any(is_generic(part) for part in relative_parts):
            continue
        if os.path.exists(full) and not covered(folder, root_linked):
            report('NOT IN ROOT README', path, '-> ' + os.path.relpath(full, dp))

# 4. Every bounty candidate must be referenced by the bounty README, the README of its methodology and the root README
bounty = next((d for d in os.listdir(ROOT) if d.startswith('DLT Earth')), None)
if bounty:
    bounty_dir = os.path.join(ROOT, bounty)
    for dp, dn, fn in walk():
        for d in dn:
            if not d.lower().startswith('candidate'):
                continue
            candidate = os.path.join(dp, d)
            for label, readme in (('bounty README', os.path.join(bounty_dir, 'README.md')),
                                  ('methodology README', os.path.join(dp, 'README.md')),
                                  ('root README', os.path.join(ROOT, 'README.md'))):
                if not os.path.exists(readme):
                    report('NO README', dp, f'(needed to reference {d})')
                elif not covered(candidate, linked_paths(readme)):
                    report('CANDIDATE NOT LINKED', readme, f'-> {os.path.relpath(candidate, ROOT)}  [{label}]')

print(f'\n{problems} problem(s)')
```

## Step 3: checks the script cannot do

Do these by reading and by `ls`/`grep`, and fix what is wrong.

**Root `README.md`**

- Each section (Climate offsets/removals, Emission, Work In Progress, Modules, DLT Earth Bounty, Community Contributions, Tutorials) matches the folders on disk: nothing listed that no longer exists, nothing on disk that is missing, names and nesting identical to the folder structure.
- The list of meta files at the top matches the files that exist at the top level of the library (`MANIFEST_SPEC.md`, `policy.schema.json`, `TAG_TAXONOMY.md`, `.markdownlint-rules.jsonc`, any new one).
- The "Best practices" section is present. If `best-practices.pdf` is in the folder, compare it with the PDF (read the pages) and report differences.

**Section and standard-body READMEs** (`Gold Standard`, `Verra`, `Clean Development Mechanism (CDM)`, `Dovu`, `Climate Action Reserve (CAR)`, `Work In Progress`, `Community Contributions`, ...)

- Their lists match the folders they index, and tables of policy files or timestamps point to files that exist.
- Folder trees and file names written inside a README (for example "What's in this folder") match the real files.
- No README says "work in progress", "under development" or "already digitized" for something that moved or changed status.

**DLT Earth Methodology Bounty Programme**

- The table in the bounty `README.md` has one row per methodology folder (`BCarbon/*`, `Gold Standard/*`, `Verra/*`): `ls -d BCarbon/*/ "Gold Standard"/*/ Verra/*/` and compare with the rows.
- Status is consistent with the methodology README. "Digitized" rows have a valid implementation link and the README says it is already digitized. "Open for the bounty" rows do not say it is already digitized.
- The Candidates column lists every `Candidate N` folder of the row. Methodology READMEs that have candidates list them and do not say "Be the first to digitize"; methodology READMEs without candidates keep that sentence.
- A candidate link points to the file that really is its README. File names differ (`README.md`, `readme.md`, `Readme.md`, `README-slice.md`); an empty `readme.md` is not a README. A candidate with no README is linked by its folder.
- Methodology names link to their official page (https). Check that the URLs are not obviously wrong (typos, a different methodology), but do not rewrite them.
- The candidate/standard-body indexes in `Gold Standard/README.md` and `Verra/README.md` (inside the bounty folder) list the methodologies and their candidates.

**References from outside the library**

- `grep -rIn --exclude-dir=node_modules --exclude-dir=.git "Methodology Library" . | grep -v '^./Methodology Library/'` and check that every path found (docs, `SUMMARY.md`, `utils/`, `e2e-tests/`, `.github/`) still exists. For each folder renamed or moved in Step 1, also grep the old name (URL-encoded too, `%20`) in `docs/`.
- Inside the library, grep the old names of renamed folders in plain text and code spans, not only in links (for example `Methodology Library/Gold Standard/...` in a contributor's notes).

## Step 4: linter

1. `utils/methodology-library/lint-markdown.sh > <scratchpad>/lint.txt 2>&1`. The library has several hundred pre-existing errors; that is expected.
2. Report only the errors in the Markdown files that were modified or added (do not rely on substring matching of file names: `README.md` matches every README). Use exact path matches:

```python
import re, subprocess
status = subprocess.run(['git', 'status', '--short', '-z', '--', 'Methodology Library'], capture_output=True, text=True).stdout
touched = {entry[3:].replace('Methodology Library/', '') for entry in status.split('\0') if entry[:2] in (' M', 'M ', 'MM', '??', 'A ', 'AM')}
for line in open('<scratchpad>/lint.txt', encoding='utf-8'):
    match = re.match(r'^(.*?):(\d+)(?::\d+)? error (\S+)', line)
    if match and match.group(1) in touched:
        print(match.group(1), match.group(2), match.group(3))
```

3. Fix every error in the files you wrote or edited. For errors in untouched lines of a touched file, fix them when the fix is mechanical (blank lines, fence language `text`, list markers) and say so. Do not touch files you did not otherwise change.
4. Rerun the linter and Step 2 until both are clean for the touched files.

## Step 5: report

Answer in the language I used, in short sections:

- what was wrong and what you fixed (by file);
- what is still pending, with the exact error counts, split into "pre-existing, not touched" and "needs my decision";
- anything you could not verify (for example a URL you could not confirm);
- confirm that nothing was staged or committed.

## Known findings (when this prompt was written, 2026-12-23)

These are pre-existing and were left as they are; ignore them unless I ask:

- `EMPTY README`: `DLT Earth Methodology Bounty Programme/Verra/VM0010 .../Candidate 1/readme.md` (the real README of that candidate is `README-slice.md`).
- `CHILD NOT LISTED`: `Dovu/README.md` does not link `MMCM` (the root README does); `Community Contributions/2024-Hackathon/EcoRegenPolicy/README.md` does not link `EcoRegenAlliance-main`.
- About 480 markdownlint errors in files nobody touched, mostly in community contributions and in `DLT Earth Methodology Bounty Programme/**/Candidate */`.
