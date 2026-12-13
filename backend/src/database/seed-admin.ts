import "dotenv/config";
import { ZodError } from "zod";

import { createPool } from "./pool.js";
import { provisionAdmin } from "../modules/auth/admin.js";

async function main(): Promise<void> {
    const requiredVariables = [
        "DATABASE_URL",
        "ADMIN_NAME",
        "ADMIN_EMAIL",
        "ADMIN_PASSWORD"
    ];

    const missing = requiredVariables.filter(
        key => !process.env[key]?.trim()
    );

    if (missing.length > 0) {
        console.error(
            "Missing environment variables:",
            missing.join(", ")
        );

        process.exitCode = 1;
        return;
    }

    const pool = createPool(
        process.env.DATABASE_URL!
    );

    try {
        await provisionAdmin(pool, {
            name: process.env.ADMIN_NAME,
            email: process.env.ADMIN_EMAIL,
            password: process.env.ADMIN_PASSWORD
        });

        console.log(
            "Administrator provisioning completed."
        );
    } finally {
        await pool.end();
    }
}

main().catch(error => {
    if (error instanceof ZodError) {
        console.error("Invalid administrator configuration:");

        for (const issue of error.issues) {
            console.error(
                `${issue.path.join(".")}: ${issue.code}`
            );
        }
    } else if (
        error instanceof Error &&
        error.message ===
            "Cannot provision administrator for an existing regular account"
    ) {
        console.error(error.message);
    } else {
        console.error("Administrator provisioning failed.");

        if (error && typeof error.code === "string") {
            console.error("Error code:", error.code);
        }
    }

    process.exitCode = 1;
});
