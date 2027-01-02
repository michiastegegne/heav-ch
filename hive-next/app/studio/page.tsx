'use client';

import { FormEvent, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft, ArrowRight, ArrowUpRight, BriefcaseBusiness, Building2, Check, CircleCheck, ChevronDown, Clock3, CreditCard, FileText,
  ChartNoAxesCombined, Bell, HardDrive, Image, Video, Palette, Sun, LayoutDashboard, Mail, Menu, Package, PanelLeft, Paperclip, Pencil, Plus, SquarePen, RefreshCw, Search, Settings2, ShieldCheck, Smartphone, Trash2, Users, X,
} from 'lucide-react';
import { createPublicSupabaseBrowserClient } from '@/lib/supabase/public-browser';
import ThemeToggle from '@/app/components/theme-toggle';
import { portfolioWorkspace } from '@/lib/hive/website';
import WebsiteDashboard from './website-dashboard';
import WorkspaceOverview from './workspace-overview';
import { addDays as afterDays, studioDay as today, invoiceState, offerState } from '@/lib/hive/finance';
import { stateLabel } from './status-labels';
import { useWorkspaceView } from './workspace-view';
import WorkspaceNavigation from './workspace-navigation';
import {WorkspaceViewSwitch} from './workspace-glass';
import CustomerDirectory from './customer-directory';
import BusinessesOverview, { type BusinessOverviewItem } from './businesses-overview';
import ProjectBoard from './project-board';
import ProjectCalendar from './project-calendar';
import DocumentEditor from './document-editor';
import InstallGuide from './install-guide';
import BackupCard from './backup-card';
import { orderWorkspaces, preferredWorkspace, workspaceLabel } from '@/lib/hive/workspace-selection';
import RecordMenu from './record-menu';
import { DropdownMenuItem as Action, DropdownMenuSeparator as Divider } from '@/components/ui/dropdown-menu';
import './styles.css';
import './settings.css';

type Workspace = { emailEnabled?:boolean; id: string; name: string; slug: string; status: string; role: string; canReadWebsite?: boolean };
type Customer = {
  id: string; workspace_id: string; company: string | null; contact_name: string | null;
  email: string | null; phone: string | null; address_line1: string | null;
  postal_code: string | null; city: string | null; country: string | null; notes: string | null;
};
type Department = {
  id:string; workspace_id:string; customer_id:string; name:string; code:string;
  contact_name:string; contact_email:string; contact_phone:string;
  is_default:boolean; active:boolean; created_at:string; updated_at:string;
};
type Project = {
  id: string; workspace_id: string; customer_id: string; department_id:string; title: string; description: string | null;
  status: 'planning' | 'active' | 'completed' | 'on_hold'; budget_rappen: number;
  start_date: string | null; due_date: string | null; lightroom_album_url:string|null;
  customers?: { company?: string | null; contact_name?: string | null } | null;
};
type Invoice = {
  id: string; workspace_id: string; customer_id: string; project_id: string | null; source_offer_id:string|null;
  invoice_number: string; issue_date: string; due_date: string;
  status: 'draft' | 'sent' | 'paid' | 'overdue' | 'cancelled'; currency: string;
  tax_rate: number; subtotal_rappen: number; tax_rappen: number; total_rappen: number;
  sent_at: string | null; paid_at: string | null; is_legacy: boolean; number_finalized:boolean;
  customers?: { company?: string | null; contact_name?: string | null } | null;
};
type Offer = {
  id: string; workspace_id: string; customer_id: string; project_id: string | null;
  offer_number: string; title: string; issue_date: string; valid_until: string; status: string;
  tax_rate: number; subtotal_rappen: number; tax_rappen: number; total_rappen: number; accepted_at: string | null;
  customers?: { company?: string | null; contact_name?: string | null } | null;
};
type InvoiceHistoryEvent = {
  id:string; kind:string; recipient:string|null; details:Record<string,unknown>; created_at:string;
};
type InvoiceSendAttempt = {
  id:string; previous_status:string; state:'pending'|'sent'|'failed'; provider_id:string|null;
  created_at:string; completed_at:string|null;
};
type InvoiceDocumentAudit = {
  version:number; filename:string; sha256:string; bytes:number; created_at:string;
};

type OfferHistoryEvent = {
  id:string; kind:string; details:Record<string,unknown>; created_at:string;
};
type OfferSendAttempt = {
  id:string; state:'pending'|'sent'|'failed'; provider_id:string|null;
  created_at:string; completed_at:string|null;
};
type OfferHistoryInvoice = {
  id:string; invoice_number:string; status:string; number_finalized:boolean;
};

type EmailLog = {
  id: string; template_key: string; status: string; recipient_email: string;
  recipient_name: string; subject: string; error_message: string | null; created_at: string;
};
type EmailTemplateRow = {
  id?:string; template_key:'invoice_send'|'offer_send'|'portal_invite'|'invoice_reminder';
  subject_template:string; text_template:string; customized:boolean;
};
type Settings = {
  workspace_id: string; business_name: string; legal_name: string; contact_name: string; email: string;
  phone: string; website_url: string; address_line1: string; postal_code: string; city: string;
  country: string; logo_url: string; primary_color: string; secondary_color: string; accent_color: string;
  invoice_sender_name: string; iban: string; bank_name: string; account_holder: string;
  uid_number: string; vat_number: string; vat_enabled: boolean; default_tax_rate: number;
  default_due_days: number; currency: string; invoice_prefix: string;
  invoice_reminders_enabled:boolean; invoice_reminder_days:number;
};
type PortalMembership = { id:string; customer_id:string; department_id:string; user_id:string; role:string; status:string; invited_at:string; accepted_at:string|null; revoked_at:string|null; created_at:string };
type PortalInvite = { id:string; customer_id:string; department_id:string; email:string; expires_at:string; accepted_at:string|null; revoked_at:string|null; created_at:string };
type PortalRequest = { id:string; customer_id:string|null; company:string; contact_name:string; email:string; phone:string; message:string; status:string; reviewed_at:string|null; created_at:string };
type PortalFile = { id:string; customer_id:string; project_id:string|null; title:string; original_filename:string; kind:string; bytes:number|null; download_enabled:boolean; published_at:string|null; expires_at:string|null; preview_blob_path:string|null; created_at:string };
type PortalReview = { id:string; customer_id:string; reviewer_name:string; body:string; status:string; published_at:string|null; created_at:string };
type PortalActivity = { id:string; customer_id:string|null; actor_type:string; visibility:string; event_type:string; entity_type:string; summary:string; created_at:string };
type PortalData = { memberships:PortalMembership[]; invites:PortalInvite[]; requests:PortalRequest[]; files:PortalFile[]; reviews:PortalReview[]; activity:PortalActivity[] };
type ShareStatus={id:string;enabled:boolean;expires_at:string;created_at:string};
type ProjectTask = { id:string; title:string; description:string; status:'todo'|'in_progress'|'blocked'|'done'; priority:'low'|'normal'|'high'; due_date:string|null; completed_at:string|null };
type ProjectDeliverable = { id:string; title:string; description:string; status:'planned'|'in_progress'|'review'|'approved'|'delivered'; due_date:string|null; file_id:string|null; delivered_at:string|null };
type ProjectWorkspaceData = {
  project: Pick<Project,'id'|'title'|'status'|'budget_rappen'|'start_date'|'due_date'>;
  tasks: ProjectTask[];
  deliverables: ProjectDeliverable[];
  files: Array<{id:string;title:string;original_filename:string;kind:string;published_at:string|null}>;
  activity: Array<{id:string;event_type:string;entity_type:string;summary:string;visibility:string;created_at:string}>;
};
type Product = {
  id:string; workspace_id:string; name:string; description:string; sku:string;
  unit_price_rappen:number; tax_rate:number; active:boolean; created_at:string; updated_at:string;
};
type TeamMember = {
  membership_id:string; user_id:string; role:'owner'|'admin'|'member'|'accountant';
  email:string; display_name:string; created_at:string;
};
type TeamInvite = {
  invite_id:string; email:string; role:'admin'|'member'|'accountant';
  expires_at:string; accepted_at:string|null; revoked_at:string|null; created_at:string;
};
type UnifiedActivity = {
  id:string; source:'activity'|'invoice'|'offer'|'email'; kind:string;
  entityType:string; entityId:string|null; summary:string; meta:string; createdAt:string;
};
type CustomerWorkspaceData = {
  customer: Customer & { created_at?:string; updated_at?:string };
  departments:Array<{id:string;name:string;code:string;contact_name:string;contact_email:string;is_default:boolean;active:boolean}>;
  projects:Array<{id:string;title:string;status:string;budget_rappen:number;department_id:string;due_date:string|null}>;
  invoices:Array<{id:string;invoice_number:string;status:string;currency:string;total_rappen:number;due_date:string;number_finalized:boolean;is_legacy:boolean}>;
  offers:Array<{id:string;offer_number:string;title:string;status:string;total_rappen:number;valid_until:string}>;
  files:Array<{id:string;title:string;original_filename:string;kind:string;bytes:number|null;published_at:string|null}>;
  memberships:Array<{id:string;department_id:string;role:string;status:string;accepted_at:string|null}>;
  activity:Array<{id:string;event_type:string;entity_type:string;summary:string;visibility:string;created_at:string}>;
  metrics:{projectCount:number;activeProjectCount:number;paidRappen:number;openRappen:number;offerPipelineRappen:number;fileCount:number;portalMemberCount:number};
  canViewFinance:boolean;
};

type Tab = 'website' | 'businesses' | 'overview' | 'customers' | 'projects' | 'invoices' | 'offers' | 'catalog' | 'emails' | 'portal' | 'activity' | 'team' | 'branding' | 'trash';
type TrashItem = {kind:'customer'|'project'|'invoice'|'offer'|'file';id:string;label:string;deletedAt:string};
type EmailRecipient = {email:string;name:string;cc:string[]};
type SendConfirmation =
  | {kind:'invoice';item:Invoice;recipient:EmailRecipient;workspaceId:string}
  | {kind:'offer';item:Offer;recipient:EmailRecipient;workspaceId:string}
  | {kind:'portal';invite:{customerId:string;departmentId:string;email:string};recipient:EmailRecipient;workspaceId:string};

type LineDraft = { description: string; quantity: number; unitPrice: number; unit?: string | null };

const money = (rappen: number, currency = 'CHF') =>
  new Intl.NumberFormat('de-CH', { style: 'currency', currency }).format((Number(rappen) || 0) / 100);
const shortDate = (value:string) => value ? new Intl.DateTimeFormat('de-CH',{day:'2-digit',month:'2-digit',year:'numeric'}).format(new Date(value+'T12:00:00')) : '—';
const customerName = (customer?: Partial<Customer> | null) =>
  customer?.company?.trim() || customer?.contact_name?.trim() || 'Ohne Name';
const relatedName = (relation?: { company?: string | null; contact_name?: string | null } | null) =>
  relation?.company?.trim() || relation?.contact_name?.trim() || 'Kunde';

const invoiceSendStorageKey = (invoiceId:string) => `hive.invoiceSendRequest.${invoiceId}`;
const offerSendStorageKey = (offerId:string) => `hive.offerSendRequest.${offerId}`;
const validRequestKey = (value:string) =>
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
const canFinanceRole = (role?:string) => ['owner','admin','accountant'].includes(role || '');
const canAdminRole = (role?:string) => ['owner','admin'].includes(role || '');

async function requestJson<T>(input: string, init?: RequestInit): Promise<T> {
  const response = await fetch(input, {
    ...init,
    signal: init?.signal ?? ((!init?.method || init.method === 'GET') ? AbortSignal.timeout(15000) : undefined),
    headers: { 'Content-Type': 'application/json', ...(init?.headers || {}) },
    cache: 'no-store',
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const message = typeof data?.error === 'string' ? data.error : 'Anfrage fehlgeschlagen';
    const error = new Error(message) as Error & { status?: number };
    error.status = response.status;
    throw error;
  }
  return data as T;
}

type StorageUsage = { bytes: { photos:number; videos:number; other:number; archived:number }; unknownSizes:number; budgetBytes:number };

function formatStorage(bytes:number) {
  const [value, unit] = bytes >= 1e9 ? [bytes / 1e9, 'GB'] : bytes >= 1e6 ? [bytes / 1e6, 'MB'] : bytes >= 1e3 ? [bytes / 1e3, 'KB'] : [bytes, 'B'];
  return `${new Intl.NumberFormat('de-CH', { maximumFractionDigits:2 }).format(value)} ${unit}`;
}

function StorageOverview({ workspaceId }: { workspaceId:string }) {
  const [usage, setUsage] = useState<StorageUsage | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let current = true;
    requestJson<StorageUsage>(`/api/hive/storage?workspace=${encodeURIComponent(workspaceId)}`)
      .then((result) => { if (current) setUsage(result); })
      .catch(() => { if (current) setFailed(true); });
    return () => { current = false; };
  }, [workspaceId]);

  const used = usage ? usage.bytes.photos + usage.bytes.videos + usage.bytes.other : 0;
  const categories = usage ? [
    { label:'Fotos', bytes:usage.bytes.photos, icon:Image, tone:'photos' },
    { label:'Videos', bytes:usage.bytes.videos, icon:Video, tone:'videos' },
    { label:'Andere Dateien', bytes:usage.bytes.other, icon:FileText, tone:'other' },
  ] : [];
  return <section className="hive-storage-card" aria-labelledby="storage-title">
    <header className="hive-storage-heading">
      <span className="hive-storage-icon"><HardDrive size={20} aria-hidden="true"/></span>
      <div><h2 id="storage-title">Portalspeicher</h2><p>Originaldateien dieses Business</p></div>
    </header>
    {usage ? <>
      <div className="hive-storage-summary">
        <div><span>Belegt</span><strong>{formatStorage(used)}</strong></div>
        <div><span>Frei</span><strong>{formatStorage(Math.max(0, usage.budgetBytes - used))}</strong></div>
      </div>
      <div className="hive-storage-meter" role="meter" aria-label="Portalbudget belegt"
        aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.min(100, Math.round(used / usage.budgetBytes * 100))}
        aria-valuetext={`${formatStorage(used)} von ${formatStorage(usage.budgetBytes)}`}>
        {categories.map(({ tone, bytes }) => <span key={tone} data-tone={tone} style={{ flexBasis:`${bytes / Math.max(used, usage.budgetBytes) * 100}%` }}/>)}
      </div>
      <p className="hive-storage-caption">{formatStorage(usage.budgetBytes)} Portalbudget</p>
      <dl className="hive-storage-breakdown">
        {categories.map(({ label, bytes, icon:Icon, tone }) => <div key={tone} data-tone={tone}>
          <dt><Icon size={17} aria-hidden="true"/>{label}</dt><dd>{formatStorage(bytes)}</dd>
        </div>)}
      </dl>
      {usage.bytes.archived > 0 && <p className="hive-storage-caption">Davon im Archiv: {formatStorage(usage.bytes.archived)}</p>}
      {usage.unknownSizes > 0 && <p className="hive-storage-caption">{usage.unknownSizes} Dateien ohne gespeicherte Grössenangabe.</p>}
    </> : <p role="status">{failed ? 'Speicherbelegung konnte nicht geladen werden.' : 'Speicherbelegung wird geladen …'}</p>}
  </section>;
}

function StudioNotifications({ workspaceId, canViewFinance, onNavigate }: {
  workspaceId:string; canViewFinance:boolean; onNavigate:(tab:Tab)=>void;
}) {
  const key = `heav.notifications.${workspaceId}`;
  const [seen, setSeen] = useState<string[]>([]);
  const [events, setEvents] = useState<UnifiedActivity[]>([]);
  const [storage, setStorage] = useState<StorageUsage | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    try {
      const saved:unknown = JSON.parse(localStorage.getItem(key) || '[]');
      if (Array.isArray(saved)) setSeen(saved.filter((id):id is string => typeof id==='string'));
    } catch { /* Browser storage is optional. */ }
    let active=true;
    let pending=false;
    const refresh=async () => {
      if (pending || document.hidden) return;
      pending=true;
      const query=encodeURIComponent(workspaceId);
      const [activity, usage]=await Promise.allSettled([
        canViewFinance ? requestJson<{activity:UnifiedActivity[]}>(`/api/hive/activity?workspace=${query}&important=1`) : Promise.resolve({ activity:[] }),
        requestJson<StorageUsage>(`/api/hive/storage?workspace=${query}`),
      ]);
      pending=false;
      if (!active) return;
      if (activity.status==='fulfilled') setEvents(activity.value.activity);
      if (usage.status==='fulfilled') {
        const result=usage.value;
        setStorage(result);
        const used=result.bytes.photos+result.bytes.videos+result.bytes.other;
        if (result.unknownSizes===0 && used/result.budgetBytes < .9) {
          setSeen(current => {
            const next=current.filter(id=>id!=='storage-90' && id!=='storage-full');
            if (next.length!==current.length) {
              try { localStorage.setItem(key, JSON.stringify(next)); } catch {}
              return next;
            }
            return current;
          });
        }
      }
      setFailed(activity.status==='rejected' || usage.status==='rejected');
      setLoaded(true);
    };
    void refresh();
    const timer=window.setInterval(refresh,60000);
    document.addEventListener('visibilitychange',refresh);
    return () => { active=false; window.clearInterval(timer); document.removeEventListener('visibilitychange',refresh); };
  }, [workspaceId, canViewFinance, key]);
  const ratio=storage ? (storage.bytes.photos+storage.bytes.videos+storage.bytes.other)/storage.budgetBytes : 0;
  const items:{id:string; title:string; detail:string; tab:Tab}[]=events.map(event=>({
    id:`${event.source}-${event.id}`, title:event.summary,
    detail:new Date(event.createdAt).toLocaleString('de-CH',{dateStyle:'short',timeStyle:'short'}),
    tab:event.source==='offer'?'offers':'invoices',
  }));
  if (ratio>=.9) items.unshift({
    id:ratio>=1?'storage-full':'storage-90',
    title:ratio>=1?'Portalbudget erreicht':'Portalspeicher fast voll',
    detail:`${Math.floor(ratio*100)} % von ${formatStorage(storage!.budgetBytes)} belegt`, tab:'branding',
  });
  const unread=items.filter(item=>!seen.includes(item.id)).length;
  function markRead(ids:string[]) {
    const next=[...new Set([...seen,...ids])].slice(-250);
    setSeen(next);
    try { localStorage.setItem(key, JSON.stringify(next)); } catch {}
  }
  return <details className="hive-notifications">
    <summary aria-label={unread ? `Benachrichtigungen, ${unread} ungelesen` : 'Benachrichtigungen'}><Bell size={20}/>{unread>0 && <span>{unread}</span>}</summary>
    <section aria-label="Benachrichtigungen">
      <header><strong>Benachrichtigungen</strong>{unread>0 && <button type="button" onClick={()=>markRead(items.map(item=>item.id))}>Alle gelesen</button>}</header>
      {!items.length && <p>{!loaded?'Wird geladen …':failed?'Benachrichtigungen konnten nicht vollständig geladen werden.':'Keine wichtigen Meldungen.'}</p>}
      {items.map(item=><button key={item.id} type="button" className="hive-notification-item" data-unread={!seen.includes(item.id)}
        onClick={event=>{ markRead([item.id]); event.currentTarget.closest('details')?.removeAttribute('open'); onNavigate(item.tab); }}>
        <strong>{item.title}</strong><small>{item.detail}</small>
      </button>)}
    </section>
  </details>;
}

export default function StudioPage() {
  const [{view:tab,customer:routeCustomer,project:routeProject,status:listStatus},setTab]=useWorkspaceView();
  const setListStatus=(value:string)=>setTab(tab,value,'','',true);
  const [day,setDay]=useState(()=>today());
  useEffect(()=>{
    const timer=window.setInterval(()=>setDay(today()),60000);
    return ()=>window.clearInterval(timer);
  },[]);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [sidebarCollapsed,setSidebarCollapsed] = useState(false);
  const [installOpen, setInstallOpen] = useState(false);
  const [chooseUpload,setChooseUpload]=useState(false);
  const [quickCreateOpen, setQuickCreateOpen] = useState(false);
  const [listQuery, setListQuery] = useState('');

  const [projectView, setProjectView] = useState<'list'|'board'|'calendar'>('list');
  const [projectViewReady, setProjectViewReady] = useState(false);
  useEffect(() => { setListQuery(''); }, [tab]);
  useEffect(() => {
    let stored:string|null=null;
    try { stored=window.localStorage.getItem('hive.projectView.v1'); } catch { /* View selection works without browser storage. */ }
    if (stored === 'list' || stored === 'board' || stored === 'calendar') setProjectView(stored);
    setProjectViewReady(true);
  }, []);
  useEffect(() => {
    if (!projectViewReady) return;
    try { window.localStorage.setItem('hive.projectView.v1', projectView); } catch { /* The selected view remains usable for this session. */ }
  }, [projectView, projectViewReady]);
  const [canCreateBusiness,setCanCreateBusiness]=useState(false);
  const [workspaces, setWorkspaces] = useState<Workspace[]>([]);
  const [businessesOverview, setBusinessesOverview] = useState<BusinessOverviewItem[]>([]);
  const [businessesOverviewBusy, setBusinessesOverviewBusy] = useState(false);
  const [businessesOverviewError, setBusinessesOverviewError] = useState('');
  const [activeWorkspaceId, setActiveWorkspaceId] = useState('');
  const currentWorkspace = useRef(activeWorkspaceId);
  currentWorkspace.current = activeWorkspaceId;
  const workspaceRequest = useRef(0);
  const [loadedWorkspaceId, setLoadedWorkspaceId] = useState('');
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [offers, setOffers] = useState<Offer[]>([]);
  const [trashItems,setTrashItems] = useState<TrashItem[]>([]);
  const [trashBusy,setTrashBusy] = useState(false);
  const [products, setProducts] = useState<Product[]>([]);
  const [emails, setEmails] = useState<EmailLog[]>([]);
  const [emailTemplates, setEmailTemplates] = useState<EmailTemplateRow[]>([]);
  const [emailMobileView, setEmailMobileView] = useState<'templates'|'history'>('templates');
  const [portal, setPortal] = useState<PortalData>({ memberships:[], invites:[], requests:[], files:[], reviews:[], activity:[] });
  const [portalMobileView, setPortalMobileView] = useState<'access'|'files'|'lightroom'|'activity'|'finance'>('files');
  const portalCustomerId=customers.some(c=>c.id===routeCustomer)?routeCustomer:'';
  const portalProjectId=portalCustomerId && projects.some(p=>p.id===routeProject&&p.customer_id===portalCustomerId)?routeProject:'';
  const invalidPortal=!!routeCustomer&&(!portalCustomerId||!!routeProject&&!portalProjectId);
  const scopeRequest=useRef(0);
  const detailsRequest=useRef(0);
  const [shareDepartments,setShareDepartments]=useState<Department[]>([]);
  const [shareDepartmentId,setShareDepartmentId]=useState('');
  const [shareStatus,setShareStatus]=useState<ShareStatus|null>(null);
  const [shareUrl,setShareUrl]=useState('');
  const shareRequest=useRef(0);
  const [shareLoad,setShareLoad]=useState<'loading'|'ready'|'error'>('loading');
  const [shareBusy,setShareBusy]=useState(false);
  useEffect(()=>{
    setShareDepartments([]);setShareDepartmentId('');setShareStatus(null);setShareUrl('');
    if(!activeWorkspaceId||!portalCustomerId||invalidPortal)return;
    let alive=true;
    void requestJson<{departments:Department[]}>(`/api/hive/customers/${portalCustomerId}/departments?workspace=${encodeURIComponent(activeWorkspaceId)}`)
      .then(({departments})=>{if(!alive)return;const active=departments.filter(item=>item.active);setShareDepartments(active);const project=projects.find(item=>item.id===portalProjectId&&item.customer_id===portalCustomerId);setShareDepartmentId(project?.department_id||active.find(item=>item.is_default)?.id||active[0]?.id||'');})
      .catch(()=>{if(alive){setShareDepartments([]);setShareDepartmentId('');}});
    return()=>{alive=false;};
  },[activeWorkspaceId,portalCustomerId,portalProjectId,projects]);
  useEffect(()=>{
    const ticket=++shareRequest.current;
    setShareUrl('');setShareStatus(null);setShareLoad('loading');
    if(!activeWorkspaceId||!portalCustomerId||!shareDepartmentId||!shareDepartments.some(d=>d.id===shareDepartmentId&&d.customer_id===portalCustomerId))return;
    let alive=true;
    void requestJson<{share:ShareStatus|null}>('/api/hive/portal-share',{method:'POST',body:JSON.stringify({action:'status',workspaceId:activeWorkspaceId,customerId:portalCustomerId,departmentId:shareDepartmentId})})
      .then(({share})=>{if(alive&&ticket===shareRequest.current){setShareStatus(share);setShareLoad('ready');}})
      .catch(()=>{if(alive&&ticket===shareRequest.current)setShareLoad('error');});
    return()=>{alive=false;};
  },[activeWorkspaceId,portalCustomerId,shareDepartmentId,shareDepartments]);
  const [lightroomAlbumDraft,setLightroomAlbumDraft] = useState('');
  const [lightroomAlbumSaving,setLightroomAlbumSaving] = useState(false);
  useEffect(()=>{
    setLightroomAlbumDraft(projects.find((item)=>item.id===portalProjectId)?.lightroom_album_url || '');
  },[portalProjectId,projects]);
  const [lightroomInfo,setLightroomInfo] = useState<{connected:boolean;files:Array<{id:string;title:string;original_filename:string;lightroom_uuid:string|null;selections:number}>}|null>(null);
  const [lightroomToken,setLightroomToken] = useState('');
  const [lightroomBusy,setLightroomBusy] = useState(false);
  useEffect(()=>{
    if(!portalProjectId||!activeWorkspaceId){setLightroomInfo(null);setLightroomToken('');return;}
    let cancelled=false;
    requestJson<{connected:boolean;files:Array<{id:string;title:string;original_filename:string;lightroom_uuid:string|null;selections:number}>}>(`/api/hive/lightroom?workspaceId=${encodeURIComponent(activeWorkspaceId)}&projectId=${encodeURIComponent(portalProjectId)}`)
      .then(data=>{if(!cancelled)setLightroomInfo(data);}).catch(()=>{if(!cancelled)setLightroomInfo(null);});
    setLightroomToken('');
    return()=>{cancelled=true;};
  },[activeWorkspaceId,portalProjectId]);
  const [portalQuery, setPortalQuery] = useState('');
  const [portalAccessFilter, setPortalAccessFilter] = useState<'all'|'active'|'inactive'>('all');
  useEffect(()=>{
    setPortalMobileView('files');
    scopeRequest.current++;
    detailsRequest.current++;
  },[tab,routeCustomer,routeProject]);
  const [settingsMobileView, setSettingsMobileView] = useState<'appearance'|'brand'|'contact'|'billing'|'data'>('appearance');
  const [settings, setSettings] = useState<Settings | null>(null);
  const [activityFeed, setActivityFeed] = useState<UnifiedActivity[]>([]);
  const [teamMembers, setTeamMembers] = useState<TeamMember[]>([]);
  const [teamInvites, setTeamInvites] = useState<TeamInvite[]>([]);
  const [teamInviteToken, setTeamInviteToken] = useState('');
  const [teamInviteExpiresAt, setTeamInviteExpiresAt] = useState('');
  const [busy, setBusy] = useState(true);
  const [identityReady, setIdentityReady] = useState(false);
  const [backendError, setBackendError] = useState('');
  const [secondaryPending, setSecondaryPending] = useState(false);
  const [secondaryIssues, setSecondaryIssues] = useState<Record<string,string>>({});
  const [notice, setNoticeState] = useState({ message: '', success: false });
  const setNotice = useCallback((message: string) => setNoticeState({ message, success: false }), []);
  const setSuccess = useCallback((message: string) => setNoticeState({ message, success: true }), []);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  const [businessOpen, setBusinessOpen] = useState(false);
  const [businessDraft, setBusinessDraft] = useState({ name:'', invoicePrefix:'HIVE' });
  const [teamOpen, setTeamOpen] = useState(false);
  const [teamDraft, setTeamDraft] = useState<{email:string;role:'admin'|'member'|'accountant'}>({ email:'', role:'member' });
  const [customerOpen, setCustomerOpen] = useState(false);
  const [customerWorkspaceOpen, setCustomerWorkspaceOpen] = useState(false);
  const [customerSection,setCustomerSection] = useState<'contact'|'projects'|'documents'|'activity'>('contact');
  const [customerWorkspace, setCustomerWorkspace] = useState<CustomerWorkspaceData | null>(null);
  const [customerDraft, setCustomerDraft] = useState({
    id: '', company: '', contactName: '', email: '', phone: '',
    addressLine1: '', postalCode: '', city: '', country: 'Schweiz', notes: '',
  });
  const [departmentOpen, setDepartmentOpen] = useState(false);
  const [departmentCustomer, setDepartmentCustomer] = useState<Customer | null>(null);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [scopeDepartments, setScopeDepartments] = useState<Department[]>([]);
  const [departmentDraft, setDepartmentDraft] = useState({
    id:'', name:'', code:'', contactName:'', contactEmail:'', contactPhone:'', isDefault:false, active:true,
  });
  const [projectOpen, setProjectOpen] = useState(false);
  const [projectWorkspaceOpen, setProjectWorkspaceOpen] = useState(false);
  const [projectWorkspace, setProjectWorkspace] = useState<ProjectWorkspaceData | null>(null);
  const [projectWorkspaceId, setProjectWorkspaceId] = useState('');
  const [taskDraft, setTaskDraft] = useState({ title:'', description:'', priority:'normal' as ProjectTask['priority'], dueDate:'' });
  const [deliverableDraft, setDeliverableDraft] = useState({ title:'', description:'', dueDate:'', fileId:'' });
  const [projectDraft, setProjectDraft] = useState({
    id: '', customerId: '', departmentId:'', title: '', description: '', status: 'planning' as Project['status'],
    budget: 0, startDate: '', dueDate: '',
  });
  const [invoiceOpen, setInvoiceOpen] = useState(false);
  const [invoiceHistoryOpen, setInvoiceHistoryOpen] = useState(false);
  const [invoiceHistoryInvoice, setInvoiceHistoryInvoice] = useState<Invoice | null>(null);
  const [invoiceHistoryEvents, setInvoiceHistoryEvents] = useState<InvoiceHistoryEvent[]>([]);
  const [invoiceSendAttempts, setInvoiceSendAttempts] = useState<InvoiceSendAttempt[]>([]);
  const [invoiceDocumentAudit, setInvoiceDocumentAudit] = useState<InvoiceDocumentAudit | null>(null);
  const [invoiceHistoryBusy, setInvoiceHistoryBusy] = useState(false);
  const invoiceSendKeys = useRef(new Map<string,string>());
  const [invoiceSendBusyIds, setInvoiceSendBusyIds] = useState<Set<string>>(() => new Set());
  const [invoiceDraft, setInvoiceDraft] = useState({
    id: '', customerId: '', projectId: '', issueDate: today(), dueDate: afterDays(30),
    taxRate: 0, notes: '', lines: [{ description: '', quantity: 1, unitPrice: 0, unit: 'h' }] as LineDraft[],
  });
  const [offerOpen, setOfferOpen] = useState(false);
  const [offerHistoryOpen, setOfferHistoryOpen] = useState(false);
  const [offerHistoryOffer, setOfferHistoryOffer] = useState<Offer | null>(null);
  const [offerHistoryEvents, setOfferHistoryEvents] = useState<OfferHistoryEvent[]>([]);
  const [offerSendAttempts, setOfferSendAttempts] = useState<OfferSendAttempt[]>([]);
  const [offerHistoryInvoice, setOfferHistoryInvoice] = useState<OfferHistoryInvoice | null>(null);
  const [offerHistoryBusy, setOfferHistoryBusy] = useState(false);
  const offerSendKeys = useRef(new Map<string,string>());
  const [offerSendBusyIds, setOfferSendBusyIds] = useState<Set<string>>(() => new Set());
  const [productOpen, setProductOpen] = useState(false);
  const [productDraft, setProductDraft] = useState({ id:'', name:'', description:'', sku:'', unitPrice:0, taxRate:0, active:true });
  const [inviteOpen, setInviteOpen] = useState(false);
  const [inviteDraft, setInviteDraft] = useState({ customerId:'', departmentId:'', email:'' });
  const [sendConfirmation, setSendConfirmation] = useState<SendConfirmation|null>(null);
  const [sendPreparing, setSendPreparing] = useState('');
  const [sendConfirmationBusy, setSendConfirmationBusy] = useState(false);
  const [fileOpen, setFileOpen] = useState(false);
  const [fileEdit, setFileEdit] = useState<PortalFile|null>(null);
  const [fileEditTitle, setFileEditTitle] = useState('');
  const [fileEditName, setFileEditName] = useState('');
  const [fileEditDownload, setFileEditDownload] = useState(true);
  const [publishFile, setPublishFile] = useState<PortalFile|null>(null);
  const [publishBatch, setPublishBatch] = useState<PortalFile[]|null>(null);
  const [notifyOnPublish, setNotifyOnPublish] = useState(false);
  const [fileActionBusy, setFileActionBusy] = useState(false);
  const [fileUploading, setFileUploading] = useState(false);
  const [fileUploadPercent, setFileUploadPercent] = useState(0);
  const [fileUploadStage, setFileUploadStage] = useState('');
  const [fileUploadDone, setFileUploadDone] = useState(false);
  const [fileUploadBytes, setFileUploadBytes] = useState(0);
  const [fileUploadRate, setFileUploadRate] = useState<number | null>(null);
  const [fileTransferring, setFileTransferring] = useState(false);
  const transferBytes = useRef(0);
  useEffect(() => {
    if (!fileTransferring) return;
    let previous = transferBytes.current;
    let sampledAt = performance.now();
    const timer = window.setInterval(() => {
      const now = performance.now();
      const loaded = transferBytes.current;
      setFileUploadRate(Math.max(0, loaded - previous) * 1000 / (now - sampledAt));
      previous = loaded;
      sampledAt = now;
    }, 1000);
    return () => window.clearInterval(timer);
  }, [fileTransferring]);
  const [filePreviewUploadId, setFilePreviewUploadId] = useState('');
  const [filePreviewUploadBusy, setFilePreviewUploadBusy] = useState(false);
  const previewGenerationStarted = useRef(new Set<string>());
  const [fileDraft, setFileDraft] = useState<{ customerId:string; departmentId:string; projectId:string; title:string; kind:'image'|'video'|'gallery'|'offer'|'document'; files:File[] }>({
    customerId:'', departmentId:'', projectId:'', title:'', kind:'document', files:[],
  });
  const hasOpenOverlay =
    chooseUpload || installOpen || mobileMenuOpen || quickCreateOpen || searchOpen || businessOpen || teamOpen ||
    customerOpen || customerWorkspaceOpen || departmentOpen || projectOpen ||
    projectWorkspaceOpen || invoiceOpen || invoiceHistoryOpen || offerOpen || offerHistoryOpen || productOpen || inviteOpen ||
    fileOpen || Boolean(sendConfirmation) || Boolean(fileEdit) || Boolean(publishFile) || Boolean(publishBatch);

  useEffect(() => {
    if(tab!=='portal' || !activeWorkspaceId) return;
    const file=portal.files.find((item)=>item.customer_id===portalCustomerId &&
      (item.kind==='image' || /\.(jpe?g|png|webp|avif)$/i.test(item.original_filename)) && !item.preview_blob_path &&
      !previewGenerationStarted.current.has(item.id));
    if(!file)return;
    previewGenerationStarted.current.add(file.id);
    void requestJson<{previewBlobPath:string}>(`/api/hive/files/${file.id}/preview`,{
      method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'generate'}),
    }).then((result)=>setPortal((current)=>({...current,files:current.files.map((entry)=>entry.id===file.id ? {...entry,preview_blob_path:result.previewBlobPath} : entry)})))
      .catch(()=>{});
  },[tab,portal.files,portalCustomerId,customers,activeWorkspaceId]);

  useEffect(() => {
    const closeFullscreenWorkspace=(event:KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented) return;
      const modalOwnsEscape =
        chooseUpload || installOpen || mobileMenuOpen || quickCreateOpen || searchOpen || businessOpen || teamOpen ||
        customerOpen || projectOpen || invoiceOpen || invoiceHistoryOpen || offerOpen || offerHistoryOpen || productOpen ||
        inviteOpen || fileOpen || Boolean(sendConfirmation);
      if (modalOwnsEscape) return;
      if (departmentOpen) setDepartmentOpen(false);
      else if (customerWorkspaceOpen) setCustomerWorkspaceOpen(false);
      else if (projectWorkspaceOpen) setProjectWorkspaceOpen(false);
    };
    window.addEventListener('keydown', closeFullscreenWorkspace);
    return () => window.removeEventListener('keydown', closeFullscreenWorkspace);
  }, [
    chooseUpload, installOpen, mobileMenuOpen, quickCreateOpen, searchOpen, businessOpen, teamOpen,
    customerOpen, projectOpen, invoiceOpen, invoiceHistoryOpen, offerOpen, offerHistoryOpen, productOpen, inviteOpen,
    fileOpen, sendConfirmation, departmentOpen, customerWorkspaceOpen, projectWorkspaceOpen,
  ]);

  useEffect(() => {
    if (!hasOpenOverlay) return;
    const previousOverflow=document.body.style.overflow;
    const previousOverscroll=document.body.style.overscrollBehavior;
    document.body.style.overflow='hidden';
    document.body.style.overscrollBehavior='none';
    return () => {
      document.body.style.overflow=previousOverflow;
      document.body.style.overscrollBehavior=previousOverscroll;
    };
  }, [hasOpenOverlay]);

  const [offerDraft, setOfferDraft] = useState({
    id:'', customerId: '', projectId: '', title: '', issueDate: today(), validUntil: afterDays(30),
    taxRate: 0, notes: '', terms: 'Diese Offerte ist bis zum angegebenen Datum gültig.',
    lines: [{ description: '', quantity: 1, unitPrice: 0 }] as LineDraft[],
  });

  useEffect(()=>{
    if(!notice.success)return;
    const timer=window.setTimeout(()=>setNoticeState({message:'',success:false}),4500);
    return ()=>window.clearTimeout(timer);
  },[notice]);
  const activeWorkspace = workspaces.find((workspace) => workspace.id === activeWorkspaceId) || null;
  const emailEnabled=activeWorkspace?.emailEnabled===true;
  const showWebsite = activeWorkspace?.id === portfolioWorkspace && activeWorkspace.canReadWebsite === true;
  const canViewFinance = canFinanceRole(activeWorkspace?.role);
  const canAdmin = canAdminRole(activeWorkspace?.role);
  const businessName = (loadedWorkspaceId === activeWorkspaceId ? settings?.business_name : null) || activeWorkspace?.name || 'Hive';
  const accent = '#171717';

  const loadWorkspaces = useCallback(async () => {
    setBusy(true);
    setBackendError('');
    try {
      const data = await requestJson<{ workspaces: Workspace[];canCreateBusiness:boolean }>('/api/hive/workspaces');
      setCanCreateBusiness(data.canCreateBusiness);
      setWorkspaces(orderWorkspaces(data.workspaces));
      setActiveWorkspaceId((current) => {
        if (data.workspaces.some((workspace) => workspace.id === current)) return current;
        let stored = '';
        try { stored = window.localStorage.getItem('hive.activeWorkspace.v2') || ''; } catch { /* Browser storage may be disabled. */ }
        return preferredWorkspace(data.workspaces, current, stored);
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Backend nicht erreichbar';
      setBackendError(message);
    } finally {
      setBusy(false);
    }
  }, []);

  const loadBusinessesOverview = useCallback(async () => {
    setBusinessesOverviewBusy(true);
    setBusinessesOverviewError('');
    try {
      const data=await requestJson<{businesses:BusinessOverviewItem[]}>('/api/hive/businesses/overview');
      setBusinessesOverview(data.businesses);
    } catch (error) {
      setBusinessesOverviewError(error instanceof Error ? error.message : 'Businesses konnten nicht geladen werden.');
    } finally {
      setBusinessesOverviewBusy(false);
    }
  }, []);

  function switchWorkspace(workspaceId:string, nextTab:Tab='overview') {
    if (!workspaces.some((workspace)=>workspace.id===workspaceId)) return;
    if (workspaceId === currentWorkspace.current) { setTab(nextTab); return; }
    currentWorkspace.current = workspaceId;
    workspaceRequest.current += 1;
    setNotice(''); setListQuery('');
    setBusy(true); setLoadedWorkspaceId(''); setSecondaryIssues({}); setSecondaryPending(false);
    setCustomers([]); setProjects([]); setInvoices([]); setOffers([]); setProducts([]); setTrashItems([]);
    setEmails([]); setEmailTemplates([]); setActivityFeed([]); setTeamInvites([]);
    setPortal({memberships:[], invites:[], requests:[], files:[], reviews:[], activity:[]});
    scopeRequest.current++; detailsRequest.current++;
    setPortalQuery(''); setPortalAccessFilter('all'); setPortalMobileView('files');
    setShareDepartments([]); setShareDepartmentId(''); setShareStatus(null); setShareUrl('');
    setFileEdit(null); setPublishFile(null); setPublishBatch(null);
    setTeamInviteToken(''); setTeamInviteExpiresAt(''); setLightroomToken('');
    setCustomerOpen(false); setProjectOpen(false); setInvoiceOpen(false); setInvoiceHistoryOpen(false);
    setOfferOpen(false); setOfferHistoryOpen(false); setQuickCreateOpen(false); setDepartmentOpen(false);
    setProjectWorkspaceOpen(false); setCustomerWorkspaceOpen(false); setProductOpen(false); setInviteOpen(false);
    setFileOpen(false); setChooseUpload(false); setTeamOpen(false); setSearchOpen(false); setSearchQuery(''); setTeamMembers([]);
    setScopeDepartments([]); setSettings(null); setSendConfirmation(null); setSendPreparing('');
    setActiveWorkspaceId(workspaceId);
    setTab(nextTab);
    window.scrollTo({top:0});
  }


  function startUpload(){
    if(!customers.length)return setNotice('Erstelle zuerst einen Kunden.');
    if(portalCustomerId&&!invalidPortal)void openPortalFile(portalCustomerId,portalProjectId);
    else if(customers.length===1)void openPortalFile(customers[0].id);
    else setChooseUpload(true);
  }
  async function loadScopeDepartments(customerId:string) {
    const ticket=++scopeRequest.current;
    setScopeDepartments([]);
    try {
    if (!activeWorkspaceId || !customerId) {
      setScopeDepartments([]);
      return null;
    }
    const data=await requestJson<{departments:Department[]}>(
      `/api/hive/customers/${customerId}/departments?workspace=${encodeURIComponent(activeWorkspaceId)}`,
    );
    if(ticket!==scopeRequest.current||currentWorkspace.current!==activeWorkspaceId)return null;
    const active=data.departments.filter((department) => department.active&&department.customer_id===customerId);
    if(!active.length)throw new Error('Keine aktive Abteilung. Prüfe die Abteilungen dieses Kunden.');
    setScopeDepartments(active);
    return active;
    }catch(error){
      if(ticket===scopeRequest.current)setNotice(error instanceof Error?error.message:'Abteilungen konnten nicht geladen werden.');
      return null;
    }
  }

  function preferredDepartmentId(items:Department[]) {
    return items.find((department) => department.is_default)?.id || items[0]?.id || '';
  }

  function portalInviteAddress(customerId:string, departmentId:string, items:Department[]) {
    const department=items.find((item) => item.id === departmentId);
    const customer=customers.find((item) => item.id === customerId);
    return (department?.contact_email || customer?.email || '').trim();
  }

  async function openPortalInvite(customerId = portalCustomerId || customers[0]?.id || '') {
    const items=await loadScopeDepartments(customerId);
    if(!items)return;
    const requested=projects.find(p=>p.id===portalProjectId)?.department_id||shareDepartmentId;
    if(requested&&!items.some(d=>d.id===requested))return setNotice('Die gewählte Abteilung ist nicht mehr aktiv.');
    const departmentId=requested||preferredDepartmentId(items);
    setInviteDraft({ customerId, departmentId, email:portalInviteAddress(customerId, departmentId, items) });
    setInviteOpen(true);
  }

  async function openPortalFile(customerId = portalCustomerId || customers[0]?.id || '', projectId = '') {
    if (!customerId) return;
    const items=await loadScopeDepartments(customerId);
    if(!items)return;
    const project=projects.find((item)=>item.id===projectId && item.customer_id===customerId);
    if(projectId&&!items.some(item=>item.id===project?.department_id))return setNotice('Keine aktive Projektabteilung gefunden.');
    setFileDraft({
      customerId,
      departmentId:project?.department_id || preferredDepartmentId(items),
      projectId:project?.id || '',
      title:'',
      kind:'document',
      files:[],
    });
    setFileUploadDone(false);
    setFileUploadStage(''); setFileUploadBytes(0);
    setFileUploadPercent(0);
    setFileOpen(true);
  }

  async function createBusiness(event: FormEvent) {
    event.preventDefault();
    try {
      const data = await requestJson<{ workspace: Workspace }>('/api/hive/workspaces', {
        method:'POST',
        body:JSON.stringify(businessDraft),
      });
      setBusinessOpen(false);
      setBusinessDraft({ name:'', invoicePrefix:'HIVE' });
      setWorkspaces((current) => [...current.filter((item) => item.id !== data.workspace.id), data.workspace]);
      setActiveWorkspaceId(data.workspace.id);
      setTab('overview');
      setSuccess('Business erstellt.');
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Business konnte nicht erstellt werden.');
    }
  }

  function openNewInvoice() {
    if (!customers.length) {
      setNotice('Erstelle zuerst einen Kunden.');
      return;
    }
    setInvoiceDraft({
      id:'',
      customerId:portalCustomerId||customers[0]?.id || '',
      projectId:portalProjectId,
      issueDate:today(),
      dueDate:afterDays(settings?.default_due_days || 30),
      taxRate:Number(settings?.default_tax_rate || 0),
      notes:'',
      lines:[{description:'',quantity:1,unitPrice:0,unit:'h'}],
    });
    setInvoiceOpen(true);
  }

  function openNewOffer() {
    if (!customers.length) {
      setNotice('Erstelle zuerst einen Kunden.');
      return;
    }
    setOfferDraft({
      id:'',
      customerId:portalCustomerId||customers[0]?.id || '',
      projectId:portalProjectId,
      title:'',
      issueDate:today(),
      validUntil:afterDays(30),
      taxRate:Number(settings?.default_tax_rate || 0),
      notes:'',
      terms:'Diese Offerte ist bis zum angegebenen Datum gültig.',
      lines:[{description:'',quantity:1,unitPrice:0}],
    });
    setOfferOpen(true);
  }

  function updateBusinessName(name:string) {
    const prefix=name.toUpperCase()
      .replace(/[^A-Z0-9]+/g,'')
      .slice(0,8) || 'HIVE';
    setBusinessDraft({ name, invoicePrefix:prefix });
  }

  const loadTeam = useCallback(async (workspaceId:string) => {
    if (!workspaceId) return;
    const workspace = workspaces.find((item) => item.id === workspaceId);
    if (!workspace || !['owner','admin'].includes(workspace.role)) {
      setTeamMembers([]);
      setTeamInvites([]);
      return;
    }
    try {
      const data = await requestJson<{members:TeamMember[];invites:TeamInvite[]}>(`/api/hive/team?workspace=${encodeURIComponent(workspaceId)}`);
      if (currentWorkspace.current !== workspaceId) return;
      setTeamMembers(data.members);
      setTeamInvites(data.invites || []);
    } catch (error) {
      if (currentWorkspace.current !== workspaceId) return;
      setNotice(error instanceof Error ? error.message : 'Team konnte nicht geladen werden.');
    }
  }, [workspaces]);

  async function inviteTeamMember(event:FormEvent) {
    event.preventDefault();
    if (!activeWorkspaceId) return;
    try {
      const data=await requestJson<{inviteId:string;token:string;expiresAt:string}>('/api/hive/team', {
        method:'POST',
        body:JSON.stringify({ action:'invite', workspaceId:activeWorkspaceId, email:teamDraft.email, role:teamDraft.role }),
      });
      setTeamInviteToken(data.token);
      setTeamInviteExpiresAt(data.expiresAt);
      setSuccess('Team-Einladung erstellt.');
      await loadTeam(activeWorkspaceId);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Team-Einladung konnte nicht erstellt werden.');
    }
  }

  async function revokeTeamInvite(invite:TeamInvite) {
    if (!activeWorkspaceId) return;
    try {
      await requestJson('/api/hive/team', {
        method:'POST',
        body:JSON.stringify({ action:'revoke_invite', workspaceId:activeWorkspaceId, inviteId:invite.invite_id }),
      });
      setSuccess('Team-Einladung widerrufen.');
      await loadTeam(activeWorkspaceId);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Einladung konnte nicht widerrufen werden.');
    }
  }

  async function copyTeamInvite() {
    if (!teamInviteToken || !navigator.clipboard) return;
    const url=`${window.location.origin}/account?team_invite=${encodeURIComponent(teamInviteToken)}`;
    await navigator.clipboard.writeText(url);
    setSuccess('Einladungslink kopiert.');
  }

  async function updateTeamRole(member:TeamMember, role:'admin'|'member'|'accountant') {
    if (!activeWorkspaceId) return;
    try {
      await requestJson('/api/hive/team', {
        method:'POST',
        body:JSON.stringify({ action:'role', workspaceId:activeWorkspaceId, userId:member.user_id, role }),
      });
      setSuccess('Rolle aktualisiert.');
      await loadTeam(activeWorkspaceId);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Rolle konnte nicht geändert werden.');
    }
  }

  async function removeTeamMember(member:TeamMember) {
    if (!activeWorkspaceId || !confirm(`${member.display_name || member.email} wirklich aus dem Team entfernen?`)) return;
    try {
      await requestJson('/api/hive/team', {
        method:'POST',
        body:JSON.stringify({ action:'remove', workspaceId:activeWorkspaceId, userId:member.user_id }),
      });
      setSuccess('Teammitglied entfernt.');
      await loadTeam(activeWorkspaceId);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Teammitglied konnte nicht entfernt werden.');
    }
  }

  const loadWorkspaceData = useCallback(async (workspaceId: string) => {
    if (!workspaceId || workspaceId!==currentWorkspace.current) return;
    const requestId = ++workspaceRequest.current;
    const workspace=workspaces.find((item)=>item.id===workspaceId);
    const finance=canFinanceRole(workspace?.role);
    const admin=canAdminRole(workspace?.role);
    setBusy(true);
    setBackendError('');
    try {
      const q = encodeURIComponent(workspaceId);
      setSecondaryPending(true);
      setSecondaryIssues({});
      const optional = async <T,>(module:string, task:Promise<T>, fallback:T) => {
        try { return { module, data:await task, error:'' }; }
        catch (error) { return { module, data:fallback, error:error instanceof Error ? error.message : 'Verbindung fehlgeschlagen' }; }
      };
      // Start together, but an integration outage must not block core CRM data.
      const extra = Promise.all([
        optional('emails', admin ? requestJson<{emails:EmailLog[]}>(`/api/hive/emails?workspace=${q}`) : Promise.resolve({emails:[]}), {emails:[] as EmailLog[]}),
        optional('emails', admin ? requestJson<{templates:EmailTemplateRow[]}>(`/api/hive/email-templates?workspace=${q}`) : Promise.resolve({templates:[]}), {templates:[] as EmailTemplateRow[]}),
        optional('portal', requestJson<PortalData>(`/api/hive/portal?workspace=${q}`), {memberships:[],invites:[],requests:[],files:[],reviews:[],activity:[]} as PortalData),
        optional('activity', requestJson<{activity:UnifiedActivity[]}>(`/api/hive/activity?workspace=${q}`), {activity:[] as UnifiedActivity[]}),
      ]);
      const [customerData, projectData, invoiceData, offerData, productData, settingsData] = await Promise.all([
        requestJson<{ customers: Customer[] }>(`/api/hive/customers?workspace=${q}`),
        requestJson<{ projects: Project[] }>(`/api/hive/projects?workspace=${q}`),
        finance ? requestJson<{ invoices: Invoice[] }>(`/api/hive/invoices?workspace=${q}`) : Promise.resolve({invoices:[] as Invoice[]}),
        finance ? requestJson<{ offers: Offer[] }>(`/api/hive/offers?workspace=${q}`) : Promise.resolve({offers:[] as Offer[]}),
        finance ? requestJson<{ products: Product[] }>(`/api/hive/products?workspace=${q}`) : Promise.resolve({products:[] as Product[]}),
        requestJson<{ settings: Settings }>(`/api/hive/settings?workspace=${q}`),
      ]);
      if (requestId !== workspaceRequest.current || currentWorkspace.current !== workspaceId) return;
      setLoadedWorkspaceId(workspaceId);
      setCustomers(customerData.customers);
      setProjects(projectData.projects);
      setInvoices(invoiceData.invoices);
      setOffers(offerData.offers);
      setProducts(productData.products);
      setSettings(settingsData.settings);
      setBusy(false);
      const [emailData, templateData, portalData, activityData] = await extra;
      if (requestId !== workspaceRequest.current || currentWorkspace.current !== workspaceId) return;
      setEmails(emailData.data.emails);
      setEmailTemplates(templateData.data.templates);
      const activeCustomerIds=new Set(customerData.customers.map(customer=>customer.id));
      const activeProjectIds=new Set(projectData.projects.map(project=>project.id));
      setPortal({...portalData.data,
        memberships:portalData.data.memberships.filter(item=>activeCustomerIds.has(item.customer_id)),
        invites:portalData.data.invites.filter(item=>activeCustomerIds.has(item.customer_id)),
        files:portalData.data.files.filter(item=>activeCustomerIds.has(item.customer_id)&&(!item.project_id||activeProjectIds.has(item.project_id))),
        reviews:portalData.data.reviews.filter(item=>activeCustomerIds.has(item.customer_id)),
      });
      setActivityFeed(activityData.data.activity);
      const issues:Record<string,string>={};
      for (const result of [emailData, templateData, portalData, activityData]) if (result.error) issues[result.module]=result.error;
      setSecondaryIssues(issues);
      setSecondaryPending(false);
    } catch (error) {
      if (requestId !== workspaceRequest.current || currentWorkspace.current !== workspaceId) return;
      const message = error instanceof Error ? error.message : 'Workspace konnte nicht geladen werden';
      setBackendError(message);
    } finally {
      if (requestId === workspaceRequest.current && currentWorkspace.current === workspaceId) { setBusy(false); setSecondaryPending(false); }
    }
  }, [workspaces]);

  const loadTrash=useCallback(async (workspaceId:string)=>{
    if(!workspaceId)return;
    setTrashBusy(true);
    try{
      const data=await requestJson<{items:TrashItem[]}>(`/api/hive/trash?workspace=${encodeURIComponent(workspaceId)}`);
      if(currentWorkspace.current===workspaceId)setTrashItems(data.items);
    }catch(error){setNotice(error instanceof Error?error.message:'Papierkorb konnte nicht geladen werden.');}
    finally{setTrashBusy(false);}
  },[]);
  useEffect(()=>{if(tab==='trash'&&activeWorkspaceId&&canAdmin)void loadTrash(activeWorkspaceId);},[tab,activeWorkspaceId,loadTrash,canAdmin]);

  async function trashAction(item:TrashItem,action:'restore'|'purge'){
    if(!activeWorkspaceId)return;
    if(action==='purge'&&!confirm(`${item.label} endgültig löschen? Das entfernt auch zugehörige Daten und kann nicht rückgängig gemacht werden.`))return;
    try{
      await requestJson('/api/hive/trash',{method:'POST',body:JSON.stringify({workspaceId:activeWorkspaceId,kind:item.kind,id:item.id,action})});
      setSuccess(action==='restore'?'Eintrag wiederhergestellt.':'Eintrag endgültig gelöscht.');
      await Promise.all([loadTrash(activeWorkspaceId),loadWorkspaceData(activeWorkspaceId)]);
    }catch(error){setNotice(error instanceof Error?error.message:'Aktion fehlgeschlagen.');}
  }

  useEffect(() => {
    let active=true;
    void (async () => {
      try {
        const response=await fetch('/api/auth/identity-link',{cache:'no-store'});
        const data=await response.json().catch(()=>({}));
        if (!response.ok) throw new Error(typeof data?.error === 'string' ? data.error : 'Anmeldung konnte nicht geprüft werden.');
        if (data.provider === 'clerk' && data.linked === false) {
          window.location.replace('/account?link=required');
          return;
        }
        if (active) setIdentityReady(true);
      } catch (error) {
        if (!active) return;
        setBackendError(error instanceof Error ? error.message : 'Anmeldung konnte nicht geprüft werden.');
        setBusy(false);
      }
    })();
    return () => { active=false; };
  }, []);

  useEffect(() => {
    if (identityReady) void loadWorkspaces();
  }, [identityReady, loadWorkspaces]);
  useEffect(() => {
    if (!activeWorkspaceId || !workspaces.some((workspace)=>workspace.id===activeWorkspaceId)) return;
    try { window.localStorage.setItem('hive.activeWorkspace.v2', activeWorkspaceId); } catch { /* Switching still works without persistence. */ }
  }, [activeWorkspaceId, workspaces]);
  useEffect(() => { if (activeWorkspaceId) void loadWorkspaceData(activeWorkspaceId); }, [activeWorkspaceId, loadWorkspaceData]);
  useEffect(() => { if (tab === 'businesses') void loadBusinessesOverview(); }, [tab, loadBusinessesOverview]);
  useEffect(() => { if (tab === 'team' && activeWorkspaceId) void loadTeam(activeWorkspaceId); }, [tab, activeWorkspaceId, loadTeam]);
  useEffect(() => {
    if (!canAdmin && (portalMobileView === 'access' || portalMobileView === 'lightroom')) setPortalMobileView('files');
  }, [canAdmin, portalMobileView]);
  useEffect(() => {
    if (!activeWorkspace) return;
    if(tab==='website' && !showWebsite) { setTab('overview','all','','',true); return; }
    const financeTabs:Tab[]=['invoices','offers','catalog'];
    const adminTabs:Tab[]=['emails','team','branding','trash'];
    if ((!canViewFinance && financeTabs.includes(tab)) || (!canAdmin && adminTabs.includes(tab))) setTab('overview','all','','',true);
  }, [tab, canViewFinance, canAdmin, activeWorkspace, setTab, showWebsite]);
  useEffect(() => {
    const handler = (event:KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        if (document.querySelector('[role=dialog]:not(.hive-search-dialog)')) return;
        event.preventDefault();
        setSearchOpen((open) => !open);
      }
      if (event.key === 'Escape') setSearchOpen(false);
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, []);

  // Keep the topmost sheet in focus and prevent the workspace scrolling behind it.
  useEffect(() => {
    const dialogs = document.querySelectorAll<HTMLElement>('[role="dialog"]');
    const dialog = dialogs[dialogs.length - 1];
    if (!dialog) return;
    const previous = document.activeElement as HTMLElement | null;
    const focusable = () => Array.from(dialog.querySelectorAll<HTMLElement>('button, a[href], input, select, textarea, [tabindex="0"]')).filter(el => !el.hasAttribute('disabled') && el.getClientRects().length > 0);
    if (!dialog.contains(document.activeElement)) focusable()[0]?.focus({preventScroll:true});
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        dialog.querySelector<HTMLButtonElement>('button[aria-label="Schliessen"], button[aria-label="Suche schliessen"]')?.click();
      }
      if (event.key !== 'Tab') return;
      const items = focusable();
      const first = items[0], last = items[items.length - 1];
      if (event.shiftKey && (document.activeElement === first || !dialog.contains(document.activeElement))) { event.preventDefault(); last?.focus(); }
      else if (!event.shiftKey && (document.activeElement === last || !dialog.contains(document.activeElement))) { event.preventDefault(); first?.focus(); }
    };
    document.addEventListener('keydown', handleKey);
    return () => { document.removeEventListener('keydown', handleKey); if (previous?.isConnected) previous.focus({preventScroll:true}); };
  }, [chooseUpload, installOpen, mobileMenuOpen, quickCreateOpen, searchOpen, businessOpen, teamOpen, customerOpen, departmentOpen, projectOpen, invoiceOpen, invoiceHistoryOpen, offerOpen, offerHistoryOpen, productOpen, inviteOpen, fileOpen, projectWorkspaceOpen, customerWorkspaceOpen, sendConfirmation, fileEdit, publishFile, publishBatch]);

  const invoiceTotal = useMemo(
    () => invoiceDraft.lines.reduce((sum, line) => sum + Math.round(line.quantity * Math.round(line.unitPrice * 100)), 0),
    [invoiceDraft.lines],
  );
  const offerTotal = useMemo(
    () => offerDraft.lines.reduce((sum, line) => sum + Math.round(line.quantity * Math.round(line.unitPrice * 100)), 0),
    [offerDraft.lines],
  );
  const convertedOfferIds = useMemo(
    () => new Set(invoices.map((invoice) => invoice.source_offer_id).filter(Boolean)),
    [invoices],
  );
  const searchResults = useMemo(() => {
    const q=searchQuery.trim().toLowerCase();
    if (!q) return [] as Array<{kind:'customer'|'project'|'invoice'|'offer';id:string;label:string;meta:string}>;
    const matches:Array<{kind:'customer'|'project'|'invoice'|'offer';id:string;label:string;meta:string}>=[];
    for (const customer of customers) {
      const label=customerName(customer);
      const hay=[label,customer.contact_name,customer.email,customer.phone,customer.city].filter(Boolean).join(' ').toLowerCase();
      if (hay.includes(q)) matches.push({kind:'customer',id:customer.id,label,meta:customer.email || 'Kunde'});
    }
    for (const project of projects) {
      const label=project.title;
      const hay=[label,relatedName(project.customers),stateLabel[project.status],project.status].join(' ').toLowerCase();
      if (hay.includes(q)) matches.push({kind:'project',id:project.id,label,meta:`${relatedName(project.customers)} · ${stateLabel[project.status] || project.status}`});
    }
    for (const invoice of invoices) {
      const label=invoice.number_finalized ? invoice.invoice_number : 'Rechnungsentwurf';
      const hay=[label,relatedName(invoice.customers),stateLabel[invoiceState(invoice,day)],invoice.total_rappen/100,money(invoice.total_rappen,invoice.currency)].join(' ').toLowerCase();
      if (hay.includes(q)) matches.push({kind:'invoice',id:invoice.id,label,meta:`${relatedName(invoice.customers)} · ${money(invoice.total_rappen, invoice.currency)}`});
    }
    for (const offer of offers) {
      const label=`${offer.offer_number} · ${offer.title}`;
      const hay=[label,relatedName(offer.customers),stateLabel[offerState(offer,day)],offer.total_rappen/100].join(' ').toLowerCase();
      if (hay.includes(q)) matches.push({kind:'offer',id:offer.id,label,meta:`${relatedName(offer.customers)} · ${money(offer.total_rappen)}`});
    }
    return matches.slice(0,20);
  }, [searchQuery, customers, projects, invoices, offers,day]);

  function selectSearchResult(result:{kind:'customer'|'project'|'invoice'|'offer';id:string}) {
    setSearchOpen(false);
    setSearchQuery('');
    if(result.kind==='customer') return openPortalScope(result.id);
    if(result.kind==='project') return openProjectPortal(result.id);
    openDocument(result.kind,result.id);
  }

  function openDocument(kind:'invoice'|'offer',id:string) {
    if(kind==='invoice'){
      const item=invoices.find(i=>i.id===id);
      if(!item) return setNotice('Rechnung nicht mehr verfügbar.');
      if(item.status==='draft'&&!item.is_legacy&&!item.number_finalized) void openInvoiceDraft(item);
      else void openInvoiceHistory(item);
    } else {
      const item=offers.find(o=>o.id===id);
      if(!item) return setNotice('Offerte nicht mehr verfügbar.');
      if(item.status==='draft') void openOfferDraft(item);
      else void openOfferHistory(item);
    }
  }

  async function saveCustomer(event: FormEvent) {
    event.preventDefault();
    if (!activeWorkspaceId) return;
    try {
      const payload = { workspaceId: activeWorkspaceId, ...customerDraft };
      if (customerDraft.id) {
        await requestJson(`/api/hive/customers/${customerDraft.id}`, { method: 'PATCH', body: JSON.stringify(payload) });
      } else {
        await requestJson('/api/hive/customers', { method: 'POST', body: JSON.stringify(payload) });
      }
      setCustomerOpen(false);
      setSuccess(customerDraft.id ? 'Kunde aktualisiert.' : 'Kunde erstellt.');
      await loadWorkspaceData(activeWorkspaceId);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Kunde konnte nicht gespeichert werden.');
    }
  }

  async function deleteCustomer(customer: Customer) {
    if (!activeWorkspaceId || !confirm(`${customerName(customer)} in den Papierkorb verschieben? Projekte, Rechnungen und Dateien bleiben 90 Tage wiederherstellbar.`)) return;
    try {
      await requestJson(`/api/hive/customers/${customer.id}?workspace=${encodeURIComponent(activeWorkspaceId)}`, { method: 'DELETE' });
      setSuccess('Kunde im Papierkorb.');
      await loadWorkspaceData(activeWorkspaceId);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Kunde konnte nicht gelöscht werden.');
    }
  }

  async function openDepartments(customer: Customer) {
    if (!activeWorkspaceId) return;
    try {
      const data = await requestJson<{ departments:Department[] }>(
        `/api/hive/customers/${customer.id}/departments?workspace=${encodeURIComponent(activeWorkspaceId)}`,
      );
      setDepartmentCustomer(customer);
      setDepartments(data.departments);
      setDepartmentDraft({ id:'', name:'', code:'', contactName:'', contactEmail:'', contactPhone:'', isDefault:false, active:true });
      setDepartmentOpen(true);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Abteilungen konnten nicht geladen werden.');
    }
  }

  async function reloadDepartments() {
    if (!activeWorkspaceId || !departmentCustomer) return;
    const data = await requestJson<{ departments:Department[] }>(
      `/api/hive/customers/${departmentCustomer.id}/departments?workspace=${encodeURIComponent(activeWorkspaceId)}`,
    );
    setDepartments(data.departments);
  }

  async function saveDepartment(event: FormEvent) {
    event.preventDefault();
    if (!activeWorkspaceId || !departmentCustomer) return;
    try {
      const payload = {
        workspaceId:activeWorkspaceId,
        name:departmentDraft.name,
        code:departmentDraft.code,
        contactName:departmentDraft.contactName,
        contactEmail:departmentDraft.contactEmail,
        contactPhone:departmentDraft.contactPhone,
        isDefault:departmentDraft.isDefault,
        active:departmentDraft.active,
      };
      if (departmentDraft.id) {
        await requestJson(
          `/api/hive/customers/${departmentCustomer.id}/departments/${departmentDraft.id}`,
          { method:'PATCH', body:JSON.stringify(payload) },
        );
      } else {
        await requestJson(
          `/api/hive/customers/${departmentCustomer.id}/departments`,
          { method:'POST', body:JSON.stringify(payload) },
        );
      }
      setSuccess(departmentDraft.id ? 'Abteilung aktualisiert.' : 'Abteilung erstellt.');
      setDepartmentDraft({ id:'', name:'', code:'', contactName:'', contactEmail:'', contactPhone:'', isDefault:false, active:true });
      await reloadDepartments();
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Abteilung konnte nicht gespeichert werden.');
    }
  }

  async function deleteDepartment(department: Department) {
    if (!activeWorkspaceId || !departmentCustomer || !confirm(`${department.name} wirklich löschen?`)) return;
    try {
      await requestJson(
        `/api/hive/customers/${departmentCustomer.id}/departments/${department.id}?workspace=${encodeURIComponent(activeWorkspaceId)}`,
        { method:'DELETE' },
      );
      setSuccess('Abteilung gelöscht.');
      await reloadDepartments();
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Abteilung konnte nicht gelöscht werden.');
    }
  }

  function editDepartment(department: Department) {
    setDepartmentDraft({
      id:department.id,
      name:department.name,
      code:department.code || '',
      contactName:department.contact_name || '',
      contactEmail:department.contact_email || '',
      contactPhone:department.contact_phone || '',
      isDefault:department.is_default,
      active:department.active,
    });
  }

  async function saveProject(event: FormEvent) {
    event.preventDefault();
    if (!activeWorkspaceId) return;
    try {
      const payload = {
        workspaceId: activeWorkspaceId,
        customerId: projectDraft.customerId,
        departmentId: projectDraft.departmentId || null,
        title: projectDraft.title,
        description: projectDraft.description,
        status: projectDraft.status,
        budgetRappen: Math.round(projectDraft.budget * 100),
        startDate: projectDraft.startDate || null,
        dueDate: projectDraft.dueDate || null,
      };
      if (projectDraft.id) {
        await requestJson(`/api/hive/projects/${projectDraft.id}`, {
          method: 'PATCH',
          body: JSON.stringify({
            workspaceId: activeWorkspaceId,
            title: payload.title,
            description: payload.description,
            status: payload.status,
            budgetRappen: payload.budgetRappen,
            startDate: payload.startDate,
            dueDate: payload.dueDate,
          }),
        });
      } else {
        await requestJson('/api/hive/projects', { method: 'POST', body: JSON.stringify(payload) });
      }
      setProjectOpen(false);
      setSuccess(projectDraft.id ? 'Projekt aktualisiert.' : 'Projekt erstellt.');
      await loadWorkspaceData(activeWorkspaceId);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Projekt konnte nicht gespeichert werden.');
    }
  }

  async function loadProjectWorkspace(projectId: string) {
    const ticket=++detailsRequest.current;
    if (!activeWorkspaceId) return;
    try {
      const data = await requestJson<ProjectWorkspaceData>(
        `/api/hive/project-workspace?workspace=${encodeURIComponent(activeWorkspaceId)}&project=${encodeURIComponent(projectId)}`,
      );
      if(currentWorkspace.current!==activeWorkspaceId||ticket!==detailsRequest.current)return;
      setProjectWorkspace(data);
      setProjectWorkspaceId(projectId);
      setProjectWorkspaceOpen(true);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Projekt-Workspace konnte nicht geladen werden.');
    }
  }

  function openPortalScope(customerId='',projectId='') {
    setTab('portal','all',customerId,projectId);
    setPortalMobileView('files');
  }

  async function changeLightroomConnection(action:'connect'|'revoke'){
    if(!portalProjectId||!activeWorkspaceId||lightroomBusy)return;
    setLightroomBusy(true);
    try{
      if(action==='connect'){
        const result=await requestJson<{token:string}>('/api/hive/lightroom',{method:'POST',body:JSON.stringify({workspaceId:activeWorkspaceId,projectId:portalProjectId})});
        setLightroomToken(result.token);
        setLightroomInfo(current=>({connected:true,files:current?.files||[]}));
      }else{
        await requestJson('/api/hive/lightroom',{method:'DELETE',body:JSON.stringify({workspaceId:activeWorkspaceId,projectId:portalProjectId})});
        setLightroomToken('');setLightroomInfo(current=>({connected:false,files:current?.files||[]}));
      }
    }catch(error){setNotice(error instanceof Error?error.message:'Lightroom-Verbindung fehlgeschlagen.');}
    finally{setLightroomBusy(false);}
  }
  async function saveLightroomAlbum(url = lightroomAlbumDraft) {
    if(!portalProjectId||!activeWorkspaceId||lightroomAlbumSaving)return;
    setLightroomAlbumSaving(true);
    try{
      const result=await requestJson<{project:Project}>(`/api/hive/projects/${portalProjectId}`,{
        method:'PATCH',body:JSON.stringify({workspaceId:activeWorkspaceId,lightroomAlbumUrl:url.trim()}),
      });
      setLightroomAlbumDraft(result.project.lightroom_album_url || '');
      setProjects((current)=>current.map((item)=>item.id===portalProjectId?{...item,lightroom_album_url:result.project.lightroom_album_url}:item));
      setSuccess(result.project.lightroom_album_url?'Lightroom-Album im Kundenportal verlinkt.':'Lightroom-Albumlink entfernt.');
    }catch(error){setNotice(error instanceof Error?error.message:'Lightroom-Album konnte nicht gespeichert werden.');}
    finally{setLightroomAlbumSaving(false);}
  }
  async function changePortalShare(action:'issue'|'revoke') {
    if(!activeWorkspaceId||!portalCustomerId||!shareDepartmentId||shareBusy)return;
    if(action==='issue'&&shareStatus?.enabled&&!confirm('Der bisherige Link wird ungültig. Neuen Link erstellen?'))return;
    if(action==='revoke'&&!confirm('Den aktuellen Portallink widerrufen?'))return;
    const ticket=++shareRequest.current;
    setShareBusy(true);
    try{
      const result=await requestJson<{share:ShareStatus|null;token?:string}>('/api/hive/portal-share',{
        method:'POST',body:JSON.stringify({action,workspaceId:activeWorkspaceId,customerId:portalCustomerId,departmentId:shareDepartmentId}),
      });
      if(ticket!==shareRequest.current)return;
      setShareStatus(result.share);
      if(action==='revoke'){setShareUrl('');setSuccess('Portallink widerrufen.');}
      else if(result.share&&result.token){
        const link=`${window.location.origin}/kundenportal/${result.share.id}#${result.token}`;
        setShareUrl(link);
        try{await navigator.clipboard.writeText(link);setSuccess('Portallink erstellt und kopiert.');}
        catch{setSuccess('Portallink erstellt. Du kannst ihn unten kopieren.');}
      }
    }catch(error){setNotice(error instanceof Error?error.message:'Portallink konnte nicht erstellt werden.');}
    finally{setShareBusy(false);}
  }

  function openProjectPortal(projectId:string) {
    const project=projects.find((item)=>item.id===projectId);
    if (!project) return;
    openPortalScope(project.customer_id,project.id);
  }

  async function projectWorkspaceAction(payload: Record<string, unknown>, successMessage: string) {
    if (!activeWorkspaceId || !projectWorkspaceId) return;
    const ticket=++detailsRequest.current;
    try {
      await requestJson('/api/hive/project-workspace', {
        method:'POST',
        body:JSON.stringify({ workspaceId:activeWorkspaceId, projectId:projectWorkspaceId, ...payload }),
      });
      setSuccess(successMessage);
      const data = await requestJson<ProjectWorkspaceData>(
        `/api/hive/project-workspace?workspace=${encodeURIComponent(activeWorkspaceId)}&project=${encodeURIComponent(projectWorkspaceId)}`,
      );
      if(currentWorkspace.current!==activeWorkspaceId||ticket!==detailsRequest.current)return;
      setProjectWorkspace(data);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Projekt-Aktion fehlgeschlagen.');
    }
  }

  async function createProjectTask(event: FormEvent) {
    event.preventDefault();
    await projectWorkspaceAction({
      action:'create_task',
      title:taskDraft.title,
      description:taskDraft.description,
      priority:taskDraft.priority,
      dueDate:taskDraft.dueDate || null,
    }, 'Task erstellt.');
    setTaskDraft({ title:'', description:'', priority:'normal', dueDate:'' });
  }

  async function createProjectDeliverable(event: FormEvent) {
    event.preventDefault();
    await projectWorkspaceAction({
      action:'create_deliverable',
      title:deliverableDraft.title,
      description:deliverableDraft.description,
      dueDate:deliverableDraft.dueDate || null,
      fileId:deliverableDraft.fileId || null,
    }, 'Deliverable erstellt.');
    setDeliverableDraft({ title:'', description:'', dueDate:'', fileId:'' });
  }

  async function deleteProject(project: Project) {
    if (!activeWorkspaceId || !confirm(`${project.title} in den Papierkorb verschieben?`)) return;
    try {
      await requestJson(`/api/hive/projects/${project.id}`, { method: 'DELETE' });
      setSuccess('Projekt im Papierkorb.');
      await loadWorkspaceData(activeWorkspaceId);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Projekt konnte nicht gelöscht werden.');
    }
  }

  async function createInvoice(event: FormEvent) {
    event.preventDefault();
    if (!activeWorkspaceId) return;
    try {
      const invoicePayload = {
          workspaceId: activeWorkspaceId,
          customerId: invoiceDraft.customerId,
          projectId: invoiceDraft.projectId || null,
          issueDate: invoiceDraft.issueDate,
          dueDate: invoiceDraft.dueDate,
          taxRate: invoiceDraft.taxRate,
          notes: invoiceDraft.notes,
          items: invoiceDraft.lines.map((line) => ({
            description: line.description,
            quantity: line.quantity,
            unit: line.unit || null,
            unitPriceRappen: Math.round(line.unitPrice * 100),
          })),
      };
      if (invoiceDraft.id) {
        await requestJson(`/api/hive/invoices/${invoiceDraft.id}`, {
          method:'PATCH',
          body:JSON.stringify(invoicePayload),
        });
      } else {
        await requestJson('/api/hive/invoices', {
          method:'POST',
          body:JSON.stringify(invoicePayload),
        });
      }
      setInvoiceOpen(false);
      setSuccess(invoiceDraft.id ? 'Rechnungsentwurf aktualisiert.' : 'Rechnungsentwurf erstellt.');
      await loadWorkspaceData(activeWorkspaceId);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Rechnung konnte nicht erstellt werden.');
    }
  }

  async function openInvoiceDraft(invoice: Invoice) {
    if (!activeWorkspaceId || invoice.is_legacy || invoice.status !== 'draft' || invoice.number_finalized) return;
    try {
      const data = await requestJson<{
        invoice: Invoice & { notes?:string|null };
        items: Array<{description:string;quantity:number|string;unit?:string|null;unit_price_rappen:number}>;
      }>(`/api/hive/invoices/${invoice.id}?workspace=${encodeURIComponent(activeWorkspaceId)}`);
      setInvoiceDraft({
        id:invoice.id,
        customerId:data.invoice.customer_id,
        projectId:data.invoice.project_id || '',
        issueDate:data.invoice.issue_date,
        dueDate:data.invoice.due_date,
        taxRate:Number(data.invoice.tax_rate),
        notes:data.invoice.notes || '',
        lines:data.items.map((item) => ({
          description:item.description,
          quantity:Number(item.quantity),
          unit:item.unit || null,
          unitPrice:Number(item.unit_price_rappen) / 100,
        })),
      });
      setInvoiceOpen(true);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Rechnungsentwurf konnte nicht geladen werden.');
    }
  }

  async function openInvoiceHistory(invoice: Invoice) {
    if (!activeWorkspaceId) return;
    const ticket=++detailsRequest.current;
    setInvoiceHistoryInvoice(invoice);
    setInvoiceHistoryEvents([]);
    setInvoiceSendAttempts([]);
    setInvoiceDocumentAudit(null);
    setInvoiceHistoryBusy(true);
    setInvoiceHistoryOpen(true);
    try {
      const data = await requestJson<{
        events:InvoiceHistoryEvent[];
        attempts:InvoiceSendAttempt[];
        document:InvoiceDocumentAudit|null;
      }>(`/api/hive/invoices/${invoice.id}/history?workspace=${encodeURIComponent(activeWorkspaceId)}`);
      if(ticket!==detailsRequest.current)return;
      setInvoiceHistoryEvents(data.events);
      setInvoiceSendAttempts(data.attempts);
      setInvoiceDocumentAudit(data.document);
    } catch (error) {
      if(ticket!==detailsRequest.current)return;
      setNotice(error instanceof Error ? error.message : 'Rechnungsverlauf konnte nicht geladen werden.');
      setInvoiceHistoryOpen(false);
    } finally {
      if(ticket===detailsRequest.current)setInvoiceHistoryBusy(false);
    }
  }

  async function prepareDocumentEmailSend(kind:'invoice'|'offer', item:Invoice|Offer) {
    if (sendPreparing || sendConfirmation || invoiceSendBusyIds.has(item.id) || offerSendBusyIds.has(item.id)) return;
    const workspaceId=item.workspace_id;
    setSendPreparing(`${kind}:${item.id}`);
    try {
      const {recipient}=await requestJson<{recipient:EmailRecipient}>(
        `/api/hive/email-recipient?kind=${kind}&documentId=${encodeURIComponent(item.id)}`,
      );
      if (currentWorkspace.current !== workspaceId) return;
      if (kind === 'invoice') setSendConfirmation({kind,item:item as Invoice,recipient,workspaceId});
      else setSendConfirmation({kind,item:item as Offer,recipient,workspaceId});
    } catch(error) {
      setNotice(error instanceof Error ? error.message : 'Empfängeradresse konnte nicht geprüft werden.');
    } finally {
      setSendPreparing('');
    }
  }

  async function invoiceAction(invoice: Invoice, action: 'issue' | 'download' | 'send' | 'mark_paid' | 'cancel', recipient?:EmailRecipient) {
    if (action === 'issue' && !confirm('Rechnung jetzt ausstellen? Die definitive Rechnungsnummer wird vergeben und der Inhalt danach gesperrt.')) return;
    if (action === 'mark_paid' && !confirm(`${invoice.invoice_number} wirklich als bezahlt markieren?`)) return;
    if (action === 'cancel' && !confirm(`${invoice.invoice_number} wirklich stornieren? Dieser Status kann nicht einfach zurückgesetzt werden.`)) return;
    if (action === 'send' && (invoiceSendBusyIds.has(invoice.id) || !recipient)) return;

    let requestKey = '';
    if (action === 'send') {
      const memoryKey = invoiceSendKeys.current.get(invoice.id) || '';
      let storedKey = '';
      try { storedKey = sessionStorage.getItem(invoiceSendStorageKey(invoice.id)) || ''; } catch {}
      requestKey = validRequestKey(memoryKey)
        ? memoryKey
        : validRequestKey(storedKey)
          ? storedKey
          : crypto.randomUUID();
      invoiceSendKeys.current.set(invoice.id, requestKey);
      try { sessionStorage.setItem(invoiceSendStorageKey(invoice.id), requestKey); } catch {}
      setInvoiceSendBusyIds((current) => new Set(current).add(invoice.id));
    }

    try {
      if (action === 'download') {
        const response = await fetch(`/api/hive/invoices/${invoice.id}/action`, {
          method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action }),
        });
        if (!response.ok) {
          const error = await response.json().catch(() => ({}));
          throw new Error(error?.error || 'PDF konnte nicht geladen werden.');
        }
        const blob = await response.blob();
        const url = URL.createObjectURL(blob);
        const anchor = document.createElement('a');
        anchor.href = url;
        anchor.download = `${invoice.invoice_number}.pdf`;
        anchor.click();
        URL.revokeObjectURL(url);
        return;
      }
      await requestJson(`/api/hive/invoices/${invoice.id}/action`, {
        method: 'POST',
        body: JSON.stringify(action === 'send' ? { action, requestKey, recipient } : { action }),
      });
      if (action === 'send') {
        invoiceSendKeys.current.delete(invoice.id);
        try { sessionStorage.removeItem(invoiceSendStorageKey(invoice.id)); } catch {}
      }
      setSuccess(
        action === 'issue' ? 'Rechnung ausgestellt und final nummeriert.'
        : action === 'send' ? 'Rechnung per E-Mail versendet.'
        : action === 'mark_paid' ? 'Rechnung als bezahlt markiert.'
        : 'Rechnung storniert.',
      );
      if (activeWorkspaceId) await loadWorkspaceData(activeWorkspaceId);
    } catch (error) {
      setNotice(
        action === 'send'
          ? `${error instanceof Error ? error.message : 'Rechnungsversand fehlgeschlagen.'} Ein erneuter Versuch verwendet denselben sicheren Versandauftrag.`
          : error instanceof Error ? error.message : 'Rechnungsaktion fehlgeschlagen.',
      );
    } finally {
      if (action === 'send') {
        setInvoiceSendBusyIds((current) => {
          const next = new Set(current);
          next.delete(invoice.id);
          return next;
        });
      }
    }
  }

  async function duplicateInvoice(invoice: Invoice) {
    try {
      await requestJson(`/api/hive/invoices/${invoice.id}/action`, {
        method:'POST',
        body:JSON.stringify({
          action:'duplicate',
          issueDate:today(),
          dueDate:afterDays(settings?.default_due_days || 30),
        }),
      });
      setSuccess(`Kopie von ${invoice.invoice_number} als neuer Entwurf erstellt.`);
      if (activeWorkspaceId) await loadWorkspaceData(activeWorkspaceId);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Rechnung konnte nicht dupliziert werden.');
    }
  }

  async function deleteInvoice(invoice: Invoice) {
    if (!confirm(`${invoice.invoice_number} in den Papierkorb verschieben?`)) return;
    try {
      await requestJson(`/api/hive/invoices/${invoice.id}`, { method: 'DELETE' });
      setSuccess('Rechnung im Papierkorb.');
      if (activeWorkspaceId) await loadWorkspaceData(activeWorkspaceId);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Rechnung konnte nicht gelöscht werden.');
    }
  }

  async function convertOfferToInvoice(offer: Offer) {
    if (!activeWorkspaceId) return;
    try {
      await requestJson(`/api/hive/offers/${offer.id}`, {
        method:'POST',
        body:JSON.stringify({
          action:'convert',
          issueDate:today(),
          dueDate:afterDays(settings?.default_due_days || 30),
        }),
      });
      setSuccess('Rechnungsentwurf aus Offerte erstellt.');
      await loadWorkspaceData(activeWorkspaceId);
      setTab('invoices');
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Offerte konnte nicht in eine Rechnung umgewandelt werden.');
    }
  }

  async function openOfferHistory(offer: Offer) {
    if (!activeWorkspaceId) return;
    const ticket=++detailsRequest.current;
    setOfferHistoryOffer(offer);
    setOfferHistoryEvents([]);
    setOfferSendAttempts([]);
    setOfferHistoryInvoice(null);
    setOfferHistoryBusy(true);
    setOfferHistoryOpen(true);
    try {
      const data = await requestJson<{
        events:OfferHistoryEvent[];
        attempts:OfferSendAttempt[];
        invoice:OfferHistoryInvoice|null;
      }>(`/api/hive/offers/${offer.id}/history?workspace=${encodeURIComponent(activeWorkspaceId)}`);
      if(ticket!==detailsRequest.current)return;
      setOfferHistoryEvents(data.events);
      setOfferSendAttempts(data.attempts);
      setOfferHistoryInvoice(data.invoice);
    } catch (error) {
      if(ticket!==detailsRequest.current)return;
      setNotice(error instanceof Error ? error.message : 'Offertenverlauf konnte nicht geladen werden.');
      setOfferHistoryOpen(false);
    } finally {
      if(ticket===detailsRequest.current)setOfferHistoryBusy(false);
    }
  }

  async function duplicateOffer(offer:Offer) {
    try {
      await requestJson(`/api/hive/offers/${offer.id}`,{
        method:'POST',
        body:JSON.stringify({
          action:'duplicate',
          issueDate:today(),
          validUntil:afterDays(30),
        }),
      });
      setSuccess(`Kopie von ${offer.offer_number} erstellt.`);
      if (activeWorkspaceId) await loadWorkspaceData(activeWorkspaceId);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Offerte konnte nicht dupliziert werden.');
    }
  }

  async function offerAction(offer: Offer, action: 'share' | 'withdraw' | 'delete' | 'send', recipient?:EmailRecipient) {
    if (action === 'delete' && !confirm(`${offer.offer_number} in den Papierkorb verschieben?`)) return;
    if (action === 'withdraw' && !confirm(`${offer.offer_number} wirklich zurückziehen?`)) return;
    if (action === 'send' && (offerSendBusyIds.has(offer.id) || !recipient)) return;

    let requestKey = '';
    if (action === 'send') {
      const memoryKey = offerSendKeys.current.get(offer.id) || '';
      let storedKey = '';
      try { storedKey = sessionStorage.getItem(offerSendStorageKey(offer.id)) || ''; } catch {}
      requestKey = validRequestKey(memoryKey)
        ? memoryKey
        : validRequestKey(storedKey)
          ? storedKey
          : crypto.randomUUID();
      offerSendKeys.current.set(offer.id, requestKey);
      try { sessionStorage.setItem(offerSendStorageKey(offer.id), requestKey); } catch {}
      setOfferSendBusyIds((current) => new Set(current).add(offer.id));
    }

    try {
      await requestJson(`/api/hive/offers/${offer.id}`, {
        method: 'POST',
        body: JSON.stringify(action === 'send' ? { action, requestKey } : { action }),
      });
      if (action === 'send') {
        offerSendKeys.current.delete(offer.id);
        try { sessionStorage.removeItem(offerSendStorageKey(offer.id)); } catch {}
      }
      setSuccess(
        action === 'share' ? 'Offerte im Kundenportal freigegeben.'
        : action === 'send' ? 'Offerte per E-Mail versendet.'
        : action === 'withdraw' ? 'Offerte zurückgezogen.'
        : 'Offerte im Papierkorb.',
      );
      if (activeWorkspaceId) await loadWorkspaceData(activeWorkspaceId);
    } catch (error) {
      setNotice(
        action === 'send'
          ? `${error instanceof Error ? error.message : 'Offertenversand fehlgeschlagen.'} Ein erneuter Versuch verwendet denselben sicheren Versandauftrag.`
          : error instanceof Error ? error.message : 'Offertenaktion fehlgeschlagen.',
      );
    } finally {
      if (action === 'send') {
        setOfferSendBusyIds((current) => {
          const next = new Set(current);
          next.delete(offer.id);
          return next;
        });
      }
    }
  }

  async function saveProduct(event: FormEvent) {
    event.preventDefault();
    if (!activeWorkspaceId) return;
    try {
      const payload = {
        workspaceId:activeWorkspaceId,
        name:productDraft.name,
        description:productDraft.description,
        sku:productDraft.sku,
        unitPriceRappen:Math.round(productDraft.unitPrice * 100),
        taxRate:productDraft.taxRate,
        active:productDraft.active,
      };
      if (productDraft.id) {
        await requestJson(`/api/hive/products/${productDraft.id}`, {
          method:'PATCH',
          body:JSON.stringify(payload),
        });
      } else {
        await requestJson('/api/hive/products', {
          method:'POST',
          body:JSON.stringify(payload),
        });
      }
      setProductOpen(false);
      setSuccess(productDraft.id ? 'Leistung aktualisiert.' : 'Leistung erstellt.');
      await loadWorkspaceData(activeWorkspaceId);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Leistung konnte nicht gespeichert werden.');
    }
  }

  async function deleteProduct(product: Product) {
    if (!activeWorkspaceId || !confirm(`${product.name} wirklich löschen?`)) return;
    try {
      await requestJson(`/api/hive/products/${product.id}?workspace=${encodeURIComponent(activeWorkspaceId)}`, { method:'DELETE' });
      setSuccess('Leistung gelöscht.');
      await loadWorkspaceData(activeWorkspaceId);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Leistung konnte nicht gelöscht werden.');
    }
  }

  function openProduct(product?: Product) {
    setProductDraft(product ? {
      id:product.id,
      name:product.name,
      description:product.description || '',
      sku:product.sku || '',
      unitPrice:product.unit_price_rappen / 100,
      taxRate:Number(product.tax_rate || 0),
      active:product.active,
    } : { id:'', name:'', description:'', sku:'', unitPrice:0, taxRate:Number(settings?.default_tax_rate || 0), active:true });
    setProductOpen(true);
  }

  function addProductToInvoice(productId: string) {
    const product = products.find((item) => item.id === productId);
    if (!product) return;
    const empty=invoiceDraft.lines.length===1&&!invoiceDraft.lines[0].description.trim()&&invoiceDraft.lines[0].unitPrice===0&&invoiceDraft.lines[0].quantity===1;
    if(invoiceDraft.lines.length>=10)return setNotice('Maximal 10 Positionen möglich.');
    if(!empty&&product.tax_rate!=invoiceDraft.taxRate)setNotice('Für alle Positionen gilt der Steuersatz des Dokuments.');
    setInvoiceDraft({
      ...invoiceDraft,
      taxRate:empty?Number(product.tax_rate ?? invoiceDraft.taxRate):invoiceDraft.taxRate,
      lines:[...(empty?[]:invoiceDraft.lines), { description:product.name, quantity:1, unit:'Stk.', unitPrice:product.unit_price_rappen / 100 }],
    });
  }

  function addProductToOffer(productId: string) {
    const product = products.find((item) => item.id === productId);
    if (!product) return;
    const empty=offerDraft.lines.length===1&&!offerDraft.lines[0].description.trim()&&offerDraft.lines[0].unitPrice===0&&offerDraft.lines[0].quantity===1;
    if(offerDraft.lines.length>=20)return setNotice('Maximal 20 Positionen möglich.');
    if(!empty&&product.tax_rate!=offerDraft.taxRate)setNotice('Für alle Positionen gilt der Steuersatz des Dokuments.');
    setOfferDraft({
      ...offerDraft,
      taxRate:empty?Number(product.tax_rate ?? offerDraft.taxRate):offerDraft.taxRate,
      lines:[...(empty?[]:offerDraft.lines), { description:product.name, quantity:1, unitPrice:product.unit_price_rappen / 100 }],
    });
  }

  function openOfferDocument(offer:Offer) {
    if (!activeWorkspaceId) return;
    const url=`/api/hive/offers/${offer.id}/document?workspace=${encodeURIComponent(activeWorkspaceId)}`;
    window.open(url,'_blank','noopener,noreferrer');
  }

  async function openOfferDraft(offer: Offer) {
    if (!activeWorkspaceId || offer.status !== 'draft') return;
    try {
      const data = await requestJson<{
        offer: Offer & { notes:string; terms:string };
        items:Array<{description:string;quantity:number|string;unit_price_rappen:number}>;
      }>(`/api/hive/offers/${offer.id}?workspace=${encodeURIComponent(activeWorkspaceId)}`);
      setOfferDraft({
        id:offer.id,
        customerId:data.offer.customer_id,
        projectId:data.offer.project_id || '',
        title:data.offer.title,
        issueDate:data.offer.issue_date,
        validUntil:data.offer.valid_until,
        taxRate:Number(data.offer.tax_rate || 0),
        notes:data.offer.notes || '',
        terms:data.offer.terms || 'Diese Offerte ist bis zum angegebenen Datum gültig.',
        lines:data.items.map((item) => ({
          description:item.description,
          quantity:Number(item.quantity),
          unitPrice:Number(item.unit_price_rappen) / 100,
        })),
      });
      setOfferOpen(true);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Offertenentwurf konnte nicht geladen werden.');
    }
  }

  async function createOffer(event: FormEvent) {
    event.preventDefault();
    if (!activeWorkspaceId) return;
    try {
      const payload = {
        workspaceId: activeWorkspaceId,
        customerId: offerDraft.customerId,
        projectId: offerDraft.projectId || null,
        title: offerDraft.title,
        issueDate: offerDraft.issueDate,
        validUntil: offerDraft.validUntil,
        taxRate: offerDraft.taxRate,
        notes: offerDraft.notes,
        terms: offerDraft.terms,
        items: offerDraft.lines.map((line) => ({
          description: line.description,
          quantity: line.quantity,
          unitPriceRappen: Math.round(line.unitPrice * 100),
        })),
      };
      if (offerDraft.id) {
        await requestJson(`/api/hive/offers/${offerDraft.id}`, {
          method:'PATCH',
          body:JSON.stringify(payload),
        });
      } else {
        await requestJson('/api/hive/offers', {
          method:'POST',
          body:JSON.stringify(payload),
        });
      }
      setOfferOpen(false);
      setSuccess(offerDraft.id ? 'Offertenentwurf aktualisiert.' : 'Offertenentwurf erstellt.');
      await loadWorkspaceData(activeWorkspaceId);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Offerte konnte nicht erstellt werden.');
    }
  }

  async function portalAction(payload: Record<string, unknown>, successMessage: string) {
    if (!activeWorkspaceId) return;
    try {
      await requestJson('/api/hive/portal', {
        method: 'POST',
        body: JSON.stringify({ workspaceId: activeWorkspaceId, ...payload }),
      });
      setSuccess(successMessage);
      await loadWorkspaceData(activeWorkspaceId);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Portal-Aktion fehlgeschlagen.');
    }
  }

  function createPortalInvite(event:FormEvent) {
    event.preventDefault();
    if (!activeWorkspaceId || !inviteDraft.email) return;
    const customer=customers.find((item) => item.id === inviteDraft.customerId);
    setSendConfirmation({
      kind:'portal', workspaceId:activeWorkspaceId, invite:{...inviteDraft},
      recipient:{email:inviteDraft.email,name:customerName(customer),cc:[]},
    });
  }

  async function dispatchPortalInvite(invite:{customerId:string;departmentId:string;email:string},workspaceId:string) {
    try {
      const result=await requestJson<{emailSent?:boolean;email?:string;message?:string}>('/api/hive/portal',{
        method:'POST',
        body:JSON.stringify({
          action:'create_invite',workspaceId,
          customerId:invite.customerId,
          departmentId:invite.departmentId || null,
          email:invite.email,
        }),
      });
      setInviteOpen(false);
      (result.emailSent ? setSuccess : setNotice)(result.emailSent
        ? `Portal-Einladung an ${result.email || invite.email} versendet.`
        : result.message || 'Einladung angelegt. Es wurde keine E-Mail versendet.');
      if (currentWorkspace.current === workspaceId) await loadWorkspaceData(workspaceId);
    } catch(error) {
      setNotice(error instanceof Error ? error.message : 'Portal-Einladung konnte nicht erstellt werden.');
    }
  }

  async function confirmEmailSend() {
    const pending=sendConfirmation;
    if (!pending || sendConfirmationBusy) return;
    if (currentWorkspace.current !== pending.workspaceId) {
      setSendConfirmation(null);
      setNotice('Business gewechselt. Bitte Versand erneut starten.');
      return;
    }
    setSendConfirmationBusy(true);
    try {
      if (pending.kind === 'invoice') await invoiceAction(pending.item,'send',pending.recipient);
      else if (pending.kind === 'offer') await offerAction(pending.item,'send',pending.recipient);
      else await dispatchPortalInvite(pending.invite,pending.workspaceId);
    } finally {
      setSendConfirmationBusy(false);
      setSendConfirmation(null);
    }
  }

  async function createVideoCover(file: File):Promise<Blob|null> {
    if (!file.type.startsWith('video/')) return null;
    return new Promise((resolve) => {
      const url=URL.createObjectURL(file);
      const video=document.createElement('video');
      video.muted=true; video.preload='metadata'; video.playsInline=true;
      let finished=false;
      const done=(blob:Blob|null)=>{if(finished)return;finished=true;clearTimeout(timeout);video.removeAttribute('src');video.load();URL.revokeObjectURL(url);resolve(blob);};
      const timeout=setTimeout(()=>done(null),12000);
      video.onloadedmetadata=()=>{ video.currentTime=Math.min(0.2,Math.max(0,video.duration-0.01)); };
      video.onseeked=()=>{
        try {
          if(!video.videoWidth || !video.videoHeight) return done(null);
          const canvas=document.createElement('canvas');
          canvas.width=Math.min(960,video.videoWidth);
          canvas.height=Math.round(canvas.width*video.videoHeight/video.videoWidth);
          canvas.getContext('2d')?.drawImage(video,0,0,canvas.width,canvas.height);
          canvas.toBlob((blob)=>done(blob),'image/webp',0.74);
        } catch {done(null);}
      };
      video.onerror=()=>done(null);
      video.src=url;
    });
  }

  function uploadSignedFile(url:string,file:File,onProgress:(loaded:number)=>void):Promise<void> {
    return new Promise((resolve,reject)=>{
      const xhr=new XMLHttpRequest();
      xhr.open('PUT',url);
      xhr.setRequestHeader('x-upsert','false');
      xhr.upload.onprogress=(event)=>{if(event.lengthComputable)onProgress(event.loaded);};
      xhr.onload=()=>xhr.status>=200 && xhr.status<300 ? resolve() : reject(new Error(`Upload fehlgeschlagen (${xhr.status}). ${xhr.responseText.slice(0,200)}`));
      xhr.onerror=()=>reject(new Error('Netzwerkfehler beim Datei-Upload.'));
      const form=new FormData();form.append('cacheControl','3600');form.append('',file);
      xhr.send(form);
    });
  }

  async function uploadPortalFile(event: FormEvent) {
    event.preventDefault();
    if (fileUploading || fileUploadDone) return;
    if(!scopeDepartments.some(d=>d.id===fileDraft.departmentId&&d.customer_id===fileDraft.customerId))return setNotice('Bitte wähle eine aktive Abteilung.');
    if (!activeWorkspaceId || !fileDraft.files.length || fileDraft.files.some((file)=>file.size===0)) {setNotice('Bitte vollständig geladene Dateien auswählen.');return;}
    setFileUploading(true);setFileUploadDone(false);setFileUploadPercent(0);setFileUploadBytes(0);
    let stage='Vorbereitung';
    const totalBytes=fileDraft.files.reduce((sum,file)=>sum+file.size,0);
    let completedBytes=0;
    let completed=0;
    let failedPreviews=0;
    try {
      for(const file of fileDraft.files) {
        const number=completed+1;
        stage=`Datei ${number} von ${fileDraft.files.length}`;
        setFileUploadStage(`${stage}: ${file.name} wird vorbereitet`);
        const common={
          workspaceId:activeWorkspaceId,customerId:fileDraft.customerId,
          departmentId:fileDraft.departmentId || null, projectId:fileDraft.projectId || null,
          title:fileDraft.files.length===1 ? (fileDraft.title || file.name) : (/^heav-[0-9a-f-]{32,36}--(.+)\.(?:jpe?g|png|webp)$/i.exec(file.name)?.[1] || file.name),
          filename:file.name,mimeType:file.type || 'application/octet-stream',bytes:file.size,kind:fileDraft.kind,
        };
        const previewPromise=fileDraft.kind==='video' ? createVideoCover(file) : Promise.resolve(null);
        const prepared=await requestJson<{bucket:string;storagePath:string;token?:string;signedUrl?:string}>('/api/hive/files',{
          method:'POST',body:JSON.stringify({action:'prepare_upload',...common}),
        });
        const progress=(loaded:number)=>{
          transferBytes.current = Math.max(transferBytes.current, Math.min(loaded, file.size));
          setFileUploadBytes(completedBytes+transferBytes.current);
          setFileUploadPercent(Math.min(95,Math.round(((completedBytes+Math.min(loaded,file.size))/totalBytes)*95)));
        };
        setFileUploadStage(`${stage}: ${file.name} wird übertragen`);
        transferBytes.current = 0;
        setFileUploadRate(null);
        if(prepared.bucket==='vercel-blob') {
          try {
            const first=await file.slice(0,1).arrayBuffer();const last=await file.slice(-1).arrayBuffer();
            if(first.byteLength!==1 || last.byteLength!==1)throw new Error();
          } catch {throw new Error('Lade die Datei zuerst vollständig aus iCloud Drive herunter und wähle sie erneut aus.');}
          const {upload}=await import('@vercel/blob/client');
          setFileTransferring(true);
          await upload(prepared.storagePath,file,{
            access:'private',multipart:true,contentType:common.mimeType,
            handleUploadUrl:'/api/hive/files/blob-upload',
            clientPayload:JSON.stringify({workspaceId:common.workspaceId,customerId:common.customerId}),
            onUploadProgress:({loaded})=>progress(loaded),
          });
        } else {
          if(!prepared.signedUrl)throw new Error('Upload-Link fehlt.');
          setFileTransferring(true);
          await uploadSignedFile(prepared.signedUrl,file,progress);
        }
        setFileTransferring(false);
        completedBytes+=file.size;setFileUploadBytes(completedBytes);
        setFileUploadStage(`${stage}: Datei wird geprüft und registriert`);
        const result=await requestJson<{file:{id:string}}>('/api/hive/files',{
          method:'POST',body:JSON.stringify({action:'complete_upload',storagePath:prepared.storagePath,...common}),
        });
        // Registration succeeded. A failed preview must not queue the file again.
        completed++;
        try {
        const cover=await previewPromise;
        if(cover) {
          setFileUploadStage(`${stage}: Vorschaubild wird erstellt`);
          const body=new FormData();body.append('image',cover,'cover.webp');
          const response=await fetch(`/api/hive/files/${result.file.id}/preview`,{method:'POST',body});
          if(!response.ok)failedPreviews++;
        } else if(fileDraft.kind==='image' || (fileDraft.kind==='gallery' && file.type.startsWith('image/'))) {
          setFileUploadStage(`${stage}: schnelle Fotovorschau wird erstellt`);
          const response=await fetch(`/api/hive/files/${result.file.id}/preview`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'generate'})});
          if(!response.ok)failedPreviews++;
        }
        } catch { failedPreviews++; }
        setFileUploadPercent(Math.round(completedBytes/totalBytes*100));
      }
      setFileUploadPercent(100);setFileUploadStage(`${completed} ${completed===1?'Datei':'Dateien'} bereit zur Vorschau und Veröffentlichung`);
      setFileUploadDone(true);
      if(failedPreviews)setNotice('Upload gespeichert. Fehlende Vorschaubilder: '+failedPreviews+'.');
      else setSuccess('Upload abgeschlossen. Die Dateien bleiben Entwürfe, bis du sie veröffentlichst.');
      await loadWorkspaceData(activeWorkspaceId);
    } catch(error) {
      const message=error instanceof Error ? error.message : 'Upload fehlgeschlagen.';
      setNotice(`${stage}: ${message}${completed ? ` ${completed} Datei(en) wurden bereits gespeichert.` : ''}`);
      setFileTransferring(false);
      setFileUploadStage('Upload unterbrochen');
      if(completed){
        setFileDraft(current=>({...current,files:current.files.slice(completed)}));
        setFileUploadBytes(0);setFileUploadPercent(0);
        await loadWorkspaceData(activeWorkspaceId);
      }
    } finally {setFileUploading(false);}
  }

  async function uploadFilePreview(file:PortalFile, image:File) {
    if(filePreviewUploadBusy) return;
    setFilePreviewUploadBusy(true);setFilePreviewUploadId(file.id);
    try {
      const bitmap=await createImageBitmap(image);
      const canvas=document.createElement('canvas');
      canvas.width=Math.min(960,bitmap.width);
      canvas.height=Math.max(1,Math.round(canvas.width*bitmap.height/bitmap.width));
      canvas.getContext('2d')?.drawImage(bitmap,0,0,canvas.width,canvas.height);
      bitmap.close();
      const optimized=await new Promise<Blob|null>((resolve)=>canvas.toBlob(resolve,'image/webp',0.7));
      if(!optimized)throw new Error('Bild konnte nicht verarbeitet werden. Bitte JPG oder PNG wählen.');
      const body=new FormData();body.append('image',optimized,'cover.webp');
      const response=await fetch(`/api/hive/files/${file.id}/preview`,{method:'POST',body});
      if(!response.ok){const result=await response.json();throw new Error(result.error || 'Cover konnte nicht hochgeladen werden.');}
      setSuccess('Vorschaubild gespeichert.');
      if(activeWorkspaceId)await loadWorkspaceData(activeWorkspaceId);
    } catch(error){setNotice(error instanceof Error ? error.message : 'Cover konnte nicht gespeichert werden.');}
    finally {setFilePreviewUploadBusy(false);setFilePreviewUploadId('');}
  }

  async function downloadPortalFile(file: PortalFile) {
    try {
      const data = await requestJson<{ signedUrl:string }>(`/api/hive/files/${file.id}`);
      window.open(data.signedUrl, '_blank', 'noopener,noreferrer');
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Download fehlgeschlagen.');
    }
  }

  async function togglePortalFile(file: PortalFile, notifyCustomer = false) {
    if (!activeWorkspaceId || fileActionBusy) return;
    setFileActionBusy(true);
    try {
      const result = await requestJson<{ notification?:{ emailSent:number; recipients:number; failed:number; error?:string } }>(`/api/hive/files/${file.id}`, {
        method:'PATCH',
        body:JSON.stringify({
          workspaceId:activeWorkspaceId,
          published:!file.published_at,
          notifyCustomer,
        }),
      });
      setPublishFile(null);
      if (file.published_at) setSuccess('Datei aus dem Portal genommen.');
      else if (!notifyCustomer) setSuccess('Datei veröffentlicht. Keine E-Mail versendet.');
      else if (result.notification?.error) setNotice(`Datei veröffentlicht, aber E-Mail nicht versendet: ${result.notification.error}`);
      else if (!result.notification?.recipients) setNotice('Datei veröffentlicht. Für dieses Kundenportal gibt es noch keine aktiven E-Mail-Empfänger.');
      else if(result.notification.failed||result.notification.emailSent<result.notification.recipients)setNotice(`Datei veröffentlicht. Benachrichtigt: ${result.notification.emailSent} von ${result.notification.recipients}.`);
      else setSuccess(`Datei veröffentlicht. Benachrichtigung an ${result.notification.emailSent} Empfänger versendet.`);
      await loadWorkspaceData(activeWorkspaceId);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Datei konnte nicht aktualisiert werden.');
    } finally { setFileActionBusy(false); }
  }

  async function publishProjectFiles() {
    if(!activeWorkspaceId || !publishBatch?.length || fileActionBusy)return;
    setFileActionBusy(true);
    try {
      const result=await requestJson<{published:number;notification?:{emailSent:number;recipients:number;error?:string}}>('/api/hive/files/publish-batch',{
        method:'POST',body:JSON.stringify({workspaceId:activeWorkspaceId,fileIds:publishBatch.map((file)=>file.id),notifyCustomer:notifyOnPublish}),
      });
      setPublishBatch(null);
      if(!notifyOnPublish)setSuccess(`${result.published} Dateien veröffentlicht. Keine E-Mail versendet.`);
      else if(result.notification?.error)setNotice(`${result.published} Dateien veröffentlicht, aber E-Mail nicht versendet: ${result.notification.error}`);
      else if(!result.notification?.recipients)setNotice(`${result.published} Dateien veröffentlicht. Keine aktiven E-Mail-Empfänger.`);
      else if(result.notification.emailSent<result.notification.recipients)setNotice(`Dateien veröffentlicht. Benachrichtigt: ${result.notification.emailSent} von ${result.notification.recipients}.`);
      else setSuccess(`${result.published} Dateien veröffentlicht. Eine Benachrichtigung an ${result.notification.emailSent} Empfänger versendet.`);
      await loadWorkspaceData(activeWorkspaceId);
    } catch(error){setNotice(error instanceof Error ? error.message : 'Dateien konnten nicht veröffentlicht werden.');}
    finally{setFileActionBusy(false);}
  }

  async function saveFileEdit(event: FormEvent) {
    event.preventDefault();
    if (!activeWorkspaceId || !fileEdit || fileActionBusy) return;
    setFileActionBusy(true);
    try {
      await requestJson(`/api/hive/files/${fileEdit.id}`, { method:'PATCH', body:JSON.stringify({ workspaceId:activeWorkspaceId, title:fileEditTitle, filename:fileEditName, downloadEnabled:fileEditDownload }) });
      setFileEdit(null);
      setSuccess('Dateiname und Titel gespeichert.');
      await loadWorkspaceData(activeWorkspaceId);
    } catch(error) { setNotice(error instanceof Error ? error.message : 'Datei konnte nicht umbenannt werden.'); }
    finally { setFileActionBusy(false); }
  }

  async function deletePortalFile(file: PortalFile) {
    if (!activeWorkspaceId || !confirm(`${file.title} in den Papierkorb verschieben?`)) return;
    try {
      await requestJson(`/api/hive/files/${file.id}`, { method:'DELETE' });
      setSuccess('Datei im Papierkorb.');
      await loadWorkspaceData(activeWorkspaceId);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Datei konnte nicht gelöscht werden.');
    }
  }

  async function saveEmailTemplate(template: EmailTemplateRow) {
    if (!activeWorkspaceId) return;
    try {
      await requestJson('/api/hive/email-templates', {
        method:'PUT',
        body:JSON.stringify({
          workspaceId:activeWorkspaceId,
          templateKey:template.template_key,
          subjectTemplate:template.subject_template,
          textTemplate:template.text_template,
        }),
      });
      setSuccess('E-Mail-Vorlage gespeichert.');
      await loadWorkspaceData(activeWorkspaceId);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'E-Mail-Vorlage konnte nicht gespeichert werden.');
    }
  }

  async function uploadBusinessLogo(file: File | null) {
    if (!file || !activeWorkspaceId || !settings) return;
    if (!['image/png','image/jpeg','image/webp'].includes(file.type)) {
      setNotice('Logo muss PNG, JPG oder WebP sein.');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setNotice('Logo darf maximal 5 MB gross sein.');
      return;
    }
    try {
      const prepared=await requestJson<{bucket:string;storagePath:string;token:string}>('/api/hive/branding/logo',{
        method:'POST',
        body:JSON.stringify({
          action:'prepare_upload',
          workspaceId:activeWorkspaceId,
          mimeType:file.type,
          bytes:file.size,
        }),
      });
      const supabase=createPublicSupabaseBrowserClient();
      const {error:uploadError}=await supabase.storage
        .from(prepared.bucket)
        .uploadToSignedUrl(prepared.storagePath,prepared.token,file);
      if(uploadError) throw uploadError;

      const completed=await requestJson<{logoUrl:string}>('/api/hive/branding/logo',{
        method:'POST',
        body:JSON.stringify({
          action:'complete_upload',
          workspaceId:activeWorkspaceId,
          storagePath:prepared.storagePath,
        }),
      });
      setSettings({...settings,logo_url:completed.logoUrl});
      setSuccess('Business-Logo hochgeladen.');
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Logo konnte nicht hochgeladen werden.');
    }
  }

  async function saveSettings(event: FormEvent) {
    event.preventDefault();
    if (!activeWorkspaceId || !settings) return;
    try {
      const data = await requestJson<{ settings: Settings }>('/api/hive/settings', {
        method: 'PATCH',
        body: JSON.stringify({
          workspaceId: activeWorkspaceId,
          businessName: settings.business_name,
          legalName: settings.legal_name,
          contactName: settings.contact_name,
          email: settings.email,
          phone: settings.phone,
          websiteUrl: settings.website_url,
          addressLine1: settings.address_line1,
          postalCode: settings.postal_code,
          city: settings.city,
          country: settings.country,
          logoUrl: settings.logo_url,
          primaryColor: settings.primary_color,
          secondaryColor: settings.secondary_color,
          accentColor: settings.accent_color,
          invoiceSenderName: settings.invoice_sender_name,
          iban: settings.iban,
          bankName: settings.bank_name,
          accountHolder: settings.account_holder,
          uidNumber: settings.uid_number,
          vatNumber: settings.vat_number,
          vatEnabled: settings.vat_enabled,
          defaultTaxRate: Number(settings.default_tax_rate),
          defaultDueDays: Number(settings.default_due_days),
          currency: settings.currency,
          invoicePrefix: settings.invoice_prefix,
          invoiceRemindersEnabled:settings.invoice_reminders_enabled,
          invoiceReminderDays:Number(settings.invoice_reminder_days),
        }),
      });
      setSettings(data.settings);
      setWorkspaces((current) => current.map((workspace) =>
        workspace.id === activeWorkspaceId
          ? { ...workspace, name:data.settings.business_name }
          : workspace
      ));
      setSuccess('Business-Einstellungen gespeichert.');
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Einstellungen konnten nicht gespeichert werden.');
    }
  }

  async function archiveBusiness() {
    if (!activeWorkspaceId || !activeWorkspace) return;
    if (!activeWorkspace.slug.startsWith('hive-dev-')) {
      setNotice('Live-Workspaces können in der Preview nicht archiviert werden.');
      return;
    }
    if (!confirm(`${businessName} wirklich archivieren? Die Daten bleiben erhalten, der Workspace verschwindet aber aus dem aktiven Switcher.`)) return;
    try {
      await requestJson(`/api/hive/workspaces/${activeWorkspaceId}`, { method:'DELETE' });
      const remaining=workspaces.filter((workspace) => workspace.id !== activeWorkspaceId);
      setWorkspaces(remaining);
      setActiveWorkspaceId(remaining[0]?.id || '');
      setTab('overview');
      setSuccess('Business archiviert.');
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Business konnte nicht archiviert werden.');
    }
  }

  async function openCustomerWorkspace(customer:Customer) {
    const ticket=++detailsRequest.current;
    if (!activeWorkspaceId) return;
    try {
      const data=await requestJson<CustomerWorkspaceData>(
        `/api/hive/customers/${customer.id}/workspace?workspace=${encodeURIComponent(activeWorkspaceId)}`,
      );
      if(currentWorkspace.current!==activeWorkspaceId||ticket!==detailsRequest.current)return;
      setCustomerWorkspace(data);
      setCustomerSection('contact');
      setCustomerWorkspaceOpen(true);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Kunden-Workspace konnte nicht geladen werden.');
    }
  }

  const openCustomer = (customer?: Customer) => {
    setCustomerDraft(customer ? {
      id: customer.id, company: customer.company || '', contactName: customer.contact_name || '',
      email: customer.email || '', phone: customer.phone || '', addressLine1: customer.address_line1 || '',
      postalCode: customer.postal_code || '', city: customer.city || '', country: customer.country || 'Schweiz',
      notes: customer.notes || '',
    } : {
      id: '', company: '', contactName: '', email: '', phone: '', addressLine1: '',
      postalCode: '', city: '', country: 'Schweiz', notes: '',
    });
    setCustomerOpen(true);
  };

  const changingProjects=useRef(new Set<string>());
  async function updateProjectStatus(project:Project,status:Project['status']) {
    if (!activeWorkspaceId || project.status===status || changingProjects.current.has(project.id)) return;
    changingProjects.current.add(project.id);
    const previous=project.status;
    setProjects((current)=>current.map((item)=>item.id===project.id?{...item,status}:item));
    try {
      const data=await requestJson<{project:Project}>(`/api/hive/projects/${project.id}`,{
        method:'PATCH',
        body:JSON.stringify({workspaceId:activeWorkspaceId,status}),
      });
      setProjects((current)=>current.map((item)=>item.id===project.id?{...item,status:data.project.status}:item));
      if(currentWorkspace.current!==activeWorkspaceId)return;
      setSuccess(`${project.title}: ${stateLabel[status] || status}.`);
    } catch (error) {
      setProjects((current)=>current.map((item)=>item.id===project.id?{...item,status:previous}:item));
      setNotice(error instanceof Error ? error.message : 'Projektstatus konnte nicht geändert werden.');
    } finally { changingProjects.current.delete(project.id); }
  }

  const openProject = async (project?: Project) => {
    if (project) {
      setProjectDraft({
        id: project.id, customerId: project.customer_id, departmentId:project.department_id, title: project.title,
        description: project.description || '', status: project.status,
        budget: project.budget_rappen / 100, startDate: project.start_date || '', dueDate: project.due_date || '',
      });
      setProjectOpen(true);
      return;
    }
    const customerId=portalCustomerId||customers[0]?.id || '';
    const items=await loadScopeDepartments(customerId);
    if(!items)return;
    setProjectDraft({
      id:'', customerId, departmentId:preferredDepartmentId(items), title:'', description:'', status:'planning',
      budget:0, startDate:'', dueDate:'',
    });
    setProjectOpen(true);
  };

  if (backendError && !workspaces.length) {
    return <main className="auth-shell" style={{ gridTemplateColumns: '1fr' }}>
      <section className="auth-panel">
        <div className="auth-setup">
          <span>HIVE BACKEND</span>
          <h2>Verbindung fehlgeschlagen</h2>
          <p>{backendError}</p>
          <p>Bitte melde dich erneut an oder versuche es in einem Moment nochmals.</p>
          <div style={{ display: 'flex', gap: 10, marginTop: 18 }}>
            <a href="/login">Zum Login</a>
            <button className="hsv-outline" onClick={() => window.location.reload()}><RefreshCw size={14}/> Erneut prüfen</button>
          </div>
        </div>
      </section>
    </main>;
  }

  const nav = [
    ['businesses', 'Businesses', Building2] as const,
    ['overview', 'Übersicht', LayoutDashboard] as const,
    ['customers', 'Kunden', Users] as const,
    ['projects', 'Projekte', BriefcaseBusiness] as const,
    ...(showWebsite ? [['website', 'Website', ChartNoAxesCombined] as const] : []),
    ...(canViewFinance ? [
      ['invoices', 'Rechnungen', CreditCard] as const,
      ['offers', 'Offerten', FileText] as const,
      ['catalog', 'Leistungen', Package] as const,
    ] : []),
    ...(canAdmin ? [['emails', 'E-Mail', Mail] as const] : []),
    ['portal', 'Kundenportale', ShieldCheck] as const,
    ['activity', 'Aktivität', RefreshCw] as const,
    ...(canAdmin ? [['team', 'Team', Users] as const, ['branding', 'Einstellungen', Settings2] as const] : []),
    ...(canAdmin ? [['trash', 'Papierkorb', Trash2] as const] : []),
  ];

  const matchesList = (...values:unknown[]) => values.filter(Boolean).join(' ').toLocaleLowerCase('de-CH').includes(listQuery.toLocaleLowerCase('de-CH').trim());
  const visibleCustomers = customers.filter(c => matchesList(customerName(c), c.contact_name, c.email, c.phone, c.address_line1, c.postal_code, c.city, c.country, c.notes));
  const visibleProjects = projects.filter(p => matchesList(p.title,relatedName(p.customers)) && (listStatus === 'all' || p.status === listStatus));
  const currency=settings?.currency||'CHF';
  const visibleInvoices = invoices.filter(i => {
    if(!matchesList(i.invoice_number,relatedName(i.customers),money(i.total_rappen,i.currency),i.total_rappen/100)) return false;
    if(listStatus==='open')return i.currency===currency&&['sent','overdue'].includes(i.status);
    if(listStatus==='month')return i.currency===currency&&i.status==='paid'&&i.paid_at&&today(i.paid_at).slice(0,7)===day.slice(0,7)&&today(i.paid_at)<=day;
    return listStatus==='all'||invoiceState(i,day)===listStatus;
  });
  const visibleOffers = offers.filter(o => matchesList(o.title,o.offer_number,relatedName(o.customers),o.total_rappen/100) && (listStatus === 'all' || offerState(o,day) === listStatus));
  const portalDirectory = customers.map((customer) => ({
    customer,
    customerProjects: projects.filter((project) => project.customer_id === customer.id),
    customerFiles: portal.files.filter((file) => file.customer_id === customer.id),
    hasAccess: portal.memberships.some((member) => member.customer_id === customer.id && member.status === 'active'),
  })).sort((a,b) => customerName(a.customer).localeCompare(customerName(b.customer),'de-CH'));
  const portalSearch = portalQuery.trim().toLocaleLowerCase('de-CH');
  const visiblePortalDirectory = portalDirectory.filter(({customer,customerProjects,hasAccess}) =>
    (portalAccessFilter === 'all' || (portalAccessFilter === 'active' ? hasAccess : !hasAccess)) &&
    (!portalSearch || [customerName(customer),customer.contact_name,customer.email,...customerProjects.map((project)=>project.title)]
      .filter(Boolean).join(' ').toLocaleLowerCase('de-CH').includes(portalSearch)));
  const visibleCount=tab==='projects'?visibleProjects.length:tab==='invoices'?visibleInvoices.length:visibleOffers.length;
  const totalCount=tab==='projects'?projects.length:tab==='invoices'?invoices.length:offers.length;
  const batchDrafts=portalProjectId?portal.files.filter(f=>f.customer_id===portalCustomerId&&f.project_id===portalProjectId&&!f.published_at):[];
  const listTabs = ['customers','projects','invoices','offers'].includes(tab);
  const headingCopy:Partial<Record<Tab,string>> = {businesses:'Alle deine Businesses, getrennt geführt und gemeinsam im Blick.',website:'Besuche, Filme und Anfragen im Überblick.',overview:'Dein Studio auf einen Blick.',customers:'Kontakte, Beziehungen und die gemeinsame Arbeit.',projects:'Von der ersten Idee bis zur letzten Abgabe.',invoices:'Rechnungen, Fälligkeiten und Zahlungseingänge.',offers:'Aus Anfragen werden konkrete Aufträge.',catalog:'Deine Leistungen und Preise an einem Ort.',portal:'Dokumente und Freigaben für deine Kunden.',activity:'Was sich in deinem Workspace verändert hat.'};


  return <div className="hsv hive-system-app hive-flow-app" data-view={tab} data-sidebar={sidebarCollapsed?'collapsed':'open'} style={{ '--business-accent': accent } as React.CSSProperties}>
    <header className="hsv-top">
      <button className="hive-sidebar-toggle" aria-label={sidebarCollapsed?'Seitenleiste öffnen':'Seitenleiste einklappen'} aria-expanded={!sidebarCollapsed} onClick={()=>setSidebarCollapsed(value=>!value)}><PanelLeft size={20}/></button>
      <button className="hive-mobile-menu-toggle" aria-label="Menü öffnen" aria-expanded={mobileMenuOpen} onClick={()=>setMobileMenuOpen(true)}><Menu size={21}/></button>
      <div className="hsv-identity"><span className="hive-header-title">Hive</span><select aria-label="Business auswählen" value={activeWorkspaceId} onChange={event=>switchWorkspace(event.target.value,tab==='businesses'?'businesses':tab)}>{workspaces.map(workspace=><option key={workspace.id} value={workspace.id}>{workspaceLabel(workspace)}</option>)}</select></div>
      <div className="hive-header-actions"><button className="hive-mobile-search" aria-label="Workspace durchsuchen" onClick={()=>setSearchOpen(true)}><Search size={20}/></button>{activeWorkspaceId && <StudioNotifications key={activeWorkspaceId} workspaceId={activeWorkspaceId} canViewFinance={canViewFinance} onNavigate={view=>{ if(view==='branding') setSettingsMobileView('data'); setTab(view); }}/>}<ThemeToggle/><button className="hive-header-new" aria-label="Neu erstellen" onClick={()=>setQuickCreateOpen(true)}><SquarePen size={20}/></button></div>
    </header>

    <div className="hsv-layout">
      <WorkspaceNavigation items={nav} active={tab} onSelect={setTab} customerCount={customers.length} onCreate={()=>setQuickCreateOpen(true)} onSearch={()=>setSearchOpen(true)} onInstall={()=>setInstallOpen(true)} canCreateBusiness={canCreateBusiness} onNewBusiness={()=>{setBusinessDraft({name:'',invoicePrefix:'HIVE'});setBusinessOpen(true);}} onCollapse={()=>setSidebarCollapsed(true)} recentProjects={projects.slice(0,3)} onProject={openProjectPortal} businessName={businessName}/>

      <main className="hsv-main">
        <div className="hive-breadcrumb"><span>{tab === 'businesses' ? 'Hive' : businessName.replace(/^Hive Dev · /,'')}</span><span>/</span><strong>{nav.find(([id])=>id===tab)?.[1]}</strong><time>{new Intl.DateTimeFormat('de-CH',{weekday:'short',day:'2-digit',month:'long',year:'numeric'}).format(new Date())}</time></div>
        {!(tab==='portal'&&portalCustomerId&&!invalidPortal&&!secondaryIssues.portal)&&<div className="hsv-heading" key={tab}>
          <div className="hive-document-heading"><h1>{nav.find(([id]) => id === tab)?.[1]}</h1><p>{busy ? 'Daten werden geladen …' : (headingCopy[tab] || 'Alles Wichtige an einem Ort.')}</p></div>
          <div className="hive-heading-actions">

            {tab === 'customers' && <button className="hsv-primary" onClick={()=>openCustomer()}><Plus size={17}/> Kunde hinzufügen</button>}
            {tab === 'projects' && <button className="hsv-primary" disabled={!customers.length} onClick={()=>void openProject()}><Plus size={17}/> Projekt erstellen</button>}
            {tab === 'invoices' && <button className="hsv-primary" disabled={!customers.length} onClick={openNewInvoice}><Plus size={17}/> Rechnung erstellen</button>}
            {tab === 'offers' && <button className="hsv-primary" disabled={!customers.length} onClick={openNewOffer}><Plus size={17}/> Offerte erstellen</button>}
          </div>
        </div>}
        {canViewFinance&&(tab==='invoices'||tab==='offers'||tab==='catalog')&&<nav aria-label="Finanzbereiche" className="studio-finance-nav">
          {(['invoices','offers','catalog'] as const).map(view=><button key={view} aria-current={tab===view?'page':undefined} onClick={()=>setTab(view)}>{nav.find(([id])=>id===view)?.[1]}</button>)}
        </nav>}
        {listTabs && tab !== 'customers' && <div className="hive-list-tools"><label><Search size={15}/><input aria-label="Liste durchsuchen" placeholder="Suchen nach Name, Kunde oder Nummer …" value={listQuery} onChange={e=>setListQuery(e.target.value)}/>{listQuery&&<button aria-label="Suche leeren" onClick={()=>setListQuery('')}><X size={13}/></button>}</label><div className="hive-status-pill"><select aria-label="Status filtern" value={listStatus} onChange={e=>setListStatus(e.target.value)}><option value="all">Alle Status</option>{tab==='invoices'&&<><option value="open">Alle offenen · {currency}</option><option value="month">Eingänge im Monat · {currency}</option></>}{(tab==='projects'?['planning','active','on_hold','completed']:tab==='invoices'?['draft','sent','overdue','paid','cancelled']:['draft','sent','accepted','withdrawn','expired']).map(value=><option value={value} key={value}>{stateLabel[value]}</option>)}</select><ChevronDown size={15} aria-hidden="true"/></div><span>{visibleCount===totalCount?visibleCount+(totalCount===1?' Eintrag':' Einträge'):visibleCount+' von '+totalCount}</span></div>}

        {!busy && !workspaces.length ? <div className="hsv-empty"><Building2 size={24}/><strong>Noch kein Business verfügbar.</strong><p>Nimm eine Einladung in deinem Konto an.</p>{canCreateBusiness&&<button className="hsv-outline" onClick={()=>setBusinessOpen(true)}>Business erstellen</button>}</div> : backendError ? <div className="hsv-empty" role="alert"><strong>Workspace konnte nicht geladen werden.</strong><p>{backendError}</p><button className="hsv-outline" onClick={() => void loadWorkspaceData(activeWorkspaceId)}>Erneut versuchen</button></div> : !activeWorkspaceId || loadedWorkspaceId !== activeWorkspaceId ? <div className="hive-loading-state" role="status" aria-label="Business wird geladen">
          <div className="hive-loading-line hive-loading-title"/>
          <div className="hive-loading-line hive-loading-copy"/>
          <div className="hive-loading-cards">{[0,1,2,3].map((item)=><span key={item}/>)}</div>
          <div className="hive-loading-panel"><span/><span/><span/></div>
        </div> : <>
        {Object.keys(secondaryIssues).length > 0 && <aside className="hive-module-notice" role="status"><div><strong>Ein Zusatzmodul ist gerade nicht erreichbar.</strong><p>Kunden, Projekte und Finanzen bleiben verfügbar. Betroffen: {Object.keys(secondaryIssues).map(key=>({emails:'E-Mail',portal:'Portal',activity:'Aktivität'}[key])).join(', ')}.</p></div><button type="button" onClick={()=>void loadWorkspaceData(activeWorkspaceId)}>Verbindung erneut prüfen</button></aside>}
        {secondaryPending && ['emails','portal','activity'].includes(tab) && <div className="hsv-empty" role="status">Modul wird geladen …</div>}
        {secondaryIssues[tab] && <div className="hsv-empty" role="alert"><strong>Dieses Modul ist vorübergehend nicht verfügbar.</strong><p>{secondaryIssues[tab]}</p><button className="hsv-outline" onClick={()=>void loadWorkspaceData(activeWorkspaceId)}>Erneut versuchen</button></div>}
        {tab === 'businesses' && <BusinessesOverview
          items={businessesOverview}
          busy={businessesOverviewBusy}
          error={businessesOverviewError}
          onRefresh={()=>void loadBusinessesOverview()}
          onOpen={(workspaceId)=>switchWorkspace(workspaceId,'overview')}
        />}

        {tab === 'website' && showWebsite && <WebsiteDashboard />}
        {tab === 'overview' && <WorkspaceOverview invoices={invoices} projects={projects} customerCount={customers.length} offers={offers} currency={settings?.currency || 'CHF'} activity={activityFeed} canViewFinance={canViewFinance} day={day} onNavigate={setTab} onProject={openProjectPortal}
          onCreateProject={()=>void openProject()} onDocument={openDocument} onCreateInvoice={openNewInvoice}
          onCreateOffer={openNewOffer} onCreateCustomer={()=>openCustomer()} onUpload={startUpload}
          activityState={secondaryPending?'pending':secondaryIssues.activity?'error':'ready'}/>}

        {tab === 'customers' && <CustomerDirectory customers={visibleCustomers} total={customers.length} query={listQuery} onQuery={setListQuery} onCreate={()=>openCustomer()} onOpen={customer=>openPortalScope(customer.id)} onDetails={customer=>void openCustomerWorkspace(customer)} onEdit={openCustomer} onDepartments={customer=>void openDepartments(customer)} onDelete={customer=>void deleteCustomer(customer)}/>}

        {tab === 'trash' && <section className="hive-trash"><div className="hsv-rowtop"><div><strong>Papierkorb</strong><p>Gelöschte Kunden, Projekte, Rechnungen, Offerten und Dateien bleiben 90 Tage wiederherstellbar.</p></div><button className="hsv-outline" onClick={()=>void loadTrash(activeWorkspaceId)} disabled={trashBusy}><RefreshCw size={15}/> Aktualisieren</button></div><div className="hsv-table">{trashItems.map(item=><div key={`${item.kind}:${item.id}`}><span className="hsv-letter"><Trash2 size={16}/></span><span className="hsv-grow"><strong>{item.label}</strong><small>{{customer:'Kunde',project:'Projekt',invoice:'Rechnung',offer:'Offerte',file:'Datei'}[item.kind]} · gelöscht am {new Date(item.deletedAt).toLocaleDateString('de-CH')} · bis {new Date(new Date(item.deletedAt).getTime()+90*86400000).toLocaleDateString('de-CH')}</small></span><div className="hive-record-actions"><button onClick={()=>void trashAction(item,'restore')}>Wiederherstellen</button><button onClick={()=>void trashAction(item,'purge')}><Trash2 size={15}/> Endgültig löschen</button></div></div>)}{!trashItems.length&&<div className="hive-no-results"><Trash2 size={18}/><span>{trashBusy?'Papierkorb wird geladen …':'Papierkorb ist leer.'}</span></div>}</div></section>}

        {tab === 'projects' && <>
          <div className="hsv-rowtop studio-switch">
            <div className="hive-row-actions">
              <WorkspaceViewSwitch value={projectView} onChange={setProjectView}/>

            </div>
          </div>
          {projectView === 'board' ? <ProjectBoard
            projects={visibleProjects}
            onStatus={(project,status)=>void updateProjectStatus(project as Project,status)}
            onOpen={openProjectPortal}
            onEdit={(project)=>void openProject(project as Project)}
          /> : projectView === 'calendar' ? <ProjectCalendar
            projects={visibleProjects}
            onOpen={openProjectPortal}
          /> : <div className="hsv-table studio-list">{visibleProjects.length>0 && <header className="studio-head" aria-hidden="true"><span>Projekt / Kunde</span><span>Status</span><span>Fällig</span><span>Budget</span><span>Aktionen</span></header>}{visibleProjects.map((project) => <div key={project.id}>
            <div className="studio-person"><span className="hsv-letter"><BriefcaseBusiness size={16}/></span>
            <span className="hsv-grow"><strong>{project.title}</strong><small>{relatedName(project.customers)}</small></span></div>
            <span className="hive-status" data-state={project.status}>{stateLabel[project.status] || project.status}</span><span className="hive-table-date" data-urgent={!!project.due_date&&project.due_date<day&&['active','planning'].includes(project.status)}>{shortDate(project.due_date||'')}</span><strong className="hive-table-amount">{money(project.budget_rappen,currency)}</strong>
            <div className="hive-record-actions">
            <button onClick={() => openProjectPortal(project.id)}>Öffnen <ArrowUpRight size={14}/></button>
              <RecordMenu label={project.title}>
                <Action onSelect={() => void loadProjectWorkspace(project.id)}>Ablauf</Action>
                <Action aria-label={`Projekt ${project.title} bearbeiten`} onSelect={() => void openProject(project)}><Pencil size={15}/> Bearbeiten</Action>
                <Divider/>
                <Action variant="destructive" aria-label="Projekt löschen" onSelect={() => void deleteProject(project)}><Trash2 size={16}/> Löschen</Action>
              </RecordMenu>
            </div>
          </div>)}{!visibleProjects.length && <div className="hive-no-results"><Search size={17}/><span>Keine passenden Einträge.</span><small>{listQuery || listStatus !== 'all' ? 'Passe die Suche oder den Statusfilter an.' : 'Neue Einträge erscheinen hier.'}</small></div>}</div>}
        </>}

        {tab === 'invoices' && <>
          <div className="hsv-table studio-list">{!!visibleInvoices.length&&<header className="studio-head" aria-hidden="true"><span>Rechnung / Kunde</span><span>Status</span><span>Fällig</span><span>Betrag</span><span>Aktionen</span></header>}{visibleInvoices.map((invoice) => <div key={invoice.id}>
            <div className="studio-person"><span className="hsv-letter"><CreditCard size={16}/></span>
            <span className="hsv-grow"><strong>{invoice.number_finalized ? invoice.invoice_number : 'Entwurf'}</strong><small>{relatedName(invoice.customers)}</small></span></div><span className={`hive-status status-${invoiceState(invoice,day)}`} data-state={invoiceState(invoice,day)}>{stateLabel[invoiceState(invoice,day)] || invoice.status}</span><span className="hive-table-date">{shortDate(invoice.due_date)}</span>
            <strong className="hive-table-amount">{money(invoice.total_rappen, invoice.currency)}</strong>
            <div className="hive-record-actions">
            <button type="button" onClick={()=>openDocument('invoice',invoice.id)}>{invoice.status==='draft'&&!invoice.is_legacy&&!invoice.number_finalized?'Bearbeiten':'Verlauf'}</button>
              <RecordMenu label={invoice.number_finalized?invoice.invoice_number:'Entwurf'}>
                {invoice.status==='draft' && <Action onSelect={() => void openInvoiceHistory(invoice)}><Clock3 size={14}/> Verlauf</Action>}
                <Action onSelect={() => void duplicateInvoice(invoice)}>Duplizieren</Action>
                {invoice.number_finalized && <Action onSelect={() => void invoiceAction(invoice, 'download')}>PDF</Action>}
                {emailEnabled && !invoice.is_legacy && invoice.number_finalized && ['draft','sent','overdue'].includes(invoice.status) && <Action aria-label="Rechnung per E-Mail senden" disabled={invoiceSendBusyIds.has(invoice.id) || Boolean(sendPreparing)} aria-busy={invoiceSendBusyIds.has(invoice.id) || sendPreparing === `invoice:${invoice.id}`} onSelect={() => void prepareDocumentEmailSend('invoice', invoice)}>{invoiceSendBusyIds.has(invoice.id) ? 'Wird gesendet …' : sendPreparing === `invoice:${invoice.id}` ? 'Prüfe Empfänger …' : 'Per E-Mail senden'}</Action>}
                {invoice.status === 'draft' && !invoice.is_legacy && !invoice.number_finalized && <Action onSelect={() => void invoiceAction(invoice, 'issue')}>Ausstellen</Action>}
                {!invoice.is_legacy && (invoice.status === 'sent' || invoice.status === 'overdue') && <Action onSelect={() => void invoiceAction(invoice, 'mark_paid')}>Als bezahlt markieren</Action>}
                {!invoice.is_legacy && invoice.number_finalized && invoice.status !== 'paid' && invoice.status !== 'cancelled' && <Action onSelect={() => void invoiceAction(invoice, 'cancel')}>Stornieren</Action>}
                <Divider/>
                <Action variant="destructive" aria-label="Rechnung löschen" onSelect={() => void deleteInvoice(invoice)}><Trash2 size={16}/> Löschen</Action>
              </RecordMenu>
            </div>
          </div>)}{!visibleInvoices.length && <div className="hive-no-results"><Search size={17}/><span>Keine passenden Einträge.</span><small>{listQuery || listStatus !== 'all' ? 'Passe die Suche oder den Statusfilter an.' : 'Neue Einträge erscheinen hier.'}</small></div>}</div>
          {!emailEnabled&&<p className="hsv-warning">Der E-Mail-Versand ist für dieses Business deaktiviert.</p>}
        </>}

        {tab === 'offers' && <>

          <div className="hsv-table studio-list">{visibleOffers.length>0 && <header className="studio-head" aria-hidden="true"><span>Offerte / Kunde</span><span>Status</span><span>Gültig bis</span><span>Betrag</span><span>Aktionen</span></header>}{visibleOffers.map((offer) => <div key={offer.id}>
            <div className="studio-person"><span className="hsv-letter"><FileText size={16}/></span>
            <span className="hsv-grow"><strong>{offer.offer_number} · {offer.title}</strong><small>{relatedName(offer.customers)}</small></span></div>
            <span className="hive-status" data-state={offerState(offer,day)}>{stateLabel[offerState(offer,day)] || offer.status}</span><span className="hive-table-date">{shortDate(offer.valid_until)}</span><strong className="hive-table-amount">{money(offer.total_rappen,currency)}</strong>
            <div className="hive-record-actions">
            <button type="button" onClick={()=>openDocument('offer',offer.id)}>{offer.status==='draft'?'Bearbeiten':'Verlauf'}</button>
              <RecordMenu label={offer.offer_number}>
                {offer.status==='draft' && <Action onSelect={() => void openOfferHistory(offer)}><Clock3 size={14}/> Verlauf</Action>}
                <Action onSelect={() => void duplicateOffer(offer)}>Duplizieren</Action>
                <Action onSelect={() => openOfferDocument(offer)}>Vorschau / PDF</Action>
                {offer.status === 'draft' && <Action onSelect={() => void offerAction(offer, 'share')}>Portal freigeben</Action>}
                {emailEnabled && offerState(offer,day)==='sent' && <Action aria-label="Offerte per E-Mail senden" disabled={offerSendBusyIds.has(offer.id) || Boolean(sendPreparing)} aria-busy={offerSendBusyIds.has(offer.id) || sendPreparing === `offer:${offer.id}`} onSelect={() => void prepareDocumentEmailSend('offer', offer)}>{offerSendBusyIds.has(offer.id) ? 'Wird gesendet …' : sendPreparing === `offer:${offer.id}` ? 'Prüfe Empfänger …' : 'Per E-Mail senden'}</Action>}
                {offer.status === 'sent' && <Action onSelect={() => void offerAction(offer, 'withdraw')}>Zurückziehen</Action>}
                {offer.status === 'accepted' && !convertedOfferIds.has(offer.id) && <Action onSelect={() => void convertOfferToInvoice(offer)}>Rechnung erstellen</Action>}
                {offer.status === 'accepted' && convertedOfferIds.has(offer.id) && <Action onSelect={()=>{const linked=invoices.find(i=>i.source_offer_id===offer.id);if(linked)openDocument('invoice',linked.id);}}>Rechnung öffnen</Action>}
                <Divider/>
                <Action variant="destructive" aria-label="Offerte löschen" onSelect={() => void offerAction(offer, 'delete')}><Trash2 size={16}/> Löschen</Action>
              </RecordMenu>
            </div>
          </div>)}{!visibleOffers.length && <div className="hive-no-results"><Search size={17}/><span>Keine passenden Einträge.</span><small>{listQuery || listStatus !== 'all' ? 'Passe die Suche oder den Statusfilter an.' : 'Neue Einträge erscheinen hier.'}</small></div>}</div>
        </>}

        {tab === 'catalog' && <>
          <div className="hsv-rowtop"><strong>{products.length} Leistungen</strong><button className="hsv-primary" onClick={() => openProduct()}><Plus size={15}/> Leistung erstellen</button></div>
          <div className="hsv-table">{products.map((product) => <div key={product.id}>
            <span className="hsv-letter"><Package size={16}/></span>
            <span className="hsv-grow"><strong>{product.name}</strong><small>{product.sku || 'Ohne SKU'} · {product.active ? 'aktiv' : 'inaktiv'} · {Number(product.tax_rate)}% Steuer</small></span>
            <strong>{money(product.unit_price_rappen)}</strong>
            <button onClick={() => openProduct(product)}>Bearbeiten</button>
            <button aria-label="Leistung löschen" onClick={() => void deleteProduct(product)}><Trash2 size={16}/></button>
          </div>)}</div>
        </>}

        {tab === 'emails' && !secondaryPending && !secondaryIssues['emails'] && <>
          <div className="hive-mobile-subtabs" role="tablist" aria-label="E-Mail-Bereiche">
            <button role="tab" aria-selected={emailMobileView==='templates'} onClick={() => setEmailMobileView('templates')}>Vorlagen</button>
            <button role="tab" aria-selected={emailMobileView==='history'} onClick={() => setEmailMobileView('history')}>Verlauf</button>
          </div>
          <section className="hive-email-mobile-section" data-mobile-active={emailMobileView==='templates'}>
          <div className="hsv-rowtop"><strong>E-Mail-Vorlagen</strong><button className="hsv-outline" onClick={() => activeWorkspaceId && void loadWorkspaceData(activeWorkspaceId)}><RefreshCw size={14}/> Aktualisieren</button></div>
          <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(280px,1fr))',gap:14,marginBottom:30}}>
            {emailTemplates.map((template,index) => <div className="hsv-branding" key={template.template_key} style={{margin:0}}>
              <span className="auth-kicker">{template.template_key.replaceAll('_',' ').toUpperCase()}</span>
              <label>Betreff<input value={template.subject_template} onChange={(e) => setEmailTemplates((current) => current.map((item,i) => i === index ? { ...item, subject_template:e.target.value } : item))}/></label>
              <label>Text<textarea rows={7} value={template.text_template} onChange={(e) => setEmailTemplates((current) => current.map((item,i) => i === index ? { ...item, text_template:e.target.value } : item))}/></label>
              <small>{'Variablen: {{first_name}}, {{company_name}}, {{owner_name}}, {{invoice_number}}, {{offer_number}}, {{amount}}, {{due_date}}, {{portal_link}}'}</small>
              <button className="hsv-primary" type="button" onClick={() => void saveEmailTemplate(template)}>Vorlage speichern <Check size={15}/></button>
            </div>)}
          </div>
          </section>
          <section className="hive-email-mobile-section" data-mobile-active={emailMobileView==='history'}>
          <div className="hsv-rowtop"><strong>{emails.length} Versandereignisse</strong></div>
          <div className="hsv-table">{emails.map((email) => <div key={email.id}>
            <span className="hsv-letter"><Mail size={16}/></span>
            <span className="hsv-grow"><strong>{email.subject}</strong><small>{email.template_key} · {email.status} · {new Date(email.created_at).toLocaleString('de-CH')}</small></span>
            <small>{email.recipient_email}</small>
          </div>)}</div>
          {!emailEnabled&&<p className="hsv-warning">Der E-Mail-Versand ist für dieses Business deaktiviert.</p>}
          </section>
        </>}

        {tab === 'portal' && !secondaryPending && !secondaryIssues['portal'] && <>
          {invalidPortal ? <div role="alert" className="hsv-empty">Dieser Link gehört zu einem anderen Business oder ist nicht mehr gültig. <button onClick={()=>openPortalScope()}>Alle Kundenportale</button></div> : !portalCustomerId ? <>
            <section className="hive-portal-directory" aria-label="Kundenportale">
              <div className="hive-portal-directory-top">
                <div><h2>Kunden <span>{customers.length}</span></h2><p>Wähle einen Kunden, um sein Portal und seine Projekte zu verwalten.</p></div>
                <label className="hive-portal-directory-search"><Search size={17} aria-hidden="true"/><input type="search" aria-label="Kundenportale durchsuchen" placeholder="Kunden oder Projekt suchen" value={portalQuery} onChange={(event)=>setPortalQuery(event.target.value)}/></label>
              </div>
              <div className="hive-portal-directory-filters" role="group" aria-label="Portalzugang filtern">
                <button type="button" className={portalAccessFilter==='all'?'is-active':''} aria-pressed={portalAccessFilter==='all'} onClick={()=>setPortalAccessFilter('all')}>Alle <span>{portalDirectory.length}</span></button>
                <button type="button" className={portalAccessFilter==='active'?'is-active':''} aria-pressed={portalAccessFilter==='active'} onClick={()=>setPortalAccessFilter('active')}>Freigegeben <span>{portalDirectory.filter((item)=>item.hasAccess).length}</span></button>
                <button type="button" className={portalAccessFilter==='inactive'?'is-active':''} aria-pressed={portalAccessFilter==='inactive'} onClick={()=>setPortalAccessFilter('inactive')}>Ohne Zugang <span>{portalDirectory.filter((item)=>!item.hasAccess).length}</span></button>
              </div>
              <div className="hive-portal-directory-table">
                <div className="hive-portal-directory-columns" aria-hidden="true"><span>KUNDE</span><span>PROJEKTE</span><span>DATEIEN</span><span>PORTAL</span><span/></div>
                {visiblePortalDirectory.map(({customer,customerProjects,customerFiles,hasAccess})=><button className="hive-portal-directory-row" key={customer.id} type="button" onClick={()=>openPortalScope(customer.id)} aria-label={`${customerName(customer)} öffnen`}>
                  <span className="hive-portal-directory-identity"><span className="hive-portal-directory-avatar">{customerName(customer).charAt(0).toUpperCase()}</span><span className="hive-portal-directory-name"><strong>{customerName(customer)}</strong><small>{customer.email || customer.contact_name || 'Keine E-Mail hinterlegt'}</small></span></span>
                  <span className="hive-portal-directory-count">{customerProjects.length} <small>{customerProjects.length===1?'Projekt':'Projekte'}</small></span>
                  <span className="hive-portal-directory-count">{customerFiles.length} <small>{customerFiles.length===1?'Datei':'Dateien'}</small></span>
                  <span className={`hive-portal-directory-status ${hasAccess?'is-live':''}`}><span/>{hasAccess?'Freigegeben':'Ohne Zugang'}</span>
                  <ArrowUpRight className="hive-portal-directory-arrow" size={17} aria-hidden="true"/>
                </button>)}
                {!visiblePortalDirectory.length && <div className="hive-portal-directory-empty">{customers.length ? 'Keine passenden Kunden gefunden.' : 'Noch keine Kunden. Erstelle zuerst eine Kundenkarte.'}</div>}
              </div>
            </section>
            {canAdmin && portal.requests.length>0 && <section className="hive-portal-requests-overview">
              <div className="hsv-rowtop"><strong>Kundenanfragen</strong></div>
              <div className="hsv-table">{portal.requests.length ? portal.requests.map((item)=><div key={item.id}>
                <span className="hsv-letter"><Mail size={16}/></span>
                <span className="hsv-grow"><strong>{item.company || item.contact_name}</strong><small>{item.email} · {item.status} · {item.message || 'Keine Nachricht'}</small></span>
                {item.status==='pending' && <><button onClick={()=>void portalAction({action:'request_update',requestId:item.id,status:'accepted'},'Anfrage akzeptiert.')}>Akzeptieren</button><button onClick={()=>void portalAction({action:'request_update',requestId:item.id,status:'declined'},'Anfrage abgelehnt.')}>Ablehnen</button></>}
              </div>) : <p className="hsv-empty">Keine Portal-Anfragen.</p>}</div>
            </section>}
          </> : customers.some((customer)=>customer.id===portalCustomerId) ? <>
            <nav className="hive-portal-breadcrumb" aria-label="Portalnavigation">
              <button type="button" onClick={()=>openPortalScope()}>Kundenportale</button><span>/</span>
              {portalProjectId ? <button type="button" onClick={()=>openPortalScope(portalCustomerId)}>{customerName(customers.find((customer)=>customer.id===portalCustomerId))}</button> : <strong>{customerName(customers.find((customer)=>customer.id===portalCustomerId))}</strong>}
              {portalProjectId && <><span>/</span><strong>{projects.find((project)=>project.id===portalProjectId && project.customer_id===portalCustomerId)?.title || 'Projekt'}</strong></>}
            </nav>
            <div className="hive-portal-customer-heading">
              <div><span className="auth-kicker">{portalProjectId ? 'PROJEKTPORTAL' : 'KUNDENBEREICH'}</span>
                <h2>{portalProjectId ? projects.find((project)=>project.id===portalProjectId && project.customer_id===portalCustomerId)?.title : customerName(customers.find((customer)=>customer.id===portalCustomerId))}</h2>
                <p>{portalProjectId ? 'Produktion, Dateien und Veröffentlichung dieses Projekts.' : 'Kontakt, Projekte, Dateien und Portalzugang an einem Ort.'}</p></div>
              <div className="hive-row-actions">
                {!portalProjectId && <button className="hsv-outline" onClick={()=>{const customer=customers.find((item)=>item.id===portalCustomerId);if(customer)void openCustomerWorkspace(customer);}}>Kundenakte</button>}
                {portalProjectId && <button className="hsv-outline" onClick={()=>void loadProjectWorkspace(portalProjectId)}>Projektablauf</button>}
                {canAdmin && <button className="hsv-outline" onClick={()=>void openPortalInvite(portalCustomerId)}>Zugang einladen</button>}
                <button className="hsv-primary" onClick={()=>void openPortalFile(portalCustomerId,portalProjectId)}><Plus size={15}/> Datei hochladen</button>
              </div>
            </div>
            {!portalProjectId && <div className="hive-portal-customer-summary">
              <div><span>KONTAKT</span><strong>{customers.find((customer)=>customer.id===portalCustomerId)?.contact_name || customerName(customers.find((customer)=>customer.id===portalCustomerId))}</strong><small>{customers.find((customer)=>customer.id===portalCustomerId)?.email || 'Keine E-Mail hinterlegt'}</small></div>
              <div><span>PROJEKTE</span><strong>{projects.filter((project)=>project.customer_id===portalCustomerId).length}</strong><small>Aufträge dieses Kunden</small></div>
              {canViewFinance&&<div><span>RECHNUNGEN</span><strong>{invoices.filter((invoice)=>invoice.customer_id===portalCustomerId && ['sent','overdue'].includes(invoice.status)).length}</strong><small>Offen oder überfällig</small></div>}
              <div><span>PORTAL</span><strong>{portal.memberships.some((member)=>member.customer_id===portalCustomerId && member.status==='active') ? 'Aktiv' : 'Nicht freigegeben'}</strong><small>{portal.files.filter((file)=>file.customer_id===portalCustomerId && Boolean(file.published_at)).length} Dateien veröffentlicht</small></div>
            </div>}
            {portalProjectId && <div className="hive-portal-project-summary">
              <span className="hive-status" data-state={projects.find((project)=>project.id===portalProjectId)?.status}>{stateLabel[projects.find((project)=>project.id===portalProjectId)?.status || ''] || 'Projekt'}</span>
              {projects.find(p=>p.id===portalProjectId)?.description&&<p>{projects.find(p=>p.id===portalProjectId)?.description}</p>}
              <small>{portal.files.filter((file)=>file.project_id===portalProjectId && !file.published_at).length} Entwürfe · {portal.files.filter((file)=>file.project_id===portalProjectId && Boolean(file.published_at)).length} veröffentlicht</small>
            </div>}
            {!portalProjectId && <section className="hive-portal-projects-section">
              <div className="hsv-rowtop"><strong>Projekte</strong><button type="button" className="hsv-outline" onClick={()=>void openProject()}>Projekt erstellen</button></div>
              <div className="hive-portal-project-grid">
                {projects.filter((project)=>project.customer_id===portalCustomerId).map((project)=><button type="button" key={project.id} onClick={()=>openPortalScope(portalCustomerId,project.id)}>
                  <span className="hsv-letter"><BriefcaseBusiness size={17}/></span><strong>{project.title}</strong>
                  <small>{stateLabel[project.status] || project.status} · {portal.files.filter((file)=>file.project_id===project.id).length} Dateien</small>
                  <span>Projekt öffnen <ArrowUpRight size={15}/></span>
                </button>)}
                {!projects.some((project)=>project.customer_id===portalCustomerId) && <p className="hsv-empty">Noch kein Projekt. Dateien können direkt beim Kunden abgelegt werden.</p>}
              </div>
            </section>}
            <nav className="studio-portal-tabs" aria-label="Kundenportal-Bereiche">
              <button aria-pressed={portalMobileView==='files'} onClick={()=>setPortalMobileView('files')}>Dateien</button>
              {canViewFinance&&<button aria-pressed={portalMobileView==='finance'} onClick={()=>setPortalMobileView('finance')}>Finanzen</button>}
              {canAdmin&&<button aria-pressed={portalMobileView==='access'} onClick={()=>setPortalMobileView('access')}>Zugänge</button>}
              {canAdmin&&portalProjectId&&<button aria-pressed={portalMobileView==='lightroom'} onClick={()=>setPortalMobileView('lightroom')}>Lightroom</button>}
              <button aria-pressed={portalMobileView==='activity'} onClick={()=>setPortalMobileView('activity')}>Verlauf</button>
            </nav>
            {portalMobileView==='access'&&canAdmin && <section className="hive-lightroom-panel hive-share-link-panel">
              <div className="hsv-rowtop"><div><strong>Kundenportal per Link freigeben</strong><p>Ein Klick erstellt einen Link zum Kundenportal. Jede Person mit dem Link kann ohne E-Mail und Login Projekte, veröffentlichte Dateien, Offerten und Rechnungen ansehen. Der Link läuft nach 90 Tagen ab und lässt sich jederzeit widerrufen.</p></div></div>
              {!portalProjectId&&shareDepartments.length>1&&<label>Abteilung<select disabled={shareBusy} value={shareDepartmentId} onChange={event=>setShareDepartmentId(event.target.value)}>{shareDepartments.map(item=><option key={item.id} value={item.id}>{item.name}</option>)}</select></label>}
              <p>{!shareDepartmentId?'Keine aktive Abteilung ausgewählt.':shareLoad==='loading'?'Zugang wird geprüft …':shareLoad==='error'?'Linkstatus konnte nicht geladen werden. Bitte aktualisiere die Seite.':shareStatus?.enabled&&new Date(shareStatus.expires_at)>new Date()?`Link aktiv bis ${new Date(shareStatus.expires_at).toLocaleDateString('de-CH')}.`:'Noch kein aktiver Link für diese Abteilung.'} {shareStatus?.enabled&&!shareUrl?'Erstelle einen neuen Link, um ihn erneut zu kopieren. Der bisherige wird dabei ungültig.':''}</p>
              {shareUrl&&<label>Dein Portallink<input readOnly value={shareUrl} onFocus={event=>event.currentTarget.select()} aria-label="Portallink"/></label>}
              <div className="hive-row-actions"><button className="hsv-primary" type="button" disabled={!shareDepartmentId||shareBusy||shareLoad!=='ready'} onClick={()=>void changePortalShare('issue')}>{shareBusy?'Wird erstellt …':shareStatus?.enabled?'Neuen Link erstellen & kopieren':'Link erstellen & kopieren'}</button>
                {shareUrl&&<button className="hsv-outline" type="button" onClick={()=>void navigator.clipboard.writeText(shareUrl).then(()=>setSuccess('Portallink kopiert.')).catch(()=>setNotice('Bitte den Link im Feld markieren und kopieren.'))}>Kopieren</button>}
                {shareStatus?.enabled&&<button className="hsv-outline" type="button" disabled={shareBusy} onClick={()=>void changePortalShare('revoke')}>Link widerrufen</button>}
              </div>
            </section>}
            {portalMobileView==='lightroom'&&portalProjectId && canAdmin && <section className="hive-lightroom-panel">
              <div className="hsv-rowtop"><div><strong>Lightroom (Cloud) · Album teilen</strong><p>Erstelle in Lightroom ein Album, aktiviere «Teilen & einladen» und erlaube Likes und Kommentare. Füge den Albumlink hier ein. Deine Kunden öffnen die originale Lightroom-Galerie direkt aus ihrem HEAV-Portal; ihre Likes erscheinen in Lightroom.</p></div></div>
              <label>Albumlink aus Lightroom<input type="url" placeholder="https://lightroom.adobe.com/shares/…" value={lightroomAlbumDraft} onChange={(event)=>setLightroomAlbumDraft(event.target.value)} /></label>
              <div className="hive-row-actions"><button className="hsv-primary" type="button" disabled={lightroomAlbumSaving} onClick={()=>void saveLightroomAlbum()}>{lightroomAlbumSaving?'Speichern …':'Albumlink speichern'}</button>
                {projects.find((item)=>item.id===portalProjectId)?.lightroom_album_url && <a className="hsv-outline" href={projects.find((item)=>item.id===portalProjectId)?.lightroom_album_url || '#'} target="_blank" rel="noopener noreferrer">Lightroom-Album öffnen ↗</a>}
                {projects.find((item)=>item.id===portalProjectId)?.lightroom_album_url && <button className="hsv-outline" type="button" disabled={lightroomAlbumSaving} onClick={()=>void saveLightroomAlbum('')}>Link entfernen</button>}
              </div>
              <p>Die Lightroom-Freigabe steuert, wer die Galerie sieht. Bei «Nur eingeladene Personen» musst du den Kunden zusätzlich in Lightroom einladen. HEAV-Passwörter gelten nicht für Adobe-Galerien.</p>
            </section>}
            {portalMobileView==='lightroom'&&portalProjectId && canAdmin && <section className="hive-lightroom-panel">
              <div className="hsv-rowtop"><div><strong>Bildauswahl · Lightroom</strong><p>Die Auswahl deiner Kunden wird hier pro Projekt gesammelt. In Lightroom (Cloud) findest du die Bilder über die Suchbegriffe in der CSV. Mit Lightroom Classic kann das Zusatzmodul die Auswahl automatisch als Sammlung anzeigen.</p></div>
                <button type="button" className="hsv-outline" disabled={lightroomBusy} onClick={()=>void changeLightroomConnection(lightroomInfo?.connected?'revoke':'connect')}>{lightroomInfo?.connected?'Verbindung trennen':'Projekt verbinden'}</button></div>
              <p><a href="/HEAV-Lightroom.lrplugin.zip" download>Classic-Zusatzmodul herunterladen ↗</a> · Funktioniert nur mit Lightroom Classic. Der Export benennt die JPEGs mit einer eindeutigen Lightroom-ID.</p>
              {lightroomToken && <div className="hive-lightroom-token"><span>Projektschlüssel · nur jetzt sichtbar. In Lightroom unter «HEAV: Projekt verbinden» einfügen.</span><input readOnly aria-label="Lightroom Projektschlüssel" value={lightroomToken} onFocus={event=>event.currentTarget.select()}/><button type="button" onClick={()=>void navigator.clipboard.writeText(lightroomToken).then(()=>setSuccess('Schlüssel kopiert.')).catch(()=>setNotice('Bitte Schlüssel im Feld markieren und kopieren.'))}>Kopieren</button></div>}
              {lightroomInfo?.files.length ? <div className="hsv-table">{lightroomInfo.files.map(file=><div key={file.id}><span className="hsv-letter"><Image size={16}/></span><span className="hsv-grow"><strong>{file.title}</strong><small>{file.original_filename}{!file.lightroom_uuid?' · Lightroom-ID fehlt, erneut mit Zusatzmodul exportieren':''}</small></span><strong>{file.selections} ♥</strong></div>)}</div> : <p className="hsv-empty">Noch keine Bilder ausgewählt. Die Auswahl erscheint hier nach dem ersten Kunden-Like.</p>}
              <button type="button" className="hsv-outline" onClick={()=>{if(activeWorkspaceId&&portalProjectId)void requestJson<typeof lightroomInfo>(`/api/hive/lightroom?workspaceId=${encodeURIComponent(activeWorkspaceId)}&projectId=${encodeURIComponent(portalProjectId)}`).then(setLightroomInfo).catch(()=>setNotice('Auswahl konnte nicht geladen werden.'));}}>Auswahl aktualisieren</button>
              <a className="hsv-outline" href={`/api/hive/lightroom?workspaceId=${encodeURIComponent(activeWorkspaceId)}&projectId=${encodeURIComponent(portalProjectId)}&format=csv`}>Auswahl als CSV herunterladen</a>
            </section>}
            {portalMobileView==='finance'&&canViewFinance && <section className="hive-portal-finance-section">
              <div className="hsv-rowtop"><strong>Rechnungen & Offerten</strong><div className="hive-row-actions">
                <button type="button" className="hsv-outline" onClick={openNewOffer}>Offerte erstellen</button>
                <button type="button" className="hsv-outline" onClick={openNewInvoice}>Rechnung erstellen</button>
              </div></div>
              <div className="hsv-table">
                {invoices.filter((invoice)=>invoice.customer_id===portalCustomerId&&(!portalProjectId||invoice.project_id===portalProjectId)).map((invoice)=><div key={invoice.id}>
                  <span className="hsv-letter"><CreditCard size={16}/></span>
                  <span className="hsv-grow"><strong>{invoice.number_finalized ? invoice.invoice_number : 'Rechnungsentwurf'}</strong><small>{stateLabel[invoiceState(invoice,day)] || invoice.status} · fällig {shortDate(invoice.due_date)}</small></span>
                  <button onClick={()=>openDocument('invoice',invoice.id)}>Öffnen</button>
                  <strong>{money(invoice.total_rappen,invoice.currency)}</strong>
                  {invoice.number_finalized && <button onClick={()=>void invoiceAction(invoice,'download')}>PDF</button>}
                </div>)}
                {offers.filter((offer)=>offer.customer_id===portalCustomerId&&(!portalProjectId||offer.project_id===portalProjectId)).map((offer)=><div key={offer.id}>
                  <span className="hsv-letter"><FileText size={16}/></span>
                  <span className="hsv-grow"><strong>{offer.title}</strong><small>{offer.offer_number} · {stateLabel[offerState(offer,day)] || offer.status}</small></span>
                  <button onClick={()=>openDocument('offer',offer.id)}>Öffnen</button>
                  <strong>{money(offer.total_rappen)}</strong>
                </div>)}
                {!invoices.some((invoice)=>invoice.customer_id===portalCustomerId&&(!portalProjectId||invoice.project_id===portalProjectId)) && !offers.some((offer)=>offer.customer_id===portalCustomerId&&(!portalProjectId||offer.project_id===portalProjectId)) && <p className="hsv-empty">Noch keine Rechnungen oder Offerten für {portalProjectId?'dieses Projekt':'diesen Kunden'}.</p>}
              </div>
            </section>}
          {canAdmin && <section className="hive-portal-section studio-panel" data-mobile-active={portalMobileView==='access'}>
          <div className="hsv-rowtop"><strong>Mitglieder</strong></div>
          <div className="hsv-table">{portal.memberships.filter((member)=>member.customer_id===portalCustomerId).length ? portal.memberships.filter((member)=>member.customer_id===portalCustomerId).map((member) => <div key={member.id}>
            <span className="hsv-letter"><Users size={16}/></span>
            <span className="hsv-grow"><strong>{member.role === 'owner' ? 'Inhaber' : 'Mitglied'}</strong><small>{member.status==='active'?'Aktiv':member.status==='revoked'?'Widerrufen':member.status}</small></span>
            {member.status === 'active' && <button onClick={() => void portalAction({ action:'revoke_membership', membershipId:member.id }, 'Portal-Zugang widerrufen.')}>Widerrufen</button>}
          </div>) : <p className="hsv-empty">Noch keine Portal-Mitglieder.</p>}</div>

          <div className="hsv-rowtop" style={{ marginTop: 24 }}><strong>Einladungen</strong></div>
          <div className="hsv-table">{portal.invites.filter((invite)=>invite.customer_id===portalCustomerId).length ? portal.invites.filter((invite)=>invite.customer_id===portalCustomerId).map((invite) => <div key={invite.id}>
            <span className="hsv-letter"><Mail size={16}/></span>
            <span className="hsv-grow"><strong>{invite.email}</strong><small>{customerName(customers.find((customer) => customer.id === invite.customer_id))} · {invite.revoked_at?'Widerrufen':invite.accepted_at?'Angenommen':new Date(invite.expires_at)<=new Date()?'Abgelaufen':'Gültig bis '+new Date(invite.expires_at).toLocaleDateString('de-CH')}</small></span>
            {!invite.accepted_at && !invite.revoked_at && new Date(invite.expires_at)>new Date() && <button onClick={() => void portalAction({ action:'revoke_invite', inviteId:invite.id }, 'Einladung widerrufen.')}>Widerrufen</button>}
          </div>) : <p className="hsv-empty">Noch keine Einladungen.</p>}</div>
          </section>}

          {canAdmin && <section className="hive-portal-section studio-panel" data-mobile-active={portalMobileView==='access'}>
          <div className="hsv-rowtop" style={{ marginTop: 24 }}><strong>Bewertungen</strong></div>
          <div className="hsv-table">{portal.reviews.filter((review)=>review.customer_id===portalCustomerId).length ? portal.reviews.filter((review)=>review.customer_id===portalCustomerId).map((review) => <div key={review.id}>
            <span className="hsv-letter"><FileText size={16}/></span>
            <span className="hsv-grow"><strong>{review.reviewer_name}</strong><small>{customerName(customers.find((customer) => customer.id === review.customer_id))} · {review.status} · {review.body}</small></span>
            {review.status === 'pending' && <><button onClick={() => void portalAction({ action:'review_update', reviewId:review.id, status:'approved' }, 'Review freigegeben.')}>Freigeben</button><button onClick={() => void portalAction({ action:'review_update', reviewId:review.id, status:'rejected' }, 'Review abgelehnt.')}>Ablehnen</button></>}
          </div>) : <p className="hsv-empty">Noch keine Bewertungen.</p>}</div>
          </section>}

          <section className="hive-portal-section studio-panel" data-mobile-active={portalMobileView==='files'}>
          <div className="hsv-rowtop" style={{ marginTop: 24 }}>
            <strong>{portalProjectId ? 'Projektdateien' : 'Alle Dateien dieses Kunden'}</strong>
            <div className="hive-row-actions">
              {batchDrafts.length>1&&<button className="hsv-outline" onClick={()=>{setPublishBatch(batchDrafts.slice(0,100));setNotifyOnPublish(false);}}>{batchDrafts.length>100?'Erste 100 Entwürfe veröffentlichen':'Alle Entwürfe veröffentlichen'}</button>}
            </div>
          </div>
          <div className="hsv-table">{portal.files.filter((file)=>file.customer_id===portalCustomerId && (!portalProjectId || file.project_id===portalProjectId)).length ? portal.files.filter((file)=>file.customer_id===portalCustomerId && (!portalProjectId || file.project_id===portalProjectId)).map((file) => <div key={file.id}>
            <span className="hsv-letter"><FileText size={16}/></span>
            <span className="hsv-grow"><strong>{file.title}</strong><small>{file.original_filename} · {file.kind} · {file.published_at ? 'veröffentlicht' : 'Entwurf'}{file.bytes ? ` · ${(file.bytes / 1024 / 1024).toFixed(1)} MB` : ''}</small></span>
            <button onClick={() => void downloadPortalFile(file)}>Download</button>
            <button onClick={() => { setFileEdit(file); setFileEditTitle(file.title); setFileEditName(file.original_filename); setFileEditDownload(file.download_enabled); }}>Einstellungen</button>
            {(file.kind==='video' || file.kind==='image') && <label className="hive-portal-cover-action">{filePreviewUploadBusy && filePreviewUploadId===file.id ? 'Cover lädt …' : file.preview_blob_path ? 'Cover ändern' : 'Cover hinzufügen'}<input type="file" accept="image/jpeg,image/png,image/webp" disabled={filePreviewUploadBusy} onChange={(event)=>{const selected=event.target.files?.[0];if(selected)void uploadFilePreview(file,selected);event.target.value='';}}/></label>}
            <button disabled={fileActionBusy} onClick={() => { if (file.published_at) void togglePortalFile(file); else { setNotifyOnPublish(false); setPublishFile(file); } }}>{file.published_at ? 'Zurückziehen' : 'Veröffentlichen'}</button>
            <button aria-label="Datei löschen" onClick={() => void deletePortalFile(file)}><Trash2 size={16}/></button>
          </div>) : <p className="hsv-empty">Noch keine Dateien vorhanden. Über «Datei hochladen» kannst du hier Medien oder Dokumente hinzufügen.</p>}</div>
          </section>

          <section className="hive-portal-section studio-panel" data-mobile-active={portalMobileView==='activity'}>
          <div className="hsv-rowtop" style={{ marginTop: 24 }}><strong>Letzte Aktivität</strong></div>
          {!portal.activity.some(item=>item.customer_id===portalCustomerId)&&<p className="hsv-empty">Noch keine Aktivitäten für diesen Kunden.</p>}
          <div className="hsv-table">{portal.activity.filter((item)=>item.customer_id===portalCustomerId).slice(0, 20).map((item) => <div key={item.id}>
            <span className="hsv-letter"><RefreshCw size={15}/></span>
            <span className="hsv-grow"><strong>{item.summary}</strong><small>{item.event_type} · {new Date(item.created_at).toLocaleString('de-CH')}</small></span>
          </div>)}</div>
          </section>
          </> : <div className="hsv-empty">Dieser Kunde ist nicht mehr verfügbar. <button onClick={()=>openPortalScope()}>Zur Übersicht</button></div>}
        </>}

        {tab === 'activity' && !secondaryPending && !secondaryIssues['activity'] && <>
          <div className="hsv-rowtop">
            <strong>{activityFeed.length} Ereignisse</strong>
            <button className="hsv-outline" onClick={() => activeWorkspaceId && void loadWorkspaceData(activeWorkspaceId)}><RefreshCw size={14}/> Aktualisieren</button>
          </div>
          <div className="hsv-table">
            {activityFeed.length ? activityFeed.map((item) => <div key={`${item.source}-${item.id}`}>
              <span className="hsv-letter">{item.source === 'invoice' ? 'R' : item.source === 'offer' ? 'O' : item.source === 'email' ? '@' : '•'}</span>
              <span className="hsv-grow">
                <strong>{item.summary}</strong>
                <small>{item.source} · {item.kind.replaceAll('_',' ')}{item.meta ? ` · ${item.meta}` : ''}</small>
              </span>
              <small>{new Date(item.createdAt).toLocaleString('de-CH')}</small>
            </div>) : <p className="hsv-empty">Noch keine Aktivität.</p>}
          </div>
        </>}

        {tab === 'team' && <>
          <div className="hsv-rowtop">
            <strong>{teamMembers.length} Teammitglieder</strong>
            {activeWorkspace?.role === 'owner' && <button className="hsv-primary" onClick={() => { setTeamDraft({email:'',role:'member'}); setTeamInviteToken(''); setTeamInviteExpiresAt(''); setTeamOpen(true); }}><Plus size={15}/> Mitglied einladen</button>}
          </div>
          <div className="hsv-intro" style={{marginBottom:18}}>
            <span className="hsv-big-logo"><Users size={26}/></span>
            <div><span>BUSINESS TEAM</span><h2>Rollen & Zugriff</h2><p>Owner verwalten das Team. Admins können Business-Daten verwalten, Accountants Finanzen bearbeiten und Members Projekte/Kunden nutzen.</p></div>
          </div>
          <div className="hsv-table">
            {teamMembers.map((member) => <div key={member.membership_id}>
              <span className="hsv-letter">{(member.display_name || member.email || '?').charAt(0).toUpperCase()}</span>
              <span className="hsv-grow"><strong>{member.display_name || member.email}</strong><small>{member.email} · seit {new Date(member.created_at).toLocaleDateString('de-CH')}</small></span>
              {member.role === 'owner' ? <strong>Owner</strong> : activeWorkspace?.role === 'owner' ? <>
                <select value={member.role} onChange={(e) => void updateTeamRole(member, e.target.value as 'admin'|'member'|'accountant')}>
                  <option value="admin">Admin</option>
                  <option value="member">Member</option>
                  <option value="accountant">Accountant</option>
                </select>
                <button aria-label="Teammitglied entfernen" onClick={() => void removeTeamMember(member)}><Trash2 size={15}/></button>
              </> : <strong>{member.role}</strong>}
            </div>)}
          </div>
          {activeWorkspace?.role === 'owner' && <>
            <div className="hsv-rowtop" style={{marginTop:24}}><strong>Offene Einladungen</strong></div>
            <div className="hsv-table">
              {teamInvites.filter((invite) => !invite.accepted_at && !invite.revoked_at && new Date(invite.expires_at).getTime() > Date.now()).map((invite) => <div key={invite.invite_id}>
                <span className="hsv-letter"><Mail size={15}/></span>
                <span className="hsv-grow"><strong>{invite.email}</strong><small>{invite.role} · {invite.revoked_at?'Widerrufen':invite.accepted_at?'Angenommen':new Date(invite.expires_at)<=new Date()?'Abgelaufen':'Gültig bis '+new Date(invite.expires_at).toLocaleDateString('de-CH')}</small></span>
                <button onClick={() => void revokeTeamInvite(invite)}>Widerrufen</button>
              </div>)}
              {!teamInvites.some((invite) => !invite.accepted_at && !invite.revoked_at && new Date(invite.expires_at).getTime() > Date.now()) && <p className="hsv-empty">Keine offenen Team-Einladungen.</p>}
            </div>
            <p className="hsv-warning">Im Dev-Modus wird der Invite-Link noch nicht per E-Mail versendet. Nach dem Erstellen kannst du ihn einmalig kopieren.</p>
          </>}
        </>}

        {tab === 'branding' && settings && <form className="hsv-branding hive-settings-layout" onSubmit={saveSettings}>
          <div className="hive-settings-business"><Building2 size={17} aria-hidden="true"/><strong>{settings.business_name}</strong></div>
          <nav className="hive-settings-nav" aria-label="Business-Einstellungen">
            {([
              ['appearance','Darstellung',Sun], ['brand','Branding',Palette], ['contact','Kontakt',Mail],
              ['billing','Abrechnung',CreditCard], ['data','Speicher & Daten',HardDrive],
            ] as const).map(([id,label,Icon]) => <button key={id} type="button"
              aria-current={settingsMobileView===id ? 'true' : undefined}
              onClick={() => setSettingsMobileView(id)}><Icon size={17} aria-hidden="true"/>{label}</button>)}
          </nav>
          {settingsMobileView==='data' && activeWorkspaceId && <StorageOverview key={activeWorkspaceId} workspaceId={activeWorkspaceId}/>}
          <section className="hive-settings-section hive-appearance-settings" data-mobile-active={settingsMobileView==='appearance'}><ThemeToggle expanded/></section>
          <section className="hive-settings-section" data-mobile-active={settingsMobileView==='brand'}>
          <label>Business-Name<input autoComplete="organization" value={settings.business_name} onChange={(e) => setSettings({ ...settings, business_name: e.target.value })}/></label>
          <label>Rechtlicher Name<input autoComplete="organization" value={settings.legal_name} onChange={(e) => setSettings({ ...settings, legal_name:e.target.value })}/></label>
          <label>Kontaktperson<input autoComplete="name" value={settings.contact_name} onChange={(e) => setSettings({ ...settings, contact_name:e.target.value })}/></label>
          <label>Business-Logo<input type="file" accept="image/png,image/jpeg,image/webp" onChange={(e) => void uploadBusinessLogo(e.target.files?.[0] || null)}/><small>PNG, JPG oder WebP · max. 5 MB</small></label>
          <label>Logo-URL<input value={settings.logo_url} onChange={(e) => setSettings({ ...settings, logo_url: e.target.value })} placeholder="https://…"/></label>
          <label>Accent-Farbe<div className="hsv-color"><input type="color" value={settings.accent_color} onChange={(e) => setSettings({ ...settings, accent_color: e.target.value })}/><span>{settings.accent_color}</span></div></label>
          </section>
          <section className="hive-settings-section" data-mobile-active={settingsMobileView==='contact'}>
          <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:12}}>
            <label>Kontakt-E-Mail<input type="email" inputMode="email" autoComplete="email" value={settings.email} onChange={(e) => setSettings({ ...settings, email: e.target.value })}/></label>
            <label>Telefon<input type="tel" inputMode="tel" autoComplete="tel" value={settings.phone} onChange={(e) => setSettings({ ...settings, phone:e.target.value })}/></label>
          </div>
          <label>Website<input inputMode="url" autoComplete="url" value={settings.website_url} onChange={(e) => setSettings({ ...settings, website_url:e.target.value })} placeholder="https://…"/></label>
          <label>Adresse<input autoComplete="street-address" value={settings.address_line1} onChange={(e) => setSettings({ ...settings, address_line1: e.target.value })}/></label>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 2fr 1.3fr', gap: 12 }}>
            <label>PLZ<input inputMode="numeric" autoComplete="postal-code" value={settings.postal_code} onChange={(e) => setSettings({ ...settings, postal_code: e.target.value })}/></label>
            <label>Ort<input autoComplete="address-level2" value={settings.city} onChange={(e) => setSettings({ ...settings, city: e.target.value })}/></label>
            <label>Land<input autoComplete="country-name" value={settings.country} onChange={(e) => setSettings({ ...settings, country:e.target.value })}/></label>
          </div>
          </section>
          <section className="hive-settings-section" data-mobile-active={settingsMobileView==='billing'}>
          <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:12}}>
            <label>UID<input value={settings.uid_number} onChange={(e) => setSettings({ ...settings, uid_number:e.target.value })} placeholder="CHE-…"/></label>
            <label>MWST-Nummer<input value={settings.vat_number} onChange={(e) => setSettings({ ...settings, vat_number:e.target.value })} placeholder="CHE-123.456.789 MWST"/></label>
          </div>
          <label><input type="checkbox" checked={settings.vat_enabled} onChange={(e) => setSettings({ ...settings, vat_enabled:e.target.checked })}/> MWST aktiv</label>
          <label>IBAN<input value={settings.iban} onChange={(e) => setSettings({ ...settings, iban: e.target.value })}/></label>
          <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:12}}>
            <label>Bank<input value={settings.bank_name} onChange={(e) => setSettings({ ...settings, bank_name:e.target.value })}/></label>
            <label>Kontoinhaber<input value={settings.account_holder} onChange={(e) => setSettings({ ...settings, account_holder:e.target.value })}/></label>
          </div>
          <label>Rechnungs-Absender<input value={settings.invoice_sender_name} onChange={(e) => setSettings({ ...settings, invoice_sender_name:e.target.value })}/></label>
          <div style={{display:'grid',gridTemplateColumns:'1fr 1fr 1fr',gap:12}}>
            <label>Rechnungspräfix<input value={settings.invoice_prefix} onChange={(e) => setSettings({ ...settings, invoice_prefix: e.target.value.toUpperCase() })}/></label>
            <label>Standard-Fälligkeit Tage<input type="number" min="1" max="180" value={settings.default_due_days} onChange={(e) => setSettings({ ...settings, default_due_days:Number(e.target.value) })}/></label>
            <label>Standard-Steuersatz %<input type="number" min="0" max="100" step="0.1" value={settings.default_tax_rate} onChange={(e) => setSettings({ ...settings, default_tax_rate: Number(e.target.value) })}/></label>
          </div>
          <label><input type="checkbox" checked={settings.invoice_reminders_enabled} onChange={(e) => setSettings({ ...settings, invoice_reminders_enabled:e.target.checked })}/> Automatische Zahlungserinnerungen</label>
          <label>Reminder vor Fälligkeit (Tage)<input type="number" min="1" max="30" value={settings.invoice_reminder_days} onChange={(e) => setSettings({ ...settings, invoice_reminder_days:Number(e.target.value) })}/></label>
          </section>
          {!['appearance','data'].includes(settingsMobileView) && <button className="hsv-primary hive-settings-save" type="submit">Speichern <Check size={15}/></button>}
          {settingsMobileView==='data' && activeWorkspace?.role === 'owner' && activeWorkspace.slug.startsWith('hive-dev-') && <div style={{marginTop:28,paddingTop:22,borderTop:'1px solid rgba(0,0,0,.15)'}}>
            <span className="auth-kicker">Business verwalten</span>
            <p style={{margin:'8px 0 14px'}}>Archivieren entfernt das Business aus dem aktiven Switcher. Die Daten werden nicht gelöscht.</p>
            <button className="hsv-outline" type="button" onClick={() => void archiveBusiness()}><Trash2 size={15}/> Business archivieren</button>
          </div>}
        </form>}
        {tab === 'branding' && settingsMobileView==='data' && activeWorkspace?.role === 'owner' && <BackupCard key={activeWorkspaceId} workspaceId={activeWorkspaceId} name={workspaceLabel(activeWorkspace)}/>}
        </>}
      </main>
    </div>
    <style>{`.ref-studio-dock{display:none}@media(max-width:760px){.hsv.hive-system-app .ref-studio-dock{display:flex;position:fixed;bottom:0;left:0;right:0;z-index:45;justify-content:space-around;background:var(--ref-bg);border-top:1px solid var(--ref-edge);padding:10px 6px calc(10px + env(safe-area-inset-bottom));gap:2px}.hsv.hive-system-app .ref-studio-dock button{display:flex;flex:1;flex-direction:column;align-items:center;justify-content:center;gap:5px;background:transparent;border:0;color:var(--ref-muted);min-width:0;min-height:44px;padding:4px 0;border-radius:10px}.hsv.hive-system-app .ref-studio-dock button[aria-current=page]{color:var(--ref-ink)}.ref-studio-dock small{font-size:11px;font-weight:400}.hsv.hive-system-app .hsv-main{padding-bottom:calc(100px + env(safe-area-inset-bottom))}}`}</style>
    <nav className="ref-studio-dock" aria-label="Mobile Hauptnavigation">
      <button aria-current={tab==='overview'?'page':undefined} onClick={()=>setTab('overview')}><LayoutDashboard size={22}/><small>Übersicht</small></button>
      <button aria-current={tab==='projects'?'page':undefined} onClick={()=>setTab('projects')}><BriefcaseBusiness size={22}/><small>Projekte</small></button>
      <button aria-current={tab==='customers'?'page':undefined} onClick={()=>setTab('customers')}><Users size={22}/><small>Kunden</small></button>
      {canViewFinance&&<button aria-current={tab==='invoices'||tab==='offers'||tab==='catalog'?'page':undefined} onClick={()=>setTab('invoices')}><CreditCard size={22}/><small>Finanzen</small></button>}
      <button aria-label="Weitere Bereiche" aria-expanded={mobileMenuOpen} onClick={()=>setMobileMenuOpen(true)}><Menu size={22}/><small>Mehr</small></button>
    </nav>

    {sendConfirmation && <Modal title="Versand bestätigen" onClose={() => { if (!sendConfirmationBusy) setSendConfirmation(null); }} className="hive-send-confirm-dialog">
      <div className="hive-send-confirm-content">
        <span className="hive-send-confirm-symbol"><Mail size={22}/></span>
        {sendConfirmation.kind==='portal'&&!emailEnabled?<h3>Einladung ohne Versand anlegen?</h3>:<>
        <h3>Diese E-Mail wirklich senden?</h3>
        <p>Kontrolliere die Adresse. Erst mit «Jetzt senden» wird die Nachricht verschickt.</p></>}
        <div className="hive-send-confirm-details">
          <span>Dokument</span><strong>{sendConfirmation.kind === 'invoice' ? `Rechnung ${sendConfirmation.item.invoice_number}` : sendConfirmation.kind === 'offer' ? `Offerte ${sendConfirmation.item.offer_number}` : 'Portal-Einladung'}</strong>
          <span>An</span><strong className="hive-send-confirm-address">{sendConfirmation.recipient.name} · {sendConfirmation.recipient.email}</strong>
          {sendConfirmation.recipient.cc.length > 0 && <><span>CC</span><strong className="hive-send-confirm-address">{sendConfirmation.recipient.cc.join(', ')}</strong></>}
        </div>
        {sendConfirmation.kind === 'portal' && !emailEnabled && <small className="hsv-warning">Der E-Mail-Versand ist deaktiviert.</small>}
        <div className="hive-send-confirm-actions">
          <button type="button" className="hsv-outline" disabled={sendConfirmationBusy} onClick={() => setSendConfirmation(null)}>Abbrechen</button>
          <button type="button" className="hsv-primary" disabled={sendConfirmationBusy} onClick={() => void confirmEmailSend()}><Mail size={15}/>{sendConfirmationBusy ? 'Wird verarbeitet …' : sendConfirmation.kind === 'portal' && !emailEnabled ? 'Einladung anlegen' : 'Jetzt senden'}</button>
        </div>
      </div>
    </Modal>}
    {quickCreateOpen && <Modal title="Neu erstellen" onClose={() => setQuickCreateOpen(false)}>
      <div className="hive-mobile-quick-actions">
        <button type="button" onClick={() => { setQuickCreateOpen(false); openCustomer(); }}>
          <span><Users size={19}/></span><div><strong>Kunde</strong><small>Kontakt oder Firma anlegen</small></div><ArrowRight size={15}/>
        </button>
        <button type="button" disabled={!customers.length} onClick={() => { setQuickCreateOpen(false); void openProject(); }}>
          <span><BriefcaseBusiness size={19}/></span><div><strong>Projekt</strong><small>Neues Kundenprojekt starten</small></div><ArrowRight size={15}/>
        </button>
        {canViewFinance && <button type="button" disabled={!customers.length} onClick={() => { setQuickCreateOpen(false); openNewInvoice(); }}>
          <span><CreditCard size={19}/></span><div><strong>Rechnung</strong><small>Entwurf direkt erfassen</small></div><ArrowRight size={15}/>
        </button>}
        {canViewFinance && <button type="button" disabled={!customers.length} onClick={() => { setQuickCreateOpen(false); openNewOffer(); }}>
          <span><FileText size={19}/></span><div><strong>Offerte</strong><small>Angebot für einen Kunden</small></div><ArrowRight size={15}/>
        </button>}
        <button type="button" disabled={!customers.length} onClick={() => { setQuickCreateOpen(false); startUpload(); }}>
          <span><Package size={19}/></span><div><strong>Datei</strong><small>Zum Kundenportal hochladen</small></div><ArrowRight size={15}/>
        </button>
      </div>
    </Modal>}

    {installOpen && <Modal title="Hive auf deinem iPhone" onClose={()=>setInstallOpen(false)}><InstallGuide/></Modal>}

    {mobileMenuOpen && <Modal title="Navigation" className="hive-navigation-drawer" onClose={()=>setMobileMenuOpen(false)}>
      <WorkspaceNavigation items={nav} active={tab} customerCount={customers.length} onSelect={id=>{setTab(id);setMobileMenuOpen(false);window.scrollTo({top:0});}} onCreate={()=>{setMobileMenuOpen(false);setQuickCreateOpen(true);}} onSearch={()=>{setMobileMenuOpen(false);setSearchOpen(true);}} onInstall={()=>{setMobileMenuOpen(false);setInstallOpen(true);}} canCreateBusiness={canCreateBusiness} onNewBusiness={()=>{setMobileMenuOpen(false);setBusinessDraft({name:'',invoicePrefix:'HIVE'});setBusinessOpen(true);}} recentProjects={projects.slice(0,3)} onProject={id=>{setMobileMenuOpen(false);openProjectPortal(id);}} businessName={businessName}/>
    </Modal>}

    {searchOpen && <div className="hsv-overlay" onMouseDown={(event) => { if (event.target === event.currentTarget) setSearchOpen(false); }}>
      <div role="dialog" aria-modal="true" aria-label="Workspace durchsuchen" className="hsv-dialog hive-search-dialog">
        <div className="hive-search-field">
          <Search size={18}/>
          <input aria-label="Workspace durchsuchen" autoFocus onKeyDown={event=>{
            if(event.key==='Enter'&&searchResults.length){event.preventDefault();selectSearchResult(searchResults[0]);}
            if(event.key==='ArrowDown'){event.preventDefault();document.querySelector<HTMLButtonElement>('.hive-search-results button')?.focus();}
          }} value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} placeholder="Kunden, Projekte, Rechnungen, Offerten…"/>
          <button type="button" className="hsv-icon" aria-label="Suche schliessen" onClick={() => setSearchOpen(false)}><X size={20}/></button>
        </div>
        <div className="hive-search-results">
          {!searchQuery.trim() && <p className="hsv-empty">Tippen, um im aktuellen Business zu suchen.</p>}
          {searchQuery.trim() && !searchResults.length && <p className="hsv-empty">Keine Treffer.</p>}
          {searchResults.map((result) => <button key={`${result.kind}-${result.id}`} type="button" onClick={() => selectSearchResult(result)}>
            <span className="hsv-letter">{result.kind === 'customer' ? <Users size={15}/> : result.kind === 'project' ? <BriefcaseBusiness size={15}/> : <FileText size={15}/>}</span>
            <span className="hsv-grow"><strong>{result.label}</strong><small>{result.meta}</small></span>
            <small>{{customer:"Kunde",project:"Projekt",invoice:"Rechnung",offer:"Offerte"}[result.kind]}</small><ArrowRight size={15}/>
          </button>)}
        </div>
      </div>
    </div>}

    {notice.message && <div className="hsv-toast" data-success={notice.success} role="status">{notice.success && <CircleCheck size={16} aria-hidden="true"/>}<span>{notice.message}</span><button aria-label="Schliessen" onClick={() => setNotice('')}><X size={16}/></button></div>}

    {businessOpen && <Modal title="Neues Business" onClose={() => setBusinessOpen(false)}>
      <form onSubmit={createBusiness}>
        <label>Name<input required minLength={2} value={businessDraft.name} onChange={(e) => updateBusinessName(e.target.value)} placeholder="z.B. Wedding Vocals"/></label>
        <label>Rechnungspräfix<input required maxLength={12} pattern="[A-Z0-9-]+" value={businessDraft.invoicePrefix} onChange={(e) => setBusinessDraft({ ...businessDraft, invoicePrefix:e.target.value.toUpperCase().replace(/[^A-Z0-9-]/g,'') })} placeholder="WV"/></label>
        <p className="hsv-warning">Hive erzeugt den technischen Dev-Slug automatisch. Live-Workspaces bleiben unberührt.</p>
        <button className="hsv-primary" type="submit">Business erstellen <Check size={15}/></button>
      </form>
    </Modal>}

    {teamOpen && <Modal title="Teammitglied einladen" onClose={() => setTeamOpen(false)}>
      <form onSubmit={inviteTeamMember}>
        <label>E-Mail<input required type="email" inputMode="email" autoComplete="email" value={teamDraft.email} onChange={(e) => setTeamDraft({ ...teamDraft, email:e.target.value })} placeholder="name@example.com"/></label>
        <label>Rolle<select value={teamDraft.role} onChange={(e) => setTeamDraft({ ...teamDraft, role:e.target.value as 'admin'|'member'|'accountant' })}>
          <option value="member">Member · Projekte & Kunden</option>
          <option value="accountant">Accountant · Finanzen</option>
          <option value="admin">Admin · Business verwalten</option>
        </select></label>
        {!teamInviteToken && <button className="hsv-primary" type="submit">Einladung erstellen <Check size={15}/></button>}
        {teamInviteToken && <div className="hive-team-invite-token">
          <span>INVITE LINK</span>
          <code>{teamInviteToken}</code>
          <button className="hsv-primary" type="button" onClick={() => void copyTeamInvite()}>Link kopieren</button>
          {teamInviteExpiresAt && <small>Gültig bis {new Date(teamInviteExpiresAt).toLocaleString('de-CH')}</small>}
          <small>Der rohe Code wird nicht in der Datenbank gespeichert und nach dem Schliessen nicht erneut angezeigt.</small>
        </div>}
      </form>
    </Modal>}

    {fileEdit && <Modal title="Datei umbenennen" onClose={() => { if (!fileActionBusy) setFileEdit(null); }}>
      <form onSubmit={saveFileEdit}>
        <label>Titel im Kundenportal<input required maxLength={200} value={fileEditTitle} onChange={(e) => setFileEditTitle(e.target.value)}/></label>
        <label>Dateiname mit Endung<input required maxLength={240} value={fileEditName} onChange={(e) => setFileEditName(e.target.value)}/></label>
        <label style={{display:'flex',alignItems:'center',gap:12}}><input type="checkbox" checked={fileEditDownload} onChange={(e)=>setFileEditDownload(e.target.checked)}/> Download-Button im Portal anzeigen</label>
        <p className="hsv-warning">Die Dateiendung bleibt erhalten, damit das Medium weiterhin korrekt geöffnet wird.</p>
        <button className="hsv-primary" disabled={fileActionBusy} type="submit">{fileActionBusy ? 'Speichern …' : 'Speichern'} <Check size={15}/></button>
      </form>
    </Modal>}

    {publishFile && <Modal title="Datei veröffentlichen" onClose={() => { if (!fileActionBusy) setPublishFile(null); }}>
      <div><strong>{publishFile.title}</strong><p>Diese Datei wird im geschützten Kundenportal sichtbar.</p></div>
      <label style={{display:'flex',alignItems:'center',gap:12,margin:'18px 0'}}><input type="checkbox" disabled={!emailEnabled} checked={notifyOnPublish} onChange={(e) => setNotifyOnPublish(e.target.checked)}/> Kunden per E-Mail benachrichtigen</label>
      <p className="hsv-warning">{notifyOnPublish?'Die Nachricht nennt das Projekt und die neue Datei und verlinkt zum Kundenportal.':emailEnabled?'Die Veröffentlichung erfolgt ohne E-Mail.':'Der E-Mail-Versand ist für diesen Bereich deaktiviert.'}</p>
      <button className="hsv-primary" disabled={fileActionBusy} onClick={() => void togglePortalFile(publishFile,notifyOnPublish)}>{fileActionBusy ? 'Veröffentlichen …' : 'Jetzt veröffentlichen'} <Check size={15}/></button>
    </Modal>}

    {publishBatch && <Modal title="Projektdateien veröffentlichen" onClose={()=>{if(!fileActionBusy)setPublishBatch(null);}}>
      <p><strong>{publishBatch.length} Dateien</strong> werden gleichzeitig im geschützten Projektportal sichtbar.</p>
      <label style={{display:'flex',alignItems:'center',gap:12,margin:'18px 0'}}><input type="checkbox" disabled={!emailEnabled} checked={notifyOnPublish} onChange={(event)=>setNotifyOnPublish(event.target.checked)}/> Eine E-Mail an die Kunden senden</label>
      <p className="hsv-warning">{notifyOnPublish?'Der Kunde erhält eine gemeinsame Nachricht mit dem Projektlink und einer kurzen Zusammenfassung.':emailEnabled?'Die Veröffentlichung erfolgt ohne E-Mail.':'Der E-Mail-Versand ist für diesen Bereich deaktiviert.'}</p>
      <button className="hsv-primary" disabled={fileActionBusy} onClick={()=>void publishProjectFiles()}>{fileActionBusy ? 'Veröffentlichen …' : 'Jetzt gemeinsam veröffentlichen'} <Check size={15}/></button>
    </Modal>}

    {chooseUpload && <Modal title="Upload vorbereiten" onClose={()=>setChooseUpload(false)}>
      <form onSubmit={event=>{
        event.preventDefault();
        const id=String(new FormData(event.currentTarget).get('customer')||'');
        if(id){setChooseUpload(false);void openPortalFile(id);}
      }}>
        <label>Kunde<select name="customer" required defaultValue=""><option value="" disabled>Kunde auswählen</option>
          {customers.map(c=><option key={c.id} value={c.id}>{customerName(c)} · {c.email||c.city||'Ohne E-Mail'}</option>)}
        </select></label>
        <button className="hsv-primary" type="submit">Weiter <ArrowRight size={16}/></button>
      </form>
    </Modal>}
    {fileOpen && <Modal title={fileUploadDone ? 'Upload abgeschlossen' : 'Medien hinzufügen'} onClose={() => { if (!fileUploading) setFileOpen(false); }}>
      <form onSubmit={uploadPortalFile}>
        <p className="hsv-warning"><strong>{customerName(customers.find((customer)=>customer.id===fileDraft.customerId))}</strong>{fileDraft.projectId ? ` · ${projects.find((project)=>project.id===fileDraft.projectId)?.title || ''}` : ' · Direkt beim Kunden'}</p>
        <label>Abteilung<select required disabled={fileUploading||fileUploadDone||Boolean(fileDraft.projectId)} value={fileDraft.departmentId} onChange={(e) => setFileDraft({ ...fileDraft, departmentId:e.target.value })}>{scopeDepartments.map((department) => <option key={department.id} value={department.id}>{department.name}{department.is_default ? ' · Standard' : ''}</option>)}</select></label>
        {!portalProjectId && <label>Projekt<select disabled={fileUploading||fileUploadDone} value={fileDraft.projectId} onChange={(e) => {
          const projectId=e.target.value;
          const project=projects.find((item) => item.id===projectId);
          setFileDraft({ ...fileDraft, projectId, departmentId:project?.department_id || fileDraft.departmentId });
        }}><option value="">Direkt beim Kunden</option>{projects.filter((project) => project.customer_id === fileDraft.customerId).map((project) => <option key={project.id} value={project.id}>{project.title}</option>)}</select></label>}
        <label>Titel<input disabled={fileUploading||fileUploadDone} value={fileDraft.title} onChange={(e) => setFileDraft({ ...fileDraft, title:e.target.value })} placeholder="z.B. Final Photos"/></label>
        <label>Typ<select disabled={fileUploading||fileUploadDone} value={fileDraft.kind} onChange={(e) => setFileDraft({ ...fileDraft,files:[],kind:e.target.value as typeof fileDraft.kind })}><option value="document">Dokument</option><option value="image">Bild</option><option value="video">Video</option><option value="gallery">Galerie</option><option value="offer">Offerte</option></select></label>
        <label><span className="hive-field-label"><Paperclip size={14} aria-hidden="true"/> {fileDraft.kind==='image' ? 'Fotos auswählen' : 'Datei auswählen'}</span><input key={fileDraft.kind} required multiple={fileDraft.kind==='image' || fileDraft.kind==='gallery'} disabled={fileUploading || fileUploadDone} type="file" accept={fileDraft.kind==='image' ? 'image/*' : fileDraft.kind==='video' ? 'video/*' : undefined} onChange={(e) => setFileDraft({ ...fileDraft, files:Array.from(e.target.files || []) })}/></label>
        {fileUploadStage==='Upload unterbrochen'&&<p role="alert">Noch ausstehend: {fileDraft.files.map(f=>f.name).join(', ')}</p>}
        {fileDraft.files.length>1 && <p className="hsv-warning">{fileDraft.files.length} Dateien ausgewählt · die Namen bleiben pro Foto erhalten.</p>}
        <p className="hsv-warning">Nach dem Hochladen bleiben alle Medien Entwürfe. Du prüfst Cover, Titel und Downloads vor der Veröffentlichung.</p>
        {(fileUploading || fileUploadDone || fileUploadStage==='Upload unterbrochen') && <div className="hive-file-progress" role="status" aria-live="polite">
          <div className="hive-file-progress-label"><span className="hive-file-spinner" aria-hidden="true"/>{fileUploadStage}</div>
          <strong>{fileUploadPercent}%</strong>
          <progress value={fileUploadPercent} max={100} aria-label="Upload-Fortschritt"/>
          {fileTransferring && <small aria-live="off">{fileUploadRate == null ? 'Upload-Geschwindigkeit wird gemessen …' : `${(fileUploadRate * 8 / 1e6).toFixed(2)} Mbit/s · ${formatStorage(fileUploadRate)}/s · ${fileUploadRate === 0 ? 'Wartet auf Daten' : fileUploadRate >= 625000 ? 'Schneller Upload' : 'Langsamer Upload'}`}</small>}
          <small>{fileUploadDone ? 'Jetzt kannst du die Dateien in der Projektliste bearbeiten und einzeln freigeben.' : `${(fileUploadBytes/1024/1024).toFixed(1)} von ${(fileDraft.files.reduce((sum,file)=>sum+file.size,0)/1024/1024).toFixed(1)} MB übertragen · Bitte diesen Tab offen lassen.`}</small>
        </div>}
        {fileUploadDone ? <button type="button" className="hsv-primary" onClick={()=>{setFileOpen(false);openPortalScope(fileDraft.customerId,fileDraft.projectId);}}>Dateien ansehen <ArrowUpRight size={15}/></button> : <button className="hsv-primary" type="submit" disabled={fileUploading}>{fileUploading ? 'Wird hochgeladen …' : 'Als Entwurf hochladen'} {!fileUploading && <Check size={15}/>}</button>}
      </form>
    </Modal>}

    {productOpen && <Modal title={productDraft.id ? 'Leistung bearbeiten' : 'Neue Leistung'} onClose={() => setProductOpen(false)}>
      <form onSubmit={saveProduct}>
        <label>Name<input required value={productDraft.name} onChange={(e) => setProductDraft({ ...productDraft, name:e.target.value })} placeholder="z.B. Event Video"/></label>
        <label>Beschreibung<textarea rows={3} value={productDraft.description} onChange={(e) => setProductDraft({ ...productDraft, description:e.target.value })}/></label>
        <label>SKU<input value={productDraft.sku} onChange={(e) => setProductDraft({ ...productDraft, sku:e.target.value })} placeholder="VIDEO-EVENT"/></label>
        <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:12}}>
          <label>Preis CHF<input aria-label="Preis CHF" required type="number" min="0" step="0.01" value={productDraft.unitPrice} onChange={(e) => setProductDraft({ ...productDraft, unitPrice:Number(e.target.value) })}/></label>
          <label>Steuersatz %<input type="number" min="0" max="100" step="0.1" value={productDraft.taxRate} onChange={(e) => setProductDraft({ ...productDraft, taxRate:Number(e.target.value) })}/></label>
        </div>
        <label><input type="checkbox" checked={productDraft.active} onChange={(e) => setProductDraft({ ...productDraft, active:e.target.checked })}/> Aktiv</label>
        <button className="hsv-primary" type="submit">Speichern <Check size={15}/></button>
      </form>
    </Modal>}

    {projectWorkspaceOpen && projectWorkspace && <div className="hsv-overlay">
      <div className="hsv-invoice-editor" role="dialog" aria-modal="true" aria-label="Workspace Details">
        <div className="hsv-editorbar">
          <div><small>PROJEKTABLAUF</small><strong>{projectWorkspace.project.title}</strong></div>
          <button className="hsv-icon" onClick={() => setProjectWorkspaceOpen(false)} aria-label="Schliessen"><X size={18}/></button>
        </div>
        <div className="hsv-paper" style={{ maxWidth: 1050 }}>
          <button type="button" className="hsv-primary" onClick={()=>{setProjectWorkspaceOpen(false);openProjectPortal(projectWorkspace.project.id);}}>Projektbereich öffnen <ArrowUpRight size={14}/></button>
          <div className="hsv-cards" style={{ gridTemplateColumns:'repeat(3,minmax(0,1fr))' }}>
            <button type="button"><span>AUFGABEN</span><strong>{projectWorkspace.tasks.length.toString().padStart(2,'0')}</strong><small>{projectWorkspace.tasks.filter((task) => task.status === 'done').length} erledigt</small></button>
            <button type="button"><span>ABGABEN</span><strong>{projectWorkspace.deliverables.length.toString().padStart(2,'0')}</strong><small>{projectWorkspace.deliverables.filter((item) => item.status === 'delivered').length} geliefert</small></button>
            <button type="button"><span>BUDGET</span><strong style={{fontSize:24}}>{money(projectWorkspace.project.budget_rappen)}</strong><small>{projectWorkspace.project.status}</small></button>
          </div>

          <div className="hsv-rowtop" style={{marginTop:28}}><strong>Tasks</strong></div>
          <div className="hsv-table">{projectWorkspace.tasks.map((task) => <div key={task.id}>
            <button className="hsv-letter" onClick={() => void projectWorkspaceAction({
              action:'update_task',
              taskId:task.id,
              status:task.status === 'done' ? 'todo' : 'done',
            }, task.status === 'done' ? 'Task wieder geöffnet.' : 'Task erledigt.')}>{task.status === 'done' ? <Check size={16}/> : '•'}</button>
            <span className="hsv-grow"><strong>{task.title}</strong><small>{({low:'Niedrig',normal:'Normal',high:'Hoch'})[task.priority]} · {stateLabel[task.status]}{task.due_date ? ` · fällig ${shortDate(task.due_date)}` : ''}</small></span>
            {task.status !== 'done' && <button onClick={() => void projectWorkspaceAction({ action:'update_task', taskId:task.id, status: task.status === 'in_progress' ? 'blocked' : 'in_progress' }, 'Task-Status aktualisiert.')}>{task.status === 'in_progress' ? 'Blockieren' : 'Starten'}</button>}
            <button onClick={() => void projectWorkspaceAction({ action:'delete_task', taskId:task.id }, 'Task gelöscht.')}><Trash2 size={15}/></button>
          </div>)}</div>
          <form onSubmit={createProjectTask} className="hsv-branding" style={{marginTop:16}}>
            <label>Neuer Task<input required value={taskDraft.title} onChange={(e) => setTaskDraft({ ...taskDraft, title:e.target.value })} placeholder="z.B. Final Cut exportieren"/></label>
            <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:12}}>
              <label>Priorität<select value={taskDraft.priority} onChange={(e) => setTaskDraft({ ...taskDraft, priority:e.target.value as ProjectTask['priority'] })}><option value="low">Low</option><option value="normal">Normal</option><option value="high">High</option></select></label>
              <label>Fällig<input type="date" value={taskDraft.dueDate} onChange={(e) => setTaskDraft({ ...taskDraft, dueDate:e.target.value })}/></label>
            </div>
            <button className="hsv-primary" type="submit"><Plus size={15}/> Task</button>
          </form>

          <div className="hsv-rowtop" style={{marginTop:34}}><strong>Deliverables</strong></div>
          <div className="hsv-table">{projectWorkspace.deliverables.map((item) => <div key={item.id}>
            <span className="hsv-letter"><FileText size={15}/></span>
            <span className="hsv-grow"><strong>{item.title}</strong><small>{stateLabel[item.status]||item.status}{item.due_date ? ` · fällig ${shortDate(item.due_date)}` : ''}{item.file_id ? ' · Datei verknüpft' : ''}</small></span>
            <button onClick={() => void projectWorkspaceAction({
              action:'update_deliverable',
              deliverableId:item.id,
              status:item.status === 'planned' ? 'in_progress' : item.status === 'in_progress' ? 'review' : item.status === 'review' ? 'approved' : item.status === 'approved' ? 'delivered' : 'delivered',
            }, 'Deliverable aktualisiert.')}>{item.status === 'delivered' ? 'Geliefert' : 'Weiter'}</button>
            <button onClick={() => void projectWorkspaceAction({ action:'delete_deliverable', deliverableId:item.id }, 'Deliverable gelöscht.')}><Trash2 size={15}/></button>
          </div>)}</div>
          <form onSubmit={createProjectDeliverable} className="hsv-branding" style={{marginTop:16}}>
            <label>Neues Deliverable<input required value={deliverableDraft.title} onChange={(e) => setDeliverableDraft({ ...deliverableDraft, title:e.target.value })} placeholder="z.B. Final Campaign Video"/></label>
            <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:12}}>
              <label>Fällig<input type="date" value={deliverableDraft.dueDate} onChange={(e) => setDeliverableDraft({ ...deliverableDraft, dueDate:e.target.value })}/></label>
              <label>Datei<select value={deliverableDraft.fileId} onChange={(e) => setDeliverableDraft({ ...deliverableDraft, fileId:e.target.value })}><option value="">Noch keine</option>{projectWorkspace.files.map((file) => <option key={file.id} value={file.id}>{file.title}</option>)}</select></label>
            </div>
            <button className="hsv-primary" type="submit"><Plus size={15}/> Deliverable</button>
          </form>
        </div>
      </div>
    </div>}

    {inviteOpen && sendConfirmation?.kind !== 'portal' && <Modal title="Portal-Einladung" onClose={() => setInviteOpen(false)}>
      <form onSubmit={createPortalInvite}>
        <label>Kunde<select required value={inviteDraft.customerId} onChange={async (e) => {
          const customerId=e.target.value;
          setInviteDraft({customerId,departmentId:'',email:''});
          const items=await loadScopeDepartments(customerId);
          if(!items)return;
          const departmentId=preferredDepartmentId(items);
          setInviteDraft((current) => ({ ...current, customerId, departmentId, email:portalInviteAddress(customerId, departmentId, items) }));
        }}>{customers.map((customer) => <option key={customer.id} value={customer.id}>{customerName(customer)}</option>)}</select></label>
        <label>Abteilung<select required value={inviteDraft.departmentId} onChange={(e) => {
          const departmentId=e.target.value;
          setInviteDraft({ ...inviteDraft, departmentId, email:portalInviteAddress(inviteDraft.customerId, departmentId, scopeDepartments) });
        }}>{scopeDepartments.map((department) => <option key={department.id} value={department.id}>{department.name}{department.is_default ? ' · Standard' : ''}</option>)}</select></label>
        <label>E-Mail<input required readOnly type="email" value={inviteDraft.email} placeholder="E-Mail in Kunde/Abteilung hinterlegen"/></label>
        <p className="hsv-warning">{!emailEnabled
          ? 'Der E-Mail-Versand ist deaktiviert. Die Einladung wird nur gespeichert.'
          : 'Live-Versand: Die Einladung geht an die E-Mail-Adresse der ausgewählten Abteilung (oder des Kunden). Zum Ändern die Kontaktadresse beim Kunden bearbeiten.'}</p>
        <button className="hsv-primary" type="submit" disabled={!inviteDraft.email||!inviteDraft.departmentId}>{!emailEnabled ? 'Einladung anlegen' : 'Einladung senden'} <Check size={15}/></button>
      </form>
    </Modal>}

    {departmentOpen && departmentCustomer && <div className="hsv-overlay">
      <div className="hsv-invoice-editor" role="dialog" aria-modal="true" aria-label="Workspace Details">
        <div className="hsv-editorbar">
          <div><small>KUNDE / ABTEILUNGEN</small><strong>{customerName(departmentCustomer)}</strong></div>
          <button className="hsv-icon" onClick={() => setDepartmentOpen(false)} aria-label="Schliessen"><X size={18}/></button>
        </div>
        <div className="hsv-paper" style={{maxWidth:950}}>
          <div className="hsv-rowtop"><strong>{departments.length} Abteilungen</strong><small>Portal, Dateien und Ansprechpartner pro Department</small></div>
          <div className="hsv-table">
            {departments.map((department) => <div key={department.id}>
              <span className="hsv-letter">{department.name.charAt(0).toUpperCase()}</span>
              <span className="hsv-grow">
                <strong>{department.name}{department.is_default ? ' · Standard' : ''}</strong>
                <small>{department.code || 'Ohne Code'} · {department.contact_email || 'Keine E-Mail'} · {department.active ? 'aktiv' : 'inaktiv'}</small>
              </span>
              <button onClick={() => editDepartment(department)}>Bearbeiten</button>
              {!department.is_default && <button aria-label="Abteilung löschen" onClick={() => void deleteDepartment(department)}><Trash2 size={15}/></button>}
            </div>)}
          </div>

          <form onSubmit={saveDepartment} className="hsv-branding" style={{marginTop:22}}>
            <span className="auth-kicker">{departmentDraft.id ? 'ABTEILUNG BEARBEITEN' : 'NEUE ABTEILUNG'}</span>
            <label>Name<input required minLength={2} value={departmentDraft.name} onChange={(e) => setDepartmentDraft({ ...departmentDraft, name:e.target.value })} placeholder="z.B. Marketing"/></label>
            <label>Code<input value={departmentDraft.code} onChange={(e) => setDepartmentDraft({ ...departmentDraft, code:e.target.value })} placeholder="MKT"/></label>
            <label>Kontaktperson<input value={departmentDraft.contactName} onChange={(e) => setDepartmentDraft({ ...departmentDraft, contactName:e.target.value })}/></label>
            <label>E-Mail<input type="email" value={departmentDraft.contactEmail} onChange={(e) => setDepartmentDraft({ ...departmentDraft, contactEmail:e.target.value })}/></label>
            <label>Telefon<input value={departmentDraft.contactPhone} onChange={(e) => setDepartmentDraft({ ...departmentDraft, contactPhone:e.target.value })}/></label>
            <div style={{display:'flex',gap:18,flexWrap:'wrap'}}>
              <label><input type="checkbox" checked={departmentDraft.isDefault} onChange={(e) => setDepartmentDraft({ ...departmentDraft, isDefault:e.target.checked })}/> Standardabteilung</label>
              <label><input type="checkbox" checked={departmentDraft.active} onChange={(e) => setDepartmentDraft({ ...departmentDraft, active:e.target.checked })}/> Aktiv</label>
            </div>
            <div style={{display:'flex',gap:10}}>
              <button className="hsv-primary" type="submit">Speichern <Check size={15}/></button>
              {departmentDraft.id && <button className="hsv-outline" type="button" onClick={() => setDepartmentDraft({ id:'', name:'', code:'', contactName:'', contactEmail:'', contactPhone:'', isDefault:false, active:true })}>Neu</button>}
            </div>
          </form>
        </div>
      </div>
    </div>}

    {customerWorkspaceOpen && customerWorkspace && <div className="hsv-overlay">
      <div className="hsv-invoice-editor hive-customer-detail" role="dialog" aria-modal="true" aria-label="Workspace Details">
        <div className="hsv-editorbar">
          <div><small>KUNDENAKTE</small><strong>{customerName(customerWorkspace.customer)}</strong></div>
          <button className="hsv-icon" onClick={() => setCustomerWorkspaceOpen(false)} aria-label="Schliessen"><X size={18}/></button>
        </div>
        <div className="hsv-paper" style={{maxWidth:1100}}>
          <div className="hsv-intro" style={{marginBottom:20}}>
            <span className="hsv-big-logo">{customerName(customerWorkspace.customer).charAt(0).toUpperCase()}</span>
            <div>
              <span>KUNDE</span>
              <h2>{customerName(customerWorkspace.customer)}</h2>
              <p>{[customerWorkspace.customer.email,customerWorkspace.customer.phone,[customerWorkspace.customer.postal_code,customerWorkspace.customer.city].filter(Boolean).join(' ')].filter(Boolean).join(' · ') || 'Keine Kontaktdaten'}</p>
            </div>
          </div>
          <button className="hsv-primary" type="button" onClick={()=>{setCustomerWorkspaceOpen(false);openPortalScope(customerWorkspace.customer.id);}}>Kundenbereich öffnen <ArrowUpRight size={14}/></button>

          <div className="hive-detail-tabs" role="tablist" aria-label="Kundenakte Bereiche" onKeyDown={event=>{
            const keys=['ArrowRight','ArrowLeft','Home','End'];
            if(!keys.includes(event.key))return;
            const buttons=Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>('[role="tab"]'));
            const index=buttons.indexOf(document.activeElement as HTMLButtonElement);
            const next=event.key==='Home'?0:event.key==='End'?buttons.length-1:(index+(event.key==='ArrowRight'?1:-1)+buttons.length)%buttons.length;
            event.preventDefault();buttons[next]?.focus();buttons[next]?.click();
          }}>
            {([['contact','Kontakt'],['projects','Projekte'],['documents','Dokumente'],['activity','Verlauf']] as const).filter(([id])=>id!=='documents'||customerWorkspace.canViewFinance||customerWorkspace.files.length>0).map(([id,label])=><button type="button" key={id} role="tab" tabIndex={customerSection===id?0:-1} id={`customer-tab-${id}`} aria-selected={customerSection===id} aria-controls={`customer-panel-${id}`} onClick={()=>setCustomerSection(id)}>{label}</button>)}
          </div>
          <section role="tabpanel" id="customer-panel-contact" aria-labelledby="customer-tab-contact" hidden={customerSection!=='contact'}>
          <div className="hsv-rowtop" style={{marginBottom:12}}><strong>Kontaktdaten</strong><button className="hsv-outline" onClick={()=>{setCustomerWorkspaceOpen(false);openCustomer(customerWorkspace.customer);}}><Pencil size={14}/> Bearbeiten</button></div>
          <div className="hsv-table hive-contact-fields" style={{marginBottom:24}}>
            {([
              ['Kontaktperson', customerWorkspace.customer.contact_name],
              ['E-Mail', customerWorkspace.customer.email],
              ['Telefon', customerWorkspace.customer.phone],
              ['Adresse', [
                customerWorkspace.customer.address_line1,
                [customerWorkspace.customer.postal_code, customerWorkspace.customer.city].filter(Boolean).join(' '),
                customerWorkspace.customer.country,
              ].filter(Boolean).join(', ')],
              ['Notizen', customerWorkspace.customer.notes],
            ] as Array<[string,string|null|undefined]>)
              .filter(([,value]) => Boolean(value))
              .map(([label,value]) => <div key={label}>
                <span className="hsv-letter"><Users size={14}/></span>
                <span className="hsv-grow"><strong>{label}</strong><small style={{whiteSpace:'pre-wrap'}}>{value}</small></span>
              </div>)}
          </div>

          <div className="hive-customer-metrics">
            <div><span>AKTIVE PROJEKTE</span><strong>{customerWorkspace.metrics.activeProjectCount}</strong><small>{customerWorkspace.metrics.projectCount} total</small></div>
            {customerWorkspace.canViewFinance && <div><span>OFFEN</span><strong style={{fontSize:22}}>{money(customerWorkspace.metrics.openRappen,currency)}</strong><small>Rechnungen</small></div>}
            {customerWorkspace.canViewFinance && <div><span>BEZAHLT</span><strong style={{fontSize:22}}>{money(customerWorkspace.metrics.paidRappen,currency)}</strong><small>Rechnungswert</small></div>}
            {customerWorkspace.canViewFinance && <div><span>PIPELINE</span><strong style={{fontSize:22}}>{money(customerWorkspace.metrics.offerPipelineRappen,currency)}</strong><small>Noch abzurechnen und geplant</small></div>}
            <div><span>DATEIEN</span><strong>{customerWorkspace.metrics.fileCount}</strong><small>{customerWorkspace.metrics.portalMemberCount} Portal-User</small></div>
          </div>

          <div className="hsv-rowtop" style={{marginTop:30}}><strong>Abteilungen</strong></div>
          <div className="hsv-table">{customerWorkspace.departments.map((department) => <div key={department.id}>
            <span className="hsv-letter">{department.name.charAt(0).toUpperCase()}</span>
            <span className="hsv-grow"><strong>{department.name}{department.is_default ? ' · Standard' : ''}</strong><small>{department.contact_name || 'Keine Kontaktperson'} · {department.contact_email || 'Keine E-Mail'} · {department.active ? 'aktiv' : 'inaktiv'}</small></span>
          </div>)}</div>

          </section>
          <section role="tabpanel" id="customer-panel-projects" aria-labelledby="customer-tab-projects" hidden={customerSection!=='projects'}>
          <div className="hsv-rowtop" style={{marginTop:26}}><strong>Projekte</strong></div>
          <div className="hsv-table">{customerWorkspace.projects.length ? customerWorkspace.projects.map((project) => <div key={project.id}>
            <span className="hsv-letter"><BriefcaseBusiness size={15}/></span>
            <span className="hsv-grow"><strong>{project.title}</strong><small>{stateLabel[project.status] || project.status}{project.due_date ? ` · fällig ${shortDate(project.due_date)}` : ''}</small></span>
            <strong>{money(project.budget_rappen)}</strong>
            <button onClick={() => { setCustomerWorkspaceOpen(false); openProjectPortal(project.id); }}>Öffnen</button>
          </div>) : <p className="hsv-empty">Keine Projekte.</p>}</div>

          </section>
          <section role="tabpanel" id="customer-panel-documents" aria-labelledby="customer-tab-documents" hidden={customerSection!=='documents'}>
          {customerWorkspace.canViewFinance && <>
            <div className="hsv-rowtop" style={{marginTop:26}}><strong>Rechnungen</strong></div>
            <div className="hsv-table">{customerWorkspace.invoices.length ? customerWorkspace.invoices.map((invoice) => <div key={invoice.id}>
              <span className="hsv-letter"><CreditCard size={15}/></span>
              <span className="hsv-grow"><strong>{invoice.number_finalized ? invoice.invoice_number : 'Entwurf'}</strong><small>{stateLabel[invoiceState(invoice,day)] || invoice.status} · fällig {shortDate(invoice.due_date)}</small></span>
              <strong>{money(invoice.total_rappen,invoice.currency)}</strong>
            </div>) : <p className="hsv-empty">Keine Rechnungen.</p>}</div>

            <div className="hsv-rowtop" style={{marginTop:26}}><strong>Offerten</strong></div>
            <div className="hsv-table">{customerWorkspace.offers.length ? customerWorkspace.offers.map((offer) => <div key={offer.id}>
              <span className="hsv-letter"><FileText size={15}/></span>
              <span className="hsv-grow"><strong>{offer.offer_number} · {offer.title}</strong><small>{stateLabel[offerState(offer,day)] || offer.status} · gültig bis {shortDate(offer.valid_until)}</small></span>
              <strong>{money(offer.total_rappen)}</strong>
            </div>) : <p className="hsv-empty">Keine Offerten.</p>}</div>
          </>}

          <div className="hsv-rowtop" style={{marginTop:26}}><strong>Dateien</strong></div>
          <div className="hsv-table">{customerWorkspace.files.length ? customerWorkspace.files.map((file) => <div key={file.id}>
            <span className="hsv-letter"><FileText size={15}/></span>
            <span className="hsv-grow"><strong>{file.title}</strong><small>{file.original_filename} · {file.kind} · {file.published_at ? 'Portal' : 'intern'}</small></span>
          </div>) : <p className="hsv-empty">Keine Dateien.</p>}</div>

          </section>
          <section role="tabpanel" id="customer-panel-activity" aria-labelledby="customer-tab-activity" hidden={customerSection!=='activity'}>
          <div className="hsv-rowtop" style={{marginTop:26}}><strong>Aktivität</strong></div>
          {!customerWorkspace.activity.length && <p className="hsv-empty">Noch keine Aktivitäten für diesen Kunden.</p>}
          <div className="hsv-table">{customerWorkspace.activity.slice(0,25).map((item) => <div key={item.id}>
            <span className="hsv-letter"><RefreshCw size={14}/></span>
            <span className="hsv-grow"><strong>{item.summary}</strong><small>{item.event_type} · {item.visibility}</small></span>
            <small>{new Date(item.created_at).toLocaleString('de-CH')}</small>
          </div>)}</div>
          </section>
        </div>
      </div>
    </div>}

    {customerOpen && <Modal title={customerDraft.id ? 'Kunde bearbeiten' : 'Neuer Kunde'} onClose={() => setCustomerOpen(false)}>
      <form onSubmit={saveCustomer}>
        <label>Firma<input autoComplete="organization" value={customerDraft.company} onChange={(e) => setCustomerDraft({ ...customerDraft, company: e.target.value })}/></label>
        <label>Kontaktperson<input autoComplete="name" value={customerDraft.contactName} onChange={(e) => setCustomerDraft({ ...customerDraft, contactName: e.target.value })}/></label>
        <label>E-Mail<input type="email" inputMode="email" autoComplete="email" value={customerDraft.email} onChange={(e) => setCustomerDraft({ ...customerDraft, email: e.target.value })}/></label>
        <label>Telefon<input type="tel" inputMode="tel" autoComplete="tel" value={customerDraft.phone} onChange={(e) => setCustomerDraft({ ...customerDraft, phone: e.target.value })}/></label>
        <label>Adresse<input autoComplete="street-address" value={customerDraft.addressLine1} onChange={(e) => setCustomerDraft({ ...customerDraft, addressLine1: e.target.value })}/></label>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 2fr', gap: 12 }}><label>PLZ<input inputMode="numeric" autoComplete="postal-code" value={customerDraft.postalCode} onChange={(e) => setCustomerDraft({ ...customerDraft, postalCode: e.target.value })}/></label><label>Ort<input autoComplete="address-level2" value={customerDraft.city} onChange={(e) => setCustomerDraft({ ...customerDraft, city: e.target.value })}/></label></div>
        <label>Land<input autoComplete="country-name" value={customerDraft.country} onChange={(e) => setCustomerDraft({ ...customerDraft, country: e.target.value })}/></label>
        <label>Notiz<textarea rows={3} value={customerDraft.notes} onChange={(e) => setCustomerDraft({ ...customerDraft, notes: e.target.value })}/></label>
        <button className="hsv-primary" type="submit">Speichern <Check size={15}/></button>
      </form>
    </Modal>}

    {projectOpen && <Modal className="hive-project-dialog" title={projectDraft.id ? 'Projekt bearbeiten' : 'Neues Projekt'} onClose={() => setProjectOpen(false)}>
      <form className="hive-project-form" onSubmit={saveProject}>
        {!projectDraft.id && <>
          <label>Kunde<select required value={projectDraft.customerId} onChange={async (e) => {
            const customerId=e.target.value;
            setProjectDraft(current=>({...current,customerId,departmentId:''}));
            const items=await loadScopeDepartments(customerId);
            if(!items)return;
            setProjectDraft((current) => ({ ...current, customerId, departmentId:preferredDepartmentId(items) }));
          }}>{customers.map((customer) => <option key={customer.id} value={customer.id}>{customerName(customer)}</option>)}</select></label>
          <label>Abteilung<select required value={projectDraft.departmentId} onChange={(e) => setProjectDraft({ ...projectDraft, departmentId:e.target.value })}>{scopeDepartments.map((department) => <option key={department.id} value={department.id}>{department.name}{department.is_default ? ' · Standard' : ''}</option>)}</select></label>
        </>}
        <label className="hive-project-form-wide">Projektname<input required maxLength={180} value={projectDraft.title} onChange={(e) => setProjectDraft({ ...projectDraft, title: e.target.value })}/></label>
        <label>Status<select value={projectDraft.status} onChange={(e) => setProjectDraft({ ...projectDraft, status: e.target.value as Project['status'] })}><option value="planning">Geplant</option><option value="active">In Arbeit</option><option value="on_hold">Pausiert</option><option value="completed">Abgeschlossen</option></select></label>
        <label>Budget CHF<input type="number" min="0" step="0.01" value={projectDraft.budget} onChange={(e) => setProjectDraft({ ...projectDraft, budget: Number(e.target.value) })}/></label>
        <label className="hive-project-form-wide">Beschreibung<textarea rows={3} maxLength={6000} value={projectDraft.description} onChange={(e) => setProjectDraft({ ...projectDraft, description: e.target.value })}/></label>
        <div className="hive-project-dates hive-project-form-wide"><label>Start<input type="date" value={projectDraft.startDate} onChange={(e) => setProjectDraft({ ...projectDraft, startDate: e.target.value })}/></label><label>Fällig<input type="date" min={projectDraft.startDate} value={projectDraft.dueDate} onChange={(e) => setProjectDraft({ ...projectDraft, dueDate: e.target.value })}/></label></div>
        <button className="hsv-primary" type="submit">Speichern <Check size={15}/></button>
      </form>
    </Modal>}

    {offerHistoryOpen && offerHistoryOffer && <Modal
      title={offerHistoryOffer.offer_number}
      onClose={() => setOfferHistoryOpen(false)}
    >
      <div className="hive-invoice-history-summary">
        <div><span>Status</span><strong>{stateLabel[offerState(offerHistoryOffer,day)] || offerHistoryOffer.status}</strong></div>
        <div><span>Betrag</span><strong>{money(offerHistoryOffer.total_rappen)}</strong></div>
        <div><span>Gültig bis</span><strong>{shortDate(offerHistoryOffer.valid_until)}</strong></div>
      </div>
      {offerHistoryInvoice && <div className="hive-history-linked">
        <FileText size={16}/>
        <div>
          <strong>In Rechnung umgewandelt</strong>
          <small>{offerHistoryInvoice.number_finalized ? offerHistoryInvoice.invoice_number : 'Rechnungsentwurf'} · {stateLabel[offerHistoryInvoice.status] || offerHistoryInvoice.status}</small>
        </div>
        <button type="button" onClick={() => { setOfferHistoryOpen(false); openDocument('invoice',offerHistoryInvoice.id); }}>Rechnung öffnen</button>
      </div>}
      <div className="hive-invoice-history" aria-busy={offerHistoryBusy}>
        {offerHistoryBusy && <div className="hive-history-loading"><RefreshCw size={16}/><span>Verlauf wird geladen …</span></div>}
        {!offerHistoryBusy && !offerHistoryEvents.length && <p className="hsv-empty">Noch keine Audit-Ereignisse.</p>}
        {!offerHistoryBusy && offerHistoryEvents.map((event) => {
          const label:Record<string,string> = {
            created:'Offerte erstellt',
            updated:'Offerte geändert',
            shared:'Im Kundenportal freigegeben',
            emailed:'Offerte versendet',
            accepted:'Offerte angenommen',
            withdrawn:'Offerte zurückgezogen',
            converted:'In Rechnung umgewandelt',
          };
          const invoiceId = typeof event.details?.invoice_id === 'string' ? event.details.invoice_id : '';
          return <div className={`hive-history-event history-${event.kind}`} key={event.id}>
            <span className="hive-history-dot"/>
            <div>
              <strong>{label[event.kind] || event.kind.replaceAll('_',' ')}</strong>
              <small>{new Date(event.created_at).toLocaleString('de-CH')}</small>
              {invoiceId && <p>Rechnungs-ID: {invoiceId.slice(0,8)}…</p>}
            </div>
          </div>;
        })}
      </div>
      {!!offerSendAttempts.length && <details className="hive-history-tech">
        <summary>Versandtechnik · {offerSendAttempts.length} Versuch{offerSendAttempts.length === 1 ? '' : 'e'}</summary>
        {offerSendAttempts.map((attempt) => <div key={attempt.id}>
          <span>{attempt.state === 'sent' ? 'Erfolgreich' : attempt.state === 'failed' ? 'Fehlgeschlagen' : 'Status wird geprüft'}</span>
          <small>{new Date(attempt.created_at).toLocaleString('de-CH')}{attempt.completed_at ? ` → ${new Date(attempt.completed_at).toLocaleString('de-CH')}` : ' · sicher erneut versuchbar'}</small>
        </div>)}
      </details>}
    </Modal>}

    {invoiceHistoryOpen && invoiceHistoryInvoice && <Modal
      title={invoiceHistoryInvoice.number_finalized ? invoiceHistoryInvoice.invoice_number : 'Rechnungsentwurf'}
      onClose={() => setInvoiceHistoryOpen(false)}
    >
      <div className="hive-invoice-history-summary">
        <div><span>Status</span><strong>{stateLabel[invoiceState(invoiceHistoryInvoice,day)] || invoiceHistoryInvoice.status}</strong></div>
        <div><span>Betrag</span><strong>{money(invoiceHistoryInvoice.total_rappen, invoiceHistoryInvoice.currency)}</strong></div>
        <div><span>Fällig</span><strong>{shortDate(invoiceHistoryInvoice.due_date)}</strong></div>
      </div>
      {!invoiceHistoryBusy && invoiceDocumentAudit && <div className="hive-invoice-document-audit">
        <div><FileText size={16}/><span>Persistierter PDF-Snapshot</span></div>
        <strong>v{invoiceDocumentAudit.version} · unveränderlich</strong>
        <small>{invoiceDocumentAudit.filename}</small>
        <small>{(invoiceDocumentAudit.bytes / 1024).toFixed(1)} KB · SHA-256 {invoiceDocumentAudit.sha256.slice(0,12)}… · {new Date(invoiceDocumentAudit.created_at).toLocaleString('de-CH')}</small>
      </div>}
      {!invoiceHistoryBusy && invoiceHistoryInvoice.number_finalized && !invoiceDocumentAudit && <p className="hive-document-pending">PDF-Snapshot wird beim ersten PDF-Download oder Versand dauerhaft erstellt.</p>}
      <div className="hive-invoice-history" aria-busy={invoiceHistoryBusy}>
        {invoiceHistoryBusy && <div className="hive-history-loading"><RefreshCw size={16}/><span>Verlauf wird geladen …</span></div>}
        {!invoiceHistoryBusy && !invoiceHistoryEvents.length && <p className="hsv-empty">Noch keine Audit-Ereignisse.</p>}
        {!invoiceHistoryBusy && invoiceHistoryEvents.map((event) => {
          const label:Record<string,string> = {
            created:'Entwurf erstellt',
            updated:'Entwurf geändert',
            issued:'Rechnung ausgestellt',
            downloaded:'PDF erzeugt',
            sent:'Rechnung versendet',
            resent:'Rechnung erneut versendet',
            paid:'Als bezahlt markiert',
            cancelled:'Rechnung storniert',
            send_failed:'Versand fehlgeschlagen',
            reminder_sent:'Zahlungserinnerung versendet',
          };
          const status = typeof event.details?.status === 'string' ? event.details.status : '';
          const number = typeof event.details?.invoice_number === 'string' ? event.details.invoice_number : '';
          return <div className={`hive-history-event history-${event.kind}`} key={event.id}>
            <span className="hive-history-dot"/>
            <div>
              <strong>{label[event.kind] || event.kind.replaceAll('_',' ')}</strong>
              <small>{new Date(event.created_at).toLocaleString('de-CH')}</small>
              {(event.recipient || status || number) && <p>
                {event.recipient ? `Empfänger: ${event.recipient}` : ''}
                {event.recipient && (status || number) ? ' · ' : ''}
                {number ? number : status ? `Status: ${stateLabel[status] || status}` : ''}
              </p>}
            </div>
          </div>;
        })}
      </div>
      {!!invoiceSendAttempts.length && <details className="hive-history-tech">
        <summary>Versandtechnik · {invoiceSendAttempts.length} Versuch{invoiceSendAttempts.length === 1 ? '' : 'e'}</summary>
        {invoiceSendAttempts.map((attempt) => <div key={attempt.id}>
          <span>{attempt.state === 'sent' ? 'Erfolgreich' : attempt.state === 'failed' ? 'Fehlgeschlagen' : 'Läuft'}</span>
          <small>{new Date(attempt.created_at).toLocaleString('de-CH')}{attempt.completed_at ? ` → ${new Date(attempt.completed_at).toLocaleString('de-CH')}` : ''}</small>
        </div>)}
      </details>}
    </Modal>}

    {invoiceOpen && <DocumentEditor showUnit onSubmit={createInvoice} saveLabel={invoiceDraft.id ? 'Änderungen speichern' : 'Rechnungsentwurf erstellen'} title={invoiceDraft.id ? 'Rechnung bearbeiten' : 'Rechnung erstellen'} lines={invoiceDraft.lines} total={invoiceTotal} taxRate={invoiceDraft.taxRate} onClose={() => setInvoiceOpen(false)}
      summaryFields={<label>Steuersatz %<input type="number" min="0" max="100" step="0.1" value={invoiceDraft.taxRate} onChange={(e) => setInvoiceDraft({ ...invoiceDraft, taxRate: Number(e.target.value) })}/></label>}
      notes={<label className="hive-document-wide">Notiz<textarea rows={2} maxLength={4000} value={invoiceDraft.notes} onChange={(e) => setInvoiceDraft({ ...invoiceDraft, notes: e.target.value })}/></label>}
      catalog={products.some((product) => product.active) && <label className="hive-document-wide">Leistung hinzufügen<select defaultValue="" onChange={(e) => { if (e.target.value) addProductToInvoice(e.target.value); e.currentTarget.value=''; }}><option value="">Aus Katalog wählen…</option>{products.filter((product) => product.active).map((product) => <option key={product.id} value={product.id}>{product.name} · {money(product.unit_price_rappen)}</option>)}</select></label>}
      onAddLine={() => setInvoiceDraft({ ...invoiceDraft, lines: [...invoiceDraft.lines, { description: '', quantity: 1, unitPrice: 0, unit: 'h' }] })}
      onLineChange={(index, line) => setInvoiceDraft({ ...invoiceDraft, lines: invoiceDraft.lines.map((current, i) => i === index ? line : current) })}
      onLineDelete={(index) => setInvoiceDraft({ ...invoiceDraft, lines: invoiceDraft.lines.filter((_, i) => i !== index) })}>
      <>
        <label>Kunde<select required value={invoiceDraft.customerId} onChange={(e) => setInvoiceDraft({ ...invoiceDraft, customerId: e.target.value, projectId: '' })}>{customers.map((customer) => <option key={customer.id} value={customer.id}>{customerName(customer)}</option>)}</select></label>
        <label>Projekt<select value={invoiceDraft.projectId} onChange={(e) => setInvoiceDraft({ ...invoiceDraft, projectId: e.target.value })}><option value="">Kein Projekt</option>{projects.filter((project) => project.customer_id === invoiceDraft.customerId).map((project) => <option key={project.id} value={project.id}>{project.title}</option>)}</select></label>
        <div className="hive-document-field-pair"><label>Datum<input required type="date" value={invoiceDraft.issueDate} onChange={(e) => setInvoiceDraft({ ...invoiceDraft, issueDate: e.target.value })}/></label><label>Fällig<input required type="date" min={invoiceDraft.issueDate} value={invoiceDraft.dueDate} onChange={(e) => setInvoiceDraft({ ...invoiceDraft, dueDate: e.target.value })}/></label></div>
      </>
    </DocumentEditor>}

    {offerOpen && <DocumentEditor onSubmit={createOffer} saveLabel={offerDraft.id ? 'Änderungen speichern' : 'Offertenentwurf erstellen'} title={offerDraft.id ? 'Offerte bearbeiten' : 'Offerte erstellen'} lines={offerDraft.lines} total={offerTotal} taxRate={offerDraft.taxRate} onClose={() => setOfferOpen(false)}
      summaryFields={<label>Steuersatz %<input type="number" min="0" max="100" step="0.1" value={offerDraft.taxRate} onChange={(e) => setOfferDraft({ ...offerDraft, taxRate: Number(e.target.value) })}/></label>}
      notes={<><label className="hive-document-wide">Weitere Informationen<textarea rows={3} maxLength={4000} value={offerDraft.notes} onChange={(e) => setOfferDraft({ ...offerDraft, notes: e.target.value })} placeholder="Optionale Hinweise zur Offerte"/></label><label className="hive-document-wide">Bedingungen<textarea required minLength={20} maxLength={8000} rows={7} value={offerDraft.terms} onChange={(e) => setOfferDraft({ ...offerDraft, terms: e.target.value })} placeholder="Zusatzstunden, Reisekosten, Korrekturen und weitere Vereinbarungen"/></label></>}
      catalog={products.some((product) => product.active) && <label className="hive-document-wide">Leistung hinzufügen<select defaultValue="" onChange={(e) => { if (e.target.value) addProductToOffer(e.target.value); e.currentTarget.value=''; }}><option value="">Aus Katalog wählen…</option>{products.filter((product) => product.active).map((product) => <option key={product.id} value={product.id}>{product.name} · {money(product.unit_price_rappen)}</option>)}</select></label>}
      onAddLine={() => setOfferDraft({ ...offerDraft, lines: [...offerDraft.lines, { description: '', quantity: 1, unitPrice: 0 }] })}
      onLineChange={(index, line) => setOfferDraft({ ...offerDraft, lines: offerDraft.lines.map((current, i) => i === index ? line : current) })}
      onLineDelete={(index) => setOfferDraft({ ...offerDraft, lines: offerDraft.lines.filter((_, i) => i !== index) })}>
      <>
        <label>Kunde<select required value={offerDraft.customerId} onChange={(e) => setOfferDraft({ ...offerDraft, customerId: e.target.value, projectId: '' })}>{customers.map((customer) => <option key={customer.id} value={customer.id}>{customerName(customer)}</option>)}</select></label>
        <label>Projekt<select value={offerDraft.projectId} onChange={(e) => setOfferDraft({ ...offerDraft, projectId: e.target.value })}><option value="">Kein Projekt</option>{projects.filter((project) => project.customer_id === offerDraft.customerId).map((project) => <option key={project.id} value={project.id}>{project.title}</option>)}</select></label>
        <label>Titel<input required minLength={2} maxLength={200} value={offerDraft.title} onChange={(e) => setOfferDraft({ ...offerDraft, title: e.target.value })}/></label>
        <div className="hive-document-field-pair"><label>Datum<input required type="date" value={offerDraft.issueDate} onChange={(e) => setOfferDraft({ ...offerDraft, issueDate: e.target.value })}/></label><label>Gültig bis<input required type="date" min={offerDraft.issueDate} value={offerDraft.validUntil} onChange={(e) => setOfferDraft({ ...offerDraft, validUntil: e.target.value })}/></label></div>
      </>
    </DocumentEditor>}
  </div>;
}

function Modal({ title, onClose, children, className = '' }: { title: string; onClose: () => void; children: React.ReactNode; className?: string }) {
  return <div className="hsv-overlay" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
    <div className={`hsv-dialog ${className}`} role="dialog" aria-modal="true" aria-label={title}>
      <button type="button" className="hsv-close" aria-label="Schliessen" onClick={onClose}><X size={18}/></button>
      <span>HIVE CRM</span><h2>{title}</h2>{children}
    </div>
  </div>;
}
