import test from 'node:test';
import assert from 'node:assert/strict';
import {studioDay,addDays,invoiceState,offerState,studioFinance} from '../lib/hive/finance.ts';

const day='2027-01-02';
const project={id:'p',title:'Production',budget_rappen:50000,status:'active'};
const offer={id:'o',title:'Film',project_id:'p',status:'accepted',valid_until:'2026-12-31',total_rappen:50000};
const invoice={id:'i',project_id:'p',source_offer_id:'o',currency:'CHF',total_rappen:15000,status:'sent',due_date:'2027-01-01'};
const calc=(invoices,offers=[offer],projects=[project])=>studioFinance(projects,invoices,offers,'CHF',day);

test('Swiss midnight and daylight saving transitions use calendar days',()=>{
  assert.equal(studioDay('2026-12-31T23:30:00Z'),'2027-01-01');
  assert.equal(studioDay('2026-06-30T22:01:00Z'),'2026-07-01');
  assert.equal(addDays(1,'2026-03-29'),'2026-03-30');
  assert.equal(addDays(30,'2026-10-01'),'2026-10-31');
});
test('Due today is open, yesterday is overdue, paid and cancelled stay closed',()=>{
  assert.equal(invoiceState(invoice,day),'overdue');
  assert.equal(invoiceState({...invoice,due_date:day},day),'sent');
  for(const status of ['paid','cancelled','draft'])assert.equal(invoiceState({...invoice,status},day),status);
  assert.equal(offerState(offer,day),'accepted');
  assert.equal(offerState({...offer,status:'sent'},day),'expired');
});
test('A project, quote and partial invoice form one remaining balance',()=>{
  const data=calc([invoice]);
  assert.equal(data.openRappen,15000);
  assert.equal(data.overdueCount,1);
  assert.equal(data.pipelineRappen,35000);
  assert.equal(calc([{...invoice,project_id:null}]).pipelineRappen,35000);
  assert.equal(calc([{...invoice,status:'paid',total_rappen:55000}]).pipelineRappen,0);
  assert.equal(calc([{...invoice,status:'cancelled'}]).pipelineRappen,50000);
});
test('Paused work, expired offers and other currencies stay out of the total',()=>{
  const data=calc([{...invoice,currency:'EUR'}],[{...offer,project_id:null,status:'sent'}],[{...project,status:'on_hold'}]);
  assert.equal(data.openRappen,0);
  assert.equal(data.pipelineRappen,0);
  assert.equal(data.stages[3].rows[0].amount,50000);
});
test('Quote with no project keeps its uninvoiced balance and does not count drafts twice',()=>{
  const solo={...offer,project_id:null};
  const bill={...invoice,project_id:null};
  assert.equal(calc([bill],[solo],[]).pipelineRappen,35000);
  assert.equal(calc([{...bill,status:'draft'}],[solo],[]).pipelineRappen,50000);
});
test('Unassigned invoice drafts appear once, by due date for issued invoices',()=>{
  const draft={...invoice,project_id:null,source_offer_id:null,status:'draft'};
  const data=calc([draft,{...invoice,id:'late',due_date:'2027-02-28'},invoice],[],[]);
  assert.equal(data.pipelineRappen,15000);
  assert.deepEqual(data.open.map(i=>i.id),['i','late']);
});
test('An invoice can connect an earlier standalone quote to a project',()=>{
  const standalone={...offer,project_id:null};
  assert.equal(calc([invoice],[standalone]).pipelineRappen,35000);
  assert.equal(calc([{...invoice,status:'draft'}],[standalone]).pipelineRappen,50000);
  assert.equal(calc([{...invoice,status:'cancelled'}],[standalone]).pipelineRappen,100000);
});
test('Invoice drafts on projects without budgets are counted exactly once',()=>{
  const draft={...invoice,status:'draft',source_offer_id:null};
  assert.equal(calc([draft],[],[{...project,budget_rappen:0}]).pipelineRappen,15000);
  assert.equal(calc([draft],[]).pipelineRappen,50000);
});
