function parseAllowedOrigins(value) {
    return value
        .split(",")
        .map((origin) => origin.trim())
        .filter(Boolean)
        .map((origin) => {
            let parsed;
            try {
                parsed = new URL(origin);
            } catch {
                throw new Error(`Invalid frontend origin: ${origin}`);
            }
            if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
                throw new Error(`Invalid frontend origin protocol: ${origin}`);
            }
            return parsed.origin;
        });
}

function isLocalDevelopmentOrigin(origin) {
    try {
        const parsed = new URL(origin);
        return parsed.protocol === "http:" &&
            (parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1");
    } catch {
        return false;
    }
}

function createCorsOptions(environment = process.env) {
    const allowedOrigins = parseAllowedOrigins(environment.FRONTEND_ORIGINS || "");
    const isProduction = environment.NODE_ENV === "production";

    if (isProduction && allowedOrigins.length === 0) {
        throw new Error("Missing required configuration: FRONTEND_ORIGINS");
    }

    return {
        origin(origin, callback) {
            if (
                !origin ||
                allowedOrigins.includes(origin) ||
                (!isProduction && isLocalDevelopmentOrigin(origin))
            ) {
                return callback(null, true);
            }
            return callback(new Error("Origin is not allowed by CORS"));
        }
    };
}

module.exports = createCorsOptions;
