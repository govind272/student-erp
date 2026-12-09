const fs = require("fs");
const path = require("path");

const sourceDirectory = __dirname;
const outputDirectory = path.join(sourceDirectory, "dist");
const excludedEntries = new Set([
    "build.js",
    "dist",
    "node_modules",
    "package-lock.json",
    "package.json"
]);

function copySiteFiles(source, destination) {
    fs.mkdirSync(destination, { recursive: true });
    for (const entry of fs.readdirSync(source, { withFileTypes: true })) {
        if (
            excludedEntries.has(entry.name) ||
            entry.name === ".git" ||
            /^\.env(?:\.|$)/.test(entry.name)
        ) continue;

        const sourcePath = path.join(source, entry.name);
        const destinationPath = path.join(destination, entry.name);
        if (entry.isDirectory()) {
            copySiteFiles(sourcePath, destinationPath);
        } else if (entry.isFile()) {
            fs.copyFileSync(sourcePath, destinationPath);
        }
    }
}

const apiBaseUrl = (process.env.ERP_API_BASE_URL || "").trim();
if (process.env.NETLIFY === "true" && !apiBaseUrl) {
    throw new Error("Set ERP_API_BASE_URL in the Netlify environment.");
}

let normalizedApiBaseUrl = "";
if (apiBaseUrl) {
    let parsed;
    try {
        parsed = new URL(apiBaseUrl);
    } catch {
        throw new Error("ERP_API_BASE_URL must be an absolute HTTP(S) URL.");
    }
    const isLocalHttpUrl = parsed.protocol === "http:" &&
        (parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1");
    if (parsed.protocol !== "https:" && !isLocalHttpUrl) {
        throw new Error("ERP_API_BASE_URL must use HTTPS outside localhost.");
    }
    if (parsed.username || parsed.password || parsed.search || parsed.hash) {
        throw new Error("ERP_API_BASE_URL must not include credentials, a query string, or a fragment.");
    }
    normalizedApiBaseUrl = `${parsed.origin}${parsed.pathname.replace(/\/+$/, "")}`;
}

const chartSource = path.join(
    sourceDirectory,
    "node_modules",
    "chart.js",
    "dist",
    "chart.umd.js"
);
if (!fs.existsSync(chartSource)) {
    throw new Error("Chart.js is missing. Run npm ci in the frontend directory first.");
}
const vendorDirectory = path.join(sourceDirectory, "vendor");
fs.mkdirSync(vendorDirectory, { recursive: true });
fs.copyFileSync(chartSource, path.join(vendorDirectory, "chart.umd.js"));

fs.rmSync(outputDirectory, { recursive: true, force: true });
copySiteFiles(sourceDirectory, outputDirectory);
if (normalizedApiBaseUrl) {
    const apiConfigPath = path.join(outputDirectory, "api-config.js");
    const apiConfig = fs.readFileSync(apiConfigPath, "utf8");
    fs.writeFileSync(
        apiConfigPath,
        `window.ERP_API_BASE_URL = ${JSON.stringify(normalizedApiBaseUrl)};\n${apiConfig}`
    );
}

console.log(`Static frontend built at ${outputDirectory}`);
