(function (global) {
    'use strict';

    const metaBaseUrl = document.querySelector('meta[name="erp-api-base-url"]');
    const configuredBaseUrl = global.ERP_API_BASE_URL ||
        (metaBaseUrl ? metaBaseUrl.content.trim() : '');
    const defaultApiPort = 5000;
    const defaultBaseUrl =
        `${global.location.protocol}//${global.location.hostname}:${defaultApiPort}`;
    const apiBaseUrl = configuredBaseUrl || defaultBaseUrl;

    global.ERP_CONFIG = Object.freeze({
        apiBaseUrl: apiBaseUrl.replace(/\/+$/, '')
    });
})(window);
