"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.DbService = void 0;
const common_1 = require("@nestjs/common");
const pg_1 = require("pg");
let DbService = class DbService {
    onModuleInit() {
        this.pool = new pg_1.Pool({
            connectionString: process.env.DATABASE_URL,
            max: 20,
        });
    }
    async onModuleDestroy() {
        if (this.pool)
            await this.pool.end();
    }
    get client() {
        return this.pool;
    }
    async query(text, params) {
        const res = await this.pool.query(text, params);
        return res.rows;
    }
    async tx(fn) {
        const conn = await this.pool.connect();
        try {
            await conn.query('BEGIN');
            const q = (t, p) => conn.query(t, p).then((r) => r.rows);
            const out = await fn(q);
            await conn.query('COMMIT');
            return out;
        }
        catch (e) {
            await conn.query('ROLLBACK');
            throw e;
        }
        finally {
            conn.release();
        }
    }
};
exports.DbService = DbService;
exports.DbService = DbService = __decorate([
    (0, common_1.Injectable)()
], DbService);
