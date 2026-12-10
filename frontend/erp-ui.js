(function () {
    'use strict';

    const API = window.ERP_CONFIG.apiBaseUrl;
    const body = document.body;
    const pathname = window.location.pathname.split('/').pop() || 'dashboard.html';
    const adminToken = localStorage.getItem('adminToken');
    const facultyToken = localStorage.getItem('token');
    const studentToken = localStorage.getItem('studentToken');
    const role = studentToken
        ? 'student'
        : facultyToken && (pathname.startsWith('faculty-') ||
            (pathname === 'achievements.html' && !adminToken))
            ? 'faculty'
            : 'admin';

    const navigation = {
        admin: [
            ['🏠', 'Dashboard', 'dashboard.html'],
            ['⏳', 'Pending approvals', 'pending-students.html'],
            ['🎓', 'Students', 'students.html'],
            ['👩‍🏫', 'Faculty', 'faculty.html'],
            ['🔗', 'Faculty subjects', 'faculty-subjects.html'],
            ['📚', 'Subjects', 'subjects.html'],
            ['💳', 'Fees', 'fees.html'],
            ['📅', 'Timetable', 'timetable.html'],
            ['📢', 'Notices', 'notices.html'],
            ['🏆', 'Achievements', 'achievements.html'],
            ['📝', 'Attendance & results', null, 'Coming soon'],
            ['🏢', 'Departments', null, 'Coming soon'],
            ['📊', 'Reports', null, 'Coming soon'],
            ['⚙️', 'Settings', null, 'Coming soon']
        ],
        faculty: [
            ['🏠', 'Dashboard', 'faculty-dashboard.html'],
            ['📚', 'My subjects', 'faculty-academics.html#subjects'],
            ['🎓', 'Students', 'faculty-academics.html#students'],
            ['📝', 'Attendance', 'faculty-academics.html#attendance'],
            ['📊', 'Marks & results', 'faculty-academics.html#results'],
            ['📌', 'Assignments', 'faculty-academics.html#assignments'],
            ['📅', 'Timetable', 'faculty-academics.html#timetable'],
            ['📢', 'Notices', 'faculty-academics.html#notices'],
            ['🏆', 'Achievements', 'achievements.html']
        ],
        student: [
            ['🏠', 'Student home', 'student-dashboard.html'],
            ['👤', 'My profile', 'student-dashboard.html#profile'],
            ['📚', 'My subjects', 'student-dashboard.html#subjects'],
            ['📅', 'Attendance', 'student-dashboard.html#attendance'],
            ['📊', 'Marks & results', 'student-dashboard.html#results'],
            ['📌', 'Assignments', 'student-dashboard.html#assignments'],
            ['📢', 'Notices', 'student-dashboard.html#notices'],
            ['🏆', 'Achievements', 'student-dashboard.html#achievements'],
            ['💳', 'Fee status', null, 'Coming soon'],
            ['🗓️', 'My timetable', null, 'Coming soon'],
            ['📁', 'Documents', null, 'Coming soon']
        ]
    };

    function isActive(href) {
        if (!href) return false;
        const [targetPage, targetHash] = href.split('#');
        if (targetPage !== pathname) return false;
        if (!targetHash) return !window.location.hash || pathname === 'dashboard.html' ||
            pathname === 'faculty-dashboard.html' || pathname === 'student-dashboard.html';
        return window.location.hash === `#${targetHash}`;
    }

    function renderNavigation() {
        const sidebar = document.querySelector('.sidebar');
        const menu = sidebar && sidebar.querySelector('.menu');
        if (!sidebar || !menu) return;

        menu.replaceChildren();
        navigation[role].forEach(([icon, label, href, badge]) => {
            const item = document.createElement('li');
            if (isActive(href)) item.classList.add('active');

            if (href) {
                const link = document.createElement('a');
                link.href = href;
                link.title = label;
                link.setAttribute('aria-current', isActive(href) ? 'page' : 'false');
                link.innerHTML =
                    `<span class="erp-nav-icon" aria-hidden="true">${icon}</span>` +
                    `<span class="erp-nav-label"></span>`;
                link.querySelector('.erp-nav-label').textContent = label;
                item.appendChild(link);
            } else {
                item.classList.add('erp-nav-unavailable');
                item.setAttribute('aria-disabled', 'true');
                item.title = `${label} — ${badge}`;
                const text = document.createElement('span');
                text.className = 'erp-nav-disabled';
                text.innerHTML =
                    `<span class="erp-nav-icon" aria-hidden="true">${icon}</span>` +
                    '<span class="erp-nav-label"></span><span class="erp-nav-soon"></span>';
                text.querySelector('.erp-nav-label').textContent = label;
                text.querySelector('.erp-nav-soon').textContent = badge;
                item.appendChild(text);
            }
            menu.appendChild(item);
        });

        const brand = sidebar.querySelector('.logo');
        if (brand) {
            brand.replaceChildren();
            const emblem = document.createElement('img');
            emblem.className = 'erp-brand-emblem';
            emblem.src = 'assets/rec-bijnor-crest.png';
            emblem.alt = 'REC Bijnor emblem';

            const copy = document.createElement('span');
            copy.className = 'erp-brand-copy';
            const name = document.createElement('strong');
            name.className = 'erp-brand-name';
            name.textContent = 'Rajkiya Engineering College';
            const subtitle = document.createElement('small');
            subtitle.className = 'erp-brand-subtitle';
            subtitle.textContent = 'Bijnor · Student ERP';
            copy.append(name, subtitle);
            brand.append(emblem, copy);
        }

        const logout = sidebar.querySelector('.logout');
        if (logout) {
            logout.setAttribute('role', 'button');
            logout.setAttribute('tabindex', '0');
            logout.setAttribute('aria-label', 'Log out');
            logout.innerHTML = '<span aria-hidden="true">↪</span><span class="erp-logout-label">Log out</span>';
            logout.addEventListener('keydown', (event) => {
                if (event.key === 'Enter' || event.key === ' ') {
                    event.preventDefault();
                    logout.click();
                }
            });
        }
    }

    function createTopbar() {
        const topbar = document.querySelector('.topbar');
        if (!topbar || !document.querySelector('.sidebar')) return;

        const heading = Array.from(topbar.children).find((child) =>
            !child.classList.contains('profile')
        );
        if (heading) {
            const start = document.createElement('div');
            start.className = 'erp-topbar-start';
            const toggle = document.createElement('button');
            toggle.type = 'button';
            toggle.className = 'erp-sidebar-toggle';
            toggle.setAttribute('aria-label', 'Toggle navigation');
            toggle.setAttribute('aria-expanded', 'false');
            toggle.textContent = '☰';
            start.append(toggle, heading);
            topbar.insertBefore(start, topbar.firstChild);
        }

        let profile = topbar.querySelector('.profile');
        if (!profile) {
            profile = document.createElement('div');
            profile.className = 'profile';
            profile.textContent = role === 'admin'
                ? `👤 ${localStorage.getItem('adminName') || 'Admin'}`
                : role === 'faculty'
                    ? `👤 ${localStorage.getItem('facultyName') || 'Faculty'}`
                    : `👤 ${localStorage.getItem('studentName') || 'Student'}`;
        }

        const actions = document.createElement('div');
        actions.className = 'erp-topbar-actions';
        let search = document.getElementById('studentSearch');
        if (!search) {
            search = document.createElement('input');
            search.type = 'search';
        } else {
            const searchBox = search.closest('.search-box');
            if (searchBox) searchBox.remove();
        }
        search.classList.add('erp-global-search');
        search.placeholder = pathname === 'dashboard.html'
            ? 'Search students, faculty, subjects...'
            : search.id === 'studentSearch'
                ? 'Search students...'
                : 'Search this page...';
        search.setAttribute(
            'aria-label',
            pathname === 'dashboard.html'
                ? 'Search students, faculty, and subjects'
                : 'Search visible records on this page'
        );

        const notification = document.createElement('button');
        notification.type = 'button';
        notification.className = 'erp-icon-button erp-notification-button';
        notification.setAttribute('aria-label', 'Open notifications');
        notification.title = 'Open notifications';
        notification.textContent = '🔔';
        notification.addEventListener('click', () => {
            if (role === 'admin') {
                window.location.href = 'pending-students.html';
            } else if (role === 'faculty') {
                window.location.href = 'faculty-academics.html#notices';
            } else {
                window.location.href = 'student-dashboard.html#notices';
            }
        });

        const menu = document.createElement('div');
        menu.className = 'erp-profile-menu';
        menu.setAttribute('role', 'menu');
        const logoutButton = document.createElement('button');
        logoutButton.type = 'button';
        logoutButton.setAttribute('role', 'menuitem');
        logoutButton.textContent = 'Log out';
        logoutButton.addEventListener('click', () => {
            const sidebarLogout = document.querySelector('.sidebar .logout');
            if (sidebarLogout) sidebarLogout.click();
        });
        menu.appendChild(logoutButton);

        profile.setAttribute('role', 'button');
        profile.setAttribute('tabindex', '0');
        profile.setAttribute('aria-haspopup', 'menu');
        profile.setAttribute('aria-expanded', 'false');
        profile.setAttribute('title', 'Open profile menu');
        profile.addEventListener('click', () => {
            const open = menu.classList.toggle('is-open');
            profile.setAttribute('aria-expanded', String(open));
        });
        profile.addEventListener('keydown', (event) => {
            if (event.key === 'Enter' || event.key === ' ') {
                event.preventDefault();
                profile.click();
            }
        });

        actions.append(search, notification, profile, menu);
        topbar.appendChild(actions);

        document.addEventListener('click', (event) => {
            if (!actions.contains(event.target)) {
                menu.classList.remove('is-open');
                profile.setAttribute('aria-expanded', 'false');
            }
        });

        const toggle = topbar.querySelector('.erp-sidebar-toggle');
        const backdrop = document.createElement('button');
        backdrop.type = 'button';
        backdrop.className = 'erp-nav-backdrop';
        backdrop.setAttribute('aria-label', 'Close navigation');
        document.body.appendChild(backdrop);

        function toggleNavigation() {
            if (window.matchMedia('(max-width: 900px)').matches) {
                body.classList.toggle('erp-nav-open');
                toggle.setAttribute('aria-expanded', String(body.classList.contains('erp-nav-open')));
            } else {
                const collapsed = body.classList.toggle('erp-sidebar-collapsed');
                toggle.setAttribute('aria-expanded', String(!collapsed));
                localStorage.setItem('erpSidebarCollapsed', String(collapsed));
            }
        }

        const isMobile = window.matchMedia('(max-width: 900px)').matches;
        if (isMobile) body.classList.remove('erp-nav-open');
        if (localStorage.getItem('erpSidebarCollapsed') === 'true' && !isMobile) {
            body.classList.add('erp-sidebar-collapsed');
        }
        toggle.setAttribute('aria-expanded', String(
            !isMobile && !body.classList.contains('erp-sidebar-collapsed')
        ));

        toggle.addEventListener('click', toggleNavigation);
        backdrop.addEventListener('click', () => {
            body.classList.remove('erp-nav-open');
            toggle.setAttribute('aria-expanded', 'false');
        });
        document.querySelectorAll('.sidebar .menu a').forEach((link) => {
            link.addEventListener('click', () => {
                body.classList.remove('erp-nav-open');
                toggle.setAttribute('aria-expanded', 'false');
            });
        });
        window.addEventListener('resize', () => {
            body.classList.remove('erp-nav-open');
            toggle.setAttribute(
                'aria-expanded',
                String(!window.matchMedia('(max-width: 900px)').matches &&
                    !body.classList.contains('erp-sidebar-collapsed'))
            );
        });

        if (role === 'admin' && adminToken) {
            fetch(`${API}/dashboard/stats`, {
                headers: { Authorization: `Bearer ${adminToken}` }
            }).then((response) => response.ok ? response.json() : null)
                .then((stats) => {
                    if (!stats || !stats.pendingStudents) return;
                    const count = document.createElement('span');
                    count.className = 'erp-notification-count';
                    count.textContent = String(stats.pendingStudents);
                    notification.appendChild(count);
                    notification.setAttribute(
                        'aria-label',
                        `${stats.pendingStudents} pending student approval(s)`
                    );
                })
                .catch((error) => console.error('Notification count load error:', error));
        }

        search.addEventListener('input', () => {
            filterTables(search.value);
            if (pathname !== 'dashboard.html') filterCards(search.value);
        });
    }

    function filterTables(value) {
        const query = value.trim().toLocaleLowerCase();
        document.querySelectorAll('table').forEach((table) => {
            const body = table.tBodies[0];
            if (!body) return;
            const state = getTableState(table);
            state.query = query;
            state.page = 0;
            renderTable(table, state);
        });
    }

    function filterCards(value) {
        const query = value.trim().toLocaleLowerCase();
        document.querySelectorAll('.student-list article, .subject-card, .quick-actions a').forEach((item) => {
            item.hidden = Boolean(query) && !item.textContent.toLocaleLowerCase().includes(query);
        });
    }

    const tableStates = new WeakMap();

    function getTableRows(table) {
        const body = table.tBodies[0];
        if (!body) return [];
        return Array.from(body.rows).filter((row) =>
            !row.dataset.erpGenerated &&
            !row.classList.contains('empty-state') &&
            !(row.cells.length === 1 && row.cells[0].colSpan > 1)
        );
    }

    function getTableState(table) {
        let state = tableStates.get(table);
        if (state) return state;

        state = { query: '', page: 0, pageSize: 10, sortIndex: -1, direction: 1 };
        tableStates.set(table, state);
        const headers = table.tHead ? Array.from(table.tHead.rows[0].cells) : [];
        headers.forEach((header, index) => {
            if (/^(action|actions)$/i.test(header.textContent.trim())) return;
            header.setAttribute('aria-sort', 'none');
            header.setAttribute('tabindex', '0');
            const indicator = document.createElement('span');
            indicator.className = 'erp-sort-indicator';
            indicator.setAttribute('aria-hidden', 'true');
            indicator.textContent = '↕';
            header.appendChild(indicator);
            const sort = () => {
                if (state.sortIndex === index) state.direction *= -1;
                else {
                    state.sortIndex = index;
                    state.direction = 1;
                }
                headers.forEach((item) => {
                    item.setAttribute('aria-sort', 'none');
                    const icon = item.querySelector('.erp-sort-indicator');
                    if (icon) icon.textContent = '↕';
                });
                header.setAttribute('aria-sort', state.direction === 1 ? 'ascending' : 'descending');
                indicator.textContent = state.direction === 1 ? '↑' : '↓';
                state.page = 0;
                renderTable(table, state);
            };
            header.addEventListener('click', sort);
            header.addEventListener('keydown', (event) => {
                if (event.key === 'Enter' || event.key === ' ') {
                    event.preventDefault();
                    sort();
                }
            });
        });

        const wrapper = table.closest('.table-wrap, .table-responsive, .table-container, .table-box') || table.parentElement;
        state.controls = document.createElement('div');
        state.controls.className = 'erp-table-pagination';
        state.summary = document.createElement('span');
        state.actions = document.createElement('div');
        state.actions.className = 'erp-pagination-actions';
        state.previous = document.createElement('button');
        state.previous.type = 'button';
        state.previous.textContent = 'Previous';
        state.next = document.createElement('button');
        state.next.type = 'button';
        state.next.textContent = 'Next';
        state.previous.addEventListener('click', () => {
            state.page = Math.max(0, state.page - 1);
            renderTable(table, state);
        });
        state.next.addEventListener('click', () => {
            state.page += 1;
            renderTable(table, state);
        });
        state.actions.append(state.previous, state.next);
        state.controls.append(state.summary, state.actions);
        wrapper.insertAdjacentElement('afterend', state.controls);

        state.observer = new MutationObserver(() => {
            const rows = getTableRows(table);
            const current = state.lastRows || [];
            if (rows.length !== current.length || rows.some((row) => !current.includes(row))) {
                renderTable(table, state);
            }
        });
        if (table.tBodies[0]) {
            state.observer.observe(table.tBodies[0], { childList: true });
        }
        renderTable(table, state);
        return state;
    }

    function renderTable(table, state) {
        const body = table.tBodies[0];
        if (!body) return;
        const allRows = getTableRows(table);
        state.lastRows = allRows.slice();
        const query = state.query;
        const matchingRows = allRows.filter((row) =>
            row.textContent.toLocaleLowerCase().includes(query)
        );

        const emptyRows = Array.from(body.rows).filter((row) =>
            !row.dataset.erpGenerated && (row.classList.contains('empty-state') ||
                (row.cells.length === 1 && row.cells[0].colSpan > 1))
        );
        emptyRows.forEach((row) => { row.hidden = allRows.length > 0; });

        let noMatch = body.querySelector('[data-erp-generated="search"]');
        if (query && allRows.length > 0 && matchingRows.length === 0) {
            if (!noMatch) {
                noMatch = document.createElement('tr');
                noMatch.dataset.erpGenerated = 'search';
                const cell = document.createElement('td');
                cell.className = 'empty-state';
                cell.textContent = 'No matching records.';
                noMatch.appendChild(cell);
                body.appendChild(noMatch);
            }
            noMatch.cells[0].colSpan = table.tHead ? table.tHead.rows[0].cells.length : 1;
            noMatch.hidden = false;
        } else if (noMatch) {
            noMatch.hidden = true;
        }

        const sortHeader = state.sortIndex >= 0 && table.tHead
            ? table.tHead.rows[0].cells[state.sortIndex]
            : null;
        if (sortHeader) {
            matchingRows.sort((left, right) => {
                const first = left.cells[state.sortIndex]?.textContent.trim() || '';
                const second = right.cells[state.sortIndex]?.textContent.trim() || '';
                return first.localeCompare(second, undefined, { numeric: true, sensitivity: 'base' }) *
                    state.direction;
            });
        }

        const pageCount = Math.max(1, Math.ceil(matchingRows.length / state.pageSize));
        state.page = Math.min(state.page, pageCount - 1);
        matchingRows.forEach((row) => body.appendChild(row));
        const start = state.page * state.pageSize;
        const visible = new Set(matchingRows.slice(start, start + state.pageSize));
        allRows.forEach((row) => { row.hidden = !visible.has(row); });
        state.summary.textContent = matchingRows.length === 0
            ? 'No records'
            : `Showing ${start + 1}–${Math.min(start + state.pageSize, matchingRows.length)} of ${matchingRows.length}`;
        state.previous.disabled = state.page === 0;
        state.next.disabled = state.page >= pageCount - 1;
        state.controls.hidden = matchingRows.length <= state.pageSize;
    }

    body.classList.add('erp-shell');
    if (document.querySelector('.login-container, .register-container')) {
        body.classList.add('erp-auth-page');
        return;
    }

    renderNavigation();
    createTopbar();
    document.querySelectorAll('table').forEach((table) => getTableState(table));
    window.addEventListener('hashchange', renderNavigation);
})();
