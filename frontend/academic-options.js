(function (global) {
    'use strict';

    const branches = ['IT', 'EE', 'CE'];
    const semesters = Array.from({ length: 8 }, (_, index) => String(index + 1));
    const legacyBranches = { CSE: 'IT', ECE: 'CE' };

    function populate(select, values, placeholder) {
        const selectedValue = select.value;
        select.replaceChildren(new Option(placeholder, ''));
        values.forEach((value) => select.add(new Option(value, value)));
        select.value = legacyBranches[selectedValue] || selectedValue;
    }

    document.querySelectorAll('[data-academic-options="branches"]').forEach((select) => {
        populate(select, branches, select.dataset.placeholder || 'Select branch');
    });
    document.querySelectorAll('[data-academic-options="semesters"]').forEach((select) => {
        populate(select, semesters, select.dataset.placeholder || 'Select semester');
    });

    global.ERP_ACADEMIC_OPTIONS = Object.freeze({
        branches: Object.freeze(branches),
        semesters: Object.freeze(semesters)
    });
})(window);
