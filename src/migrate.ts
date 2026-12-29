import { pool } from './db.js'
import { readFileSync } from 'node:fs'
await pool.query(readFileSync('migrations/001.sql', 'utf8'))
await pool.end()
