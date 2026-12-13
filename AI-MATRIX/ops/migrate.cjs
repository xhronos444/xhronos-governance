'use strict';
const fs=require('node:fs');
const path=require('node:path');
const files=['identitas/persistence.sql','veritas/persistence.sql','iudicium/persistence.sql','ops/persistence.sql'];
const statements=()=>files.map(f=>fs.readFileSync(path.resolve(__dirname,'..',f),'utf8').replace(/^\s*(BEGIN|COMMIT);\s*$/gmi,'')).join('\n');
async function migrate(pool){
 const c=await pool.connect();
 try{
  await c.query('BEGIN');
  await c.query('SELECT pg_advisory_xact_lock(681411037)');
  await c.query('CREATE TABLE IF NOT EXISTS public.matrix_migration (version int PRIMARY KEY)');
  const q=await c.query('SELECT version FROM public.matrix_migration WHERE version=1');
  if(!q.rowCount){await c.query(statements());await c.query('INSERT INTO public.matrix_migration VALUES (1)');}
  await c.query('COMMIT');
 }catch(e){await c.query('ROLLBACK');throw e;}finally{c.release();}
}
if(require.main===module){
 const {Pool}=require('pg');
 if(!process.env.MATRIX_MIGRATION_DATABASE_URL)throw Error('MATRIX_MIGRATION_DATABASE_URL required');
 const p=new Pool({connectionString:process.env.MATRIX_MIGRATION_DATABASE_URL});
 migrate(p).then(()=>console.log('Matrix migration 1 applied')).catch(e=>{console.error(e.code??'migration failed');process.exitCode=1;}).finally(()=>p.end());
}
module.exports={migrate,statements};
