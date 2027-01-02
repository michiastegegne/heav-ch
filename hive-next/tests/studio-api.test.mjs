import { request } from 'node:http';
import test from 'node:test';
import assert from 'node:assert/strict';

// Local Next.js build + tests/hive-next/backend.mjs, outbound mail off.
const base='http://127.0.0.1:4190';
const localRequest=(url,{method,headers,body})=>new Promise((resolve,reject)=>{
 const req=request(url,{method,headers},res=>{
   let raw='';
   res.setEncoding('utf8');
   res.on('data',chunk=>raw+=chunk);
   res.on('end',()=>resolve({status:res.statusCode,cookies:res.headers['set-cookie'],json:()=>JSON.parse(raw)}));
 });
 req.on('error',reject);
 req.end(body);
});
const workspaceId='44172eb9-89a2-47ad-8fda-b95e36c93270';
const customerId='20000000-0000-4000-8000-000000000001';
const projectId='40000000-0000-4000-8000-000000000001';
const login=await localRequest(base+'/api/auth/session',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email:'owner@example.test',password:'test-password'})});
assert.equal(login.status,200);
const cookie=login.cookies.map(c=>c.split(';')[0]).join('; ');
const api=(path,body,method=body?'POST':'GET')=>localRequest(base+'/api/hive/'+path,{method,headers:{cookie,'content-type':'application/json'},body:JSON.stringify(body)});
test('Mock workspaces do not advertise live email delivery',async()=>{
 const response=await api('workspaces');
 assert.equal(response.status,200);
 const {workspaces}=await response.json();
 assert.equal(workspaces.length,2);
 assert.ok(workspaces.every(w=>w.emailEnabled===false));
});
test('Business and customer figures agree for a single-customer business',async()=>{
 const res=await api('businesses/overview');
 assert.equal(res.status,200);
 const {businesses}=await res.json();
 const studio=businesses.find(b=>b.id===workspaceId);
 const detail=await api('customers/'+customerId+'/workspace?workspace='+workspaceId);
 assert.equal(detail.status,200);
 const {metrics}=await detail.json();
 assert.equal(studio.pipelineRappen,metrics.offerPipelineRappen);
 assert.equal(studio.openRappen,680000);
 assert.equal(studio.openRappen,metrics.openRappen);
 assert.equal(studio.paidRappen,metrics.paidRappen);
});
test('Mismatched customer and recipient rejected before storing an invite',async()=>{
 const result=await api('portal',{action:'create_invite',workspaceId,customerId,departmentId:'60000000-0000-4000-8000-000000000001',email:'obsolete@example.test'});
 assert.equal(result.status,409);
 assert.match((await result.json()).error,/Kontaktadresse/);
});
test('Partial project edits cannot set the deadline before the existing start date',async()=>{
 const response=await api('projects/'+projectId,{workspaceId,dueDate:'2025-12-30'},'PATCH');
 assert.equal(response.status,400);
 assert.match((await response.json()).error,/Startdatum/);
});
test('Invoice and quote forms reject impossible dates',async()=>{
 const data={workspaceId,customerId,issueDate:'2027-02-30',taxRate:0,items:[{description:'Film',quantity:1,unitPriceRappen:10000}]};
 for (const [path,extra] of [['invoices',{dueDate:'2027-03-10'}],['offers',{validUntil:'2027-03-10',title:'Film',terms:'Testbedingungen für die Offerte'}]]) {
   const response=await api(path,{...data,...extra});
   assert.equal(response.status,400);
 }
});
