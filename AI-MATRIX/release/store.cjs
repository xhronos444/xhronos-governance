'use strict';
const {randomUUID}=require('node:crypto');
const {runDemo}=require('../mvp/demo.cjs');
// Internal test adapter only. No public write endpoint.
async function saveSimulation(pool,scenario){const result=runDemo(scenario),id=randomUUID();await pool.query('INSERT INTO matrix_demo.run(id,scenario,result) VALUES($1,$2,$3::jsonb)',[id,scenario,JSON.stringify(result)]);return {id,result};}
module.exports={saveSimulation};