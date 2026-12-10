const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const {
    BRANCHES,
    isValidBranch,
    normalizeBranch,
    normalizeSemester,
    canonicalBranchSql
} = require('../utils/academic');

test('academic branch values normalize legacy labels and reject unknown branches', () => {
    assert.deepEqual(BRANCHES, ['IT', 'EE', 'CE']);
    assert.equal(normalizeBranch(' cse '), 'IT');
    assert.equal(normalizeBranch('ece'), 'CE');
    assert.equal(isValidBranch('IT'), true);
    assert.equal(isValidBranch('ME'), false);
    assert.equal(isValidBranch(''), false);
});

test('academic semesters are limited to integer values from 1 through 8', () => {
    assert.equal(normalizeSemester('1'), 1);
    assert.equal(normalizeSemester(8), 8);
    assert.equal(normalizeSemester(0), null);
    assert.equal(normalizeSemester(9), null);
    assert.equal(normalizeSemester('2.5'), null);
    assert.equal(normalizeSemester(''), null);
});

test('legacy branch SQL maps CSE to IT and ECE to CE', () => {
    const sql = canonicalBranchSql('students.branch');
    assert.match(sql, /WHEN 'CSE' THEN 'IT'/);
    assert.match(sql, /WHEN 'ECE' THEN 'CE'/);
    assert.throws(() => canonicalBranchSql('branch; DROP TABLE students'), /Invalid branch column/);
});

test('frontend academic dropdowns expose the same branches and semesters', () => {
    class FakeOption {
        constructor(text, value) {
            this.text = text;
            this.value = value;
        }
    }

    function fakeSelect(value, placeholder) {
        return {
            value,
            dataset: { placeholder },
            options: [],
            replaceChildren(...options) {
                this.options = options;
                this.value = options.length ? options[0].value : '';
            },
            add(option) {
                this.options.push(option);
            }
        };
    }

    const branchSelect = fakeSelect('', 'Select branch');
    const semesterSelect = fakeSelect('', 'Select semester');
    const document = {
        querySelectorAll(selector) {
            return selector.includes('branches') ? [branchSelect] : [semesterSelect];
        }
    };
    const window = {};
    const sourcePath = path.join(__dirname, '..', '..', 'frontend', 'academic-options.js');
    vm.runInNewContext(fs.readFileSync(sourcePath, 'utf8'), {
        window,
        document,
        Option: FakeOption
    });

    assert.deepEqual(Array.from(window.ERP_ACADEMIC_OPTIONS.branches), BRANCHES);
    assert.deepEqual(
        Array.from(window.ERP_ACADEMIC_OPTIONS.semesters),
        ['1', '2', '3', '4', '5', '6', '7', '8']
    );
    assert.deepEqual(branchSelect.options.map((option) => option.value), ['', ...BRANCHES]);
    assert.deepEqual(
        semesterSelect.options.map((option) => option.value),
        ['', '1', '2', '3', '4', '5', '6', '7', '8']
    );
});

test('student, subject, and timetable pages use the shared academic dropdowns', () => {
    const frontendDirectory = path.join(__dirname, '..', '..', 'frontend');
    const expectedControls = {
        'register.html': ['branches', 'semesters'],
        'students.html': ['branches', 'semesters'],
        'subjects.html': ['branches', 'semesters'],
        'timetable.html': ['branches']
    };

    Object.entries(expectedControls).forEach(([fileName, controls]) => {
        const html = fs.readFileSync(path.join(frontendDirectory, fileName), 'utf8');
        controls.forEach((control) => {
            assert.match(
                html,
                new RegExp(`data-academic-options="${control}"`),
                `${fileName} should use the shared ${control} dropdown`
            );
        });
        assert.match(html, /academic-options\.js/);
    });
});
