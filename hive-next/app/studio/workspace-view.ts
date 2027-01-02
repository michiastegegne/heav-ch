'use client';

import { useCallback, useEffect, useState } from 'react';

export const workspaceViews = ['businesses','overview','website','customers','projects','invoices','offers','catalog','emails','portal','activity','team','branding','trash'] as const;
export type WorkspaceView = typeof workspaceViews[number];
type Route = {view:WorkspaceView;customer:string;project:string;status:string};
const initial:Route={view:'overview',customer:'',project:'',status:'all'};
const filters:Partial<Record<WorkspaceView,string[]>>={
  projects:['planning','active','on_hold','completed'],
  invoices:['open','month','draft','sent','overdue','paid','cancelled'],
  offers:['draft','sent','accepted','withdrawn','expired'],
};
function readRoute():Route {
  const query=new URLSearchParams(window.location.search);
  const value=query.get('view') as WorkspaceView;
  const view=workspaceViews.includes(value)?value:'overview';
  const customer=view==='portal'?query.get('customer')||'':'';
  const project=customer?query.get('project')||'':'';
  const status=query.get('status')||'all';
  return {view,customer,project,status:filters[view]?.includes(status)?status:'all'};
}

// A single history entry owns the module, filter and portal selection.
export function useWorkspaceView() {
  const [route,update]=useState(initial);
  useEffect(()=>{
    const sync=()=>update(readRoute());
    sync();
    window.addEventListener('popstate',sync);
    return ()=>window.removeEventListener('popstate',sync);
  },[]);
  const navigate=useCallback((view:WorkspaceView,status='all',customer='',project='',replace=false)=>{
    const url=new URL(window.location.href);
    const values={view:view==='overview'?'':view,status:status==='all'?'':status,customer,project:customer?project:''};
    for(const [key,value] of Object.entries(values)){
      if(value) url.searchParams.set(key,value);
      else url.searchParams.delete(key);
    }
    if(url.href!==window.location.href){
      window.history[replace?'replaceState':'pushState'](null,'',url.pathname+url.search+url.hash);
      update(readRoute());
    }
    if(!replace)window.scrollTo({top:0});
  },[]);
  return [route,navigate] as const;
}
