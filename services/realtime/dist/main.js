"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const core_1 = require("@nestjs/core");
const realtime_module_1 = require("./realtime.module");
async function bootstrap() {
    const app = await core_1.NestFactory.create(realtime_module_1.RealtimeModule);
    const port = Number(process.env.PORT || process.env.REALTIME_PORT || 4000);
    await app.listen(port);
    console.log(`SafeBus realtime gateway listening on :${port}`);
}
bootstrap();
