'use strict';
// Isolated decision lab. No routes, credentials, database or executor.
const {createHash, generateKeyPairSync, sign} = require('node:crypto');
const {spawnSync} = require('node:child_process');
const {join} = require('node:path');
const {Registry} = require('../identitas/registry.cjs');
const {createConsensus} = require('../veritas/consensus.cjs');
const {judge} = require('../iudicium/judgment.cjs');
const audit = require('../memoria/audit.cjs');

const hash = data => createHash('sha256').update(data).digest('hex');
const pem = key => key.export({type:'spki', format:'pem'});
const machineId = 'machine-01';
const genesis = Buffer.from('XHRONOS/lab1/genesis|machine-01|0|read');
const root = hash(genesis);
const revision = Buffer.from(['XHRONOS/lab1/revision',machineId,1,root,root,'read,status'].join('|'));

function lab() {
  const registry = new Registry();
  const machine = generateKeyPairSync('ed25519');
  registry.enroll(machineId, pem(machine.publicKey));
  const anchor = Buffer.from(machine.publicKey.export({format:'jwk'}).x,'base64url').toString('hex');
  const records = [genesis,revision].map(body =>
    [body.toString('hex'), sign(null,body,machine.privateKey).toString('hex')]);
  const keys = [0,1,2].map(i => ({id:'lab-'+i,...generateKeyPairSync('ed25519')}));
  const consensus = createConsensus(keys.map(k => ({id:k.id,publicKey:pem(k.publicKey)})), 'XIP-LAB');
  let log = [];
  function review(model, raw, {expected, snapshot=records, voters=[0,1]}={}) {
    const evidenceHash = hash(JSON.stringify([anchor,root,model,raw,expected,snapshot]));
    const proc = spawnSync('python3',['-I',join(__dirname,'review.py')], {
      input:JSON.stringify({anchor,records:snapshot,model,raw}), encoding:'utf8',
      timeout:5000, env:{PATH:process.env.PATH,XIP_DIR:process.env.XIP_DIR}
    });
    const parsed = proc.status===0 ? JSON.parse(proc.stdout) : null;
    const valid = parsed?.root===root && parsed.model===model && Array.isArray(expected) &&
      JSON.stringify(parsed.decisions.map(d=>d[0]))===JSON.stringify(expected);
    let identity = 'REVOKED', requestId = null;
    let challenge;
    try { challenge = registry.challenge(machineId); }
    catch (err) { if (err.message !== 'inactive identity') throw err; }
    if (challenge) {
      requestId = challenge.nonce;
      const signature = sign(null,Buffer.from(challenge.message),machine.privateKey);
      const proof = registry.verifyIdentity(machineId,requestId,signature);
      const e = {machineId,requestId,evidenceHash,issuedAt:challenge.expires-60000,
        expiresAt:challenge.expires, registryStatus:'ACTIVE',keyProof:proof?'PASS':'FAIL',
        architectureProof:proc.status===0?'PASS':'FAIL',protocolProof:valid?'PASS':'FAIL'};
      const votes = proof && valid ? voters.map(i => ({id:keys[i].id,
        signature:sign(null,consensus.message(e,keys[i].id),keys[i].privateKey)})) : [];
      identity = consensus.evaluate(e,votes);
    }
    // Stable host and constitution are lab assumptions only.
    const decisions = (valid ? parsed.decisions : [[null,false]]).map(([action,allowed]) =>
      ({action,...judge({identity,constitution:'PASS',scope:allowed?'PASS':'FAIL',
        integrity:proc.status===0?'PASS':'FAIL',stability:'STABLE'})}));
    const event = {machineId,root,anchor,model,expected,requestId,evidenceHash,identity,decisions};
    log = audit.append(log,event);
    if (!audit.verify(log)) throw Error('MEMORIA verification failed');
    return event;
  }
  return {review, revoke:()=>registry.revoke(machineId), snapshot:()=>structuredClone(records),
    history:()=>structuredClone(log)};
}
module.exports = {lab};
