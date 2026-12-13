import "dotenv/config";

import { createApp } from "./app.js";
import { createPool } from "./database/pool.js";
import { validateSecret } from "./modules/auth/token.js";

const PORT = Number(process.env.PORT ?? 3000);
const secret = process.env.JWT_SECRET ?? "";

validateSecret(secret);

const pool = createPool(
    process.env.DATABASE_URL ?? ""
);

const app = createApp(pool, secret);

app.listen(PORT, () => {
    console.log(
        `Eventra API running on port ${PORT}`
    );
});
