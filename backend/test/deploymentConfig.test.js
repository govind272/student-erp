const test = require("node:test");
const assert = require("node:assert/strict");
const createCorsOptions = require("../config/cors");

function checkOrigin(options, origin) {
    return new Promise((resolve, reject) => {
        options.origin(origin, (error, allowed) => {
            if (error) return reject(error);
            resolve(allowed);
        });
    });
}

test("production CORS allows only configured frontend origins", async () => {
    const options = createCorsOptions({
        NODE_ENV: "production",
        FRONTEND_ORIGINS: "https://erp.example.netlify.app/"
    });

    assert.equal(await checkOrigin(options, "https://erp.example.netlify.app"), true);
    await assert.rejects(
        checkOrigin(options, "https://untrusted.example"),
        /Origin is not allowed by CORS/
    );
    await assert.rejects(
        checkOrigin(options, "http://localhost:5174"),
        /Origin is not allowed by CORS/
    );
});

test("production CORS requires an explicit frontend origin", () => {
    assert.throws(
        () => createCorsOptions({ NODE_ENV: "production", FRONTEND_ORIGINS: "" }),
        /Missing required configuration: FRONTEND_ORIGINS/
    );
});

test("development CORS allows localhost origins without opening production", async () => {
    const options = createCorsOptions({ NODE_ENV: "development" });

    assert.equal(await checkOrigin(options, "http://127.0.0.1:5174"), true);
    await assert.rejects(
        checkOrigin(options, "https://untrusted.example"),
        /Origin is not allowed by CORS/
    );
});
