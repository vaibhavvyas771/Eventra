
import { createApp } from "./app.js";

const PORT = Number(process.env.PORT ?? 3000);

const app = createApp();

app.listen(PORT, () => {
    console.log(`Eventra API running on port ${PORT}`);
});
