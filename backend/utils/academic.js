const BRANCHES = Object.freeze(['IT', 'EE', 'CE']);
const LEGACY_BRANCHES = Object.freeze({ CSE: 'IT', ECE: 'CE' });
const MIN_SEMESTER = 1;
const MAX_SEMESTER = 8;

function normalizeBranch(value) {
    if (typeof value !== 'string') return '';
    const branch = value.trim().toUpperCase();
    return LEGACY_BRANCHES[branch] || branch;
}

function isValidBranch(value) {
    return BRANCHES.includes(normalizeBranch(value));
}

function normalizeSemester(value) {
    const semester = Number(value);
    return Number.isSafeInteger(semester) &&
        semester >= MIN_SEMESTER &&
        semester <= MAX_SEMESTER
        ? semester
        : null;
}

function canonicalBranchSql(column) {
    if (!/^[a-zA-Z_][a-zA-Z0-9_]*(\.[a-zA-Z_][a-zA-Z0-9_]*)?$/.test(column)) {
        throw new Error('Invalid branch column identifier');
    }

    return `CASE UPPER(TRIM(${column}))
        WHEN 'CSE' THEN 'IT'
        WHEN 'ECE' THEN 'CE'
        ELSE UPPER(TRIM(${column}))
    END`;
}

module.exports = {
    BRANCHES,
    LEGACY_BRANCHES,
    MIN_SEMESTER,
    MAX_SEMESTER,
    normalizeBranch,
    isValidBranch,
    normalizeSemester,
    canonicalBranchSql
};
