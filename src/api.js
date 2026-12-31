const API = 'https://api.github.com';
const MAX = 2 * 1024 * 1024;
const userName = /^[a-z\d](?:[a-z\d-]{0,38})$/i;
const repoName = /^[a-z\d_.-]{1,100}$/i;
export class ApiError extends Error {
  constructor(status, code, message, retry) { super(message); this.status = status; this.code = code; this.retry = retry; }
}
const bad = message => { throw new ApiError(400, 'invalid_request', message); };
const field = (o, ...keys) => Object.fromEntries(keys.map(k => [k, o?.[k] ?? null]));
const user = o => field(o, 'login','id','name','bio','avatar_url','html_url','company','location','blog','public_repos','public_gists','followers','following','created_at','updated_at','type');
const repo = o => ({ ...field(o,'id','name','full_name','description','html_url','homepage','language','topics','stargazers_count','forks_count','watchers_count','open_issues_count','default_branch','created_at','updated_at','pushed_at','archived','fork','visibility'), license: o?.license?.spdx_id ?? null, owner: field(o?.owner,'login','html_url','avatar_url') });
const issue = o => ({ ...field(o,'number','title','body','state','html_url','created_at','updated_at','closed_at','comments','merged_at','draft','additions','deletions','changed_files'), author: field(o?.user,'login','html_url','avatar_url'), labels: (o?.labels ?? []).map(l => field(l,'name','color','description')), is_pull_request: Boolean(o?.pull_request || o?.merged_at || o?.head) });
const comment = o => ({ ...field(o,'id','body','html_url','created_at','updated_at','author_association'), author:field(o?.user,'login','html_url','avatar_url') });
const commit = o => ({ sha:o.sha, html_url:o.html_url, message:o.commit?.message ?? null, author:o.author?.login ?? null, date:o.commit?.author?.date ?? null });
const event = o => ({ ...field(o,'id','type','created_at','public'), actor:o.actor?.login ?? null, repository:o.repo?.name ?? null });
const list = map => (d, p, r) => ({ items:d.map(map), page:p.page, per_page:p.per_page, has_next:/rel="next"/.test(r.headers.get('link') || '') });
const search = map => (d,p,r) => ({ total_count:d.total_count,incomplete_results:d.incomplete_results, ...list(map)(d.items,p,r) });
const raw = (d,p,r) => d;

// Parse only the public contribution table and its paired tooltips; never infer
// a day or a count from events, private data, or color intensity.
export function parseCalendar(html, year) {
 const attr=(tag,key)=>new RegExp('(?:^|\\s)'+key+'="([^"]+)"').exec(tag)?.[1];
 const counts=new Map();
 for(const m of html.matchAll(/<tool-tip\b([^>]*)>([\s\S]*?)<\/tool-tip>/gi)){
  const id=attr(m[1],'for');
  if(!id||!id.startsWith('contribution-day-component-'))continue;
  const txt=m[2].replace(/<[^>]*>/g,'').trim();
  const n=/^No contributions?\b/i.test(txt)?0:Number((/^([\d,]+)\s+contributions?\b/i.exec(txt)?.[1]??'NaN').replaceAll(',',''));
  if(Number.isSafeInteger(n)&&n>=0){if(counts.has(id))throw new ApiError(502,'calendar_unavailable','GitHub calendar contains duplicate tooltips');counts.set(id,n);}
 }
 const days=[],seenIds=new Set();
 for(const m of html.matchAll(/<td\b[^>]*\bdata-date="[^"]+"[^>]*>/gi)){
  const tag=m[0],date=attr(tag,'data-date'),id=attr(tag,'id'),level=Number(attr(tag,'data-level'));
  if(!/^\d{4}-\d{2}-\d{2}$/.test(date||'')||!id||!id.startsWith('contribution-day-component-'))continue;
  if(seenIds.has(id))throw new ApiError(502,'calendar_unavailable','GitHub calendar contains duplicate day identifiers');seenIds.add(id); const count=counts.get(id);
  if(!Number.isSafeInteger(count)||!Number.isInteger(level)||level<0||level>4||(level===0)!==(count===0))throw new ApiError(502,'calendar_unavailable','GitHub calendar day details are unavailable');
  days.push({date,count,level});
 }
 days.sort((a,b)=>a.date.localeCompare(b.date));
 const heading=/<h2\b[^>]*id="js-contribution-activity-description"[^>]*>([\s\S]*?)<\/h2>/i.exec(html)?.[1]??'';
 const totalText=/([\d,]+)\s+contributions?\b/i.exec(heading.replace(/<[^>]*>/g,'').replace(/\s+/g,' ').trim());
 const expected=totalText?Number(totalText[1].replaceAll(',','')):NaN;
 const sum=days.reduce((a,d)=>a+d.count,0);
 // GitHub's default rolling calendar starts at the preceding Sunday. It can
 // include up to six leading days in addition to an inclusive year (366/367).
 // Explicit calendar years must still contain exactly Jan 1 through Dec 31.
 const maxDays=year?366:373;
 if(days.length<365||days.length>maxDays||!Number.isSafeInteger(expected)||expected<0)throw new ApiError(502,'calendar_unavailable','GitHub calendar could not be verified; no estimated counts are returned');
 for(let i=0;i<days.length;i++){
  const t=Date.parse(days[i].date+'T00:00:00Z');
  if(!Number.isFinite(t)||new Date(t).toISOString().slice(0,10)!==days[i].date||(i&&t-Date.parse(days[i-1].date+'T00:00:00Z')!==86400000))throw new ApiError(502,'calendar_unavailable','GitHub calendar dates are incomplete or duplicated');
 }
 if(year&&(days[0].date!==year+'-01-01'||days.at(-1).date!==year+'-12-31'))throw new ApiError(502,'calendar_unavailable','GitHub returned an unexpected calendar year');
 const today=new Date().toISOString().slice(0,10);
 const past=days.filter(d=>d.date<=today);
 let streak=0,longest=0;for(const d of past){streak=d.count?streak+1:0;longest=Math.max(longest,streak);}
 let i=past.length-1;
 if(i>=0&&past[i].date===today&&past[i].count===0)i--;
 const cutoff=Date.parse(today+'T00:00:00Z')-86400000;
 let current=0;if(i>=0&&Date.parse(past[i].date+'T00:00:00Z')>=cutoff){for(;i>=0&&past[i].count>0;i--)current++;}
 return {year:year??null,total_contributions:sum,reported_total_contributions:expected,total_matches_daily_counts:sum===expected,active_days:past.filter(d=>d.count>0).length,longest_streak:longest,current_streak:year&&Number(year)<Number(today.slice(0,4))?null:current,from:days[0].date,to:days.at(-1).date,days,source:'GitHub public profile contribution calendar',fetched_at:new Date().toISOString()};
}

export const ROUTES = [
 { path:'/users/{username}', upstream:'/users/{username}', title:'Public profile', sample:'octocat', map:user },
 { path:'/users/{username}/contributions', upstream:'/users/{username}/contributions', title:'Public contribution calendar', sample:'octocat', calendar:true,map:raw },
 { path:'/users/{username}/repos', upstream:'/users/{username}/repos', title:'Public repositories', sample:'octocat', page:true, fixed:{type:'owner',sort:'updated',direction:'desc'}, map:list(repo) },
 { path:'/users/{username}/events', upstream:'/users/{username}/events/public', title:'Recent public events', sample:'octocat', page:true,map:list(event) },
 { path:'/repos/{owner}/{repo}', upstream:'/repos/{owner}/{repo}', title:'Repository overview', sample:'ravisha-exe/github-reach-api',map:repo },
 { path:'/repos/{owner}/{repo}/readme', upstream:'/repos/{owner}/{repo}/readme', title:'README as plain Markdown', sample:'ravisha-exe/github-reach-api',text:true,map:(d)=>({markdown:d}) },
 { path:'/repos/{owner}/{repo}/languages', upstream:'/repos/{owner}/{repo}/languages', title:'Languages by bytes', sample:'ravisha-exe/github-reach-api',map:raw },
 { path:'/repos/{owner}/{repo}/issues', upstream:'/repos/{owner}/{repo}/issues', title:'Issues (and PR entries)', sample:'ravisha-exe/github-reach-api',page:true,state:true,map:list(issue) },
 { path:'/repos/{owner}/{repo}/issues/{number}', upstream:'/repos/{owner}/{repo}/issues/{number}', title:'Issue detail', sample:'octocat/Hello-World/7',map:issue },
 { path:'/repos/{owner}/{repo}/issues/{number}/comments', upstream:'/repos/{owner}/{repo}/issues/{number}/comments', title:'Issue or PR conversation comments', sample:'octocat/Hello-World/7',page:true,map:list(comment) },
 { path:'/repos/{owner}/{repo}/pulls', upstream:'/repos/{owner}/{repo}/pulls', title:'Pull requests', sample:'ravisha-exe/github-reach-api',page:true,state:true,map:list(issue) },
 { path:'/repos/{owner}/{repo}/pulls/{number}', upstream:'/repos/{owner}/{repo}/pulls/{number}', title:'Pull request detail', sample:'octocat/Hello-World/1',map:issue },
 { path:'/repos/{owner}/{repo}/pulls/{number}/comments', upstream:'/repos/{owner}/{repo}/pulls/{number}/comments', title:'Pull request review comments', sample:'octocat/Hello-World/1',page:true,map:list(comment) },
 { path:'/repos/{owner}/{repo}/commits', upstream:'/repos/{owner}/{repo}/commits', title:'Recent commits', sample:'ravisha-exe/github-reach-api',page:true,map:list(commit) },
 { path:'/search/repositories', upstream:'/search/repositories',title:'Search public repositories',sample:'topic:competitive-programming',page:true,search:true,map:search(repo) },
 { path:'/search/users', upstream:'/search/users',title:'Search public user profiles',sample:'octocat',page:true,search:true,map:search(user) },
 { path:'/search/issues', upstream:'/search/issues',title:'Search public issues and pull requests',sample:'repo:octocat/Hello-World',page:true,search:true,map:search(issue) }
];
export function resolve(pathname, params) {
 const parts=pathname.replace(/^\/api\/v1\//,'').replace(/\/$/,'').split('/');
 if (!pathname.startsWith('/api/v1/')) return null;
 for(const route of ROUTES){
 const pat=route.path.slice(1).split('/');
 if(pat.length !== parts.length || pat.some((p,i)=>!p.startsWith('{') && p !== parts[i])) continue;
 const values={};
 pat.forEach((p,i)=>{
  if(!p.startsWith('{')) return;
  const k=p.slice(1,-1);
  let v; try{v=decodeURIComponent(parts[i]);}catch{bad('Invalid URL encoding');}
  if ((k==='username'||k==='owner') && !userName.test(v)) bad('Invalid GitHub username or owner');
  if(k==='repo' && (!repoName.test(v)||v==='.'||v==='..')) bad('Invalid repository name');
  if(k==='number' && (!/^[1-9]\d{0,9}$/.test(v))) bad('Issue/PR number must be a positive integer');
  values[k]=v;
 });
 const accepted=new Set([...(route.page?['page','per_page']:[]),...(route.search?['q']:[]),...(route.state?['state']:[]),...(route.calendar?['year']:[])]);
 for(const k of params.keys()){if(!accepted.has(k)||params.getAll(k).length!==1)bad('Unknown or duplicated query parameter: '+k);}
 const query={};
 if(route.page){for(const [k,d,max] of [['page',1,100],['per_page',10,50]]){const v=params.get(k)??String(d); if(!/^\d+$/.test(v)||+v<1||+v>max)bad(k+' must be 1-'+max); query[k]=+v;}}
 if(route.state){const v=params.get('state')??'open'; if(!['open','closed','all'].includes(v))bad('state must be open, closed or all'); query.state=v;}
 if(route.search){const q=(params.get('q')??'').trim(); if(!q||q.length>256||/[\x00-\x1f]/.test(q))bad('q must contain 1-256 printable characters'); query.q=q;}
 if(route.calendar){const year=params.get('year');if(year&&(!/^\d{4}$/.test(year)||+year<2008||+year>new Date().getUTCFullYear()))bad('year must be 2008 through the current year');if(year)query.year=year;const url=new URL('/users/'+encodeURIComponent(values.username)+'/contributions','https://github.com');if(year){url.searchParams.set('from',year+'-01-01');url.searchParams.set('to',year+'-12-31');}return {route,url,query};}
 const url=new URL(route.upstream.replace(/\{(\w+)\}/g,(_,k)=>encodeURIComponent(values[k])), API);
 for(const [k,v] of Object.entries({...route.fixed,...query})) url.searchParams.set(k,String(v));
 return {route,url,query};
 }
 return null;
}
async function bounded(response) {
 const bytes=Number(response.headers.get('content-length')||0);
 if(bytes>MAX){ try{await response.body?.cancel();}catch{} throw new ApiError(413,'upstream_too_large','Public resource exceeds the 2 MB response limit'); }
 if(!response.body)return '';
 const reader=response.body.getReader(), decoder=new TextDecoder(); let len=0,text='';
 try{while(true){const x=await reader.read();if(x.done)break;len+=x.value.byteLength;if(len>MAX){await reader.cancel();throw new ApiError(413,'upstream_too_large','Public resource exceeds the 2 MB response limit');}text+=decoder.decode(x.value,{stream:true});}return text+decoder.decode();}
 finally{reader.releaseLock();}
}
function retryDelay(r) {
 const v=Number(r.headers.get('retry-after'));if(Number.isFinite(v)&&v>0)return Math.ceil(v);
 const reset=Number(r.headers.get('x-ratelimit-reset')); return reset>0?Math.max(1,Math.ceil(reset-Date.now()/1000)):60;
}
export async function upstream(spec, fetcher=fetch, credentials={}) {
 try{
 if(spec.route.calendar){
 const r=await fetcher(spec.url,{headers:{accept:'text/html','accept-language':'en-US,en;q=0.9','user-agent':'GitHub Reach API public dashboard'},signal:AbortSignal.timeout(10000),redirect:'manual'});
 if(r.status===404)throw new ApiError(404,'not_found','Public GitHub profile was not found');
 if(r.status===429)throw new ApiError(429,'upstream_rate_limited','GitHub calendar rate limit reached. Retry later.',retryDelay(r));
 if(!r.ok)throw new ApiError(502,'calendar_unavailable','GitHub public calendar is temporarily unavailable');
 return parseCalendar(await bounded(r),spec.query.year);
 }
 const headers={'accept':spec.route.text?'application/vnd.github.raw+json':'application/vnd.github+json','user-agent':'github-reach-api/1.0','x-github-api-version':'2022-11-28'};
 const {clientId,clientSecret}=credentials;
 if(clientId||clientSecret){
  if(!clientId||!clientSecret||!(/^[A-Za-z0-9_]+$/.test(clientId))||!(/^[A-Za-z0-9_]+$/.test(clientSecret)))throw new ApiError(503,'upstream_configuration','GitHub public-data credential is incomplete or invalid');
  headers.authorization='Basic '+btoa(clientId+':'+clientSecret);
 }
 const signal=AbortSignal.timeout(8000);
 let url=spec.url,r;
 for(let i=0;i<3;i++){
  r=await fetcher(url,{headers,signal,redirect:'manual'});
  if(![301,302,307,308].includes(r.status))break;
  const next=new URL(r.headers.get('location')||'/',url);
  if(next.origin!==API||next.username||next.password) throw new ApiError(502,'unsafe_redirect','GitHub returned an unexpected redirect');
  await r.body?.cancel();url=next;
 }
 if(!r.ok){
  let message='';try{message=(JSON.parse(await bounded(r))).message??'';}catch{}
  if(r.status===429||(r.status===403&&(r.headers.get('x-ratelimit-remaining')==='0'||r.headers.has('retry-after')||/rate limit|abuse/i.test(message))))throw new ApiError(429,'upstream_rate_limited','GitHub rate limit reached. Retry later.',retryDelay(r));
  if(r.status===404)throw new ApiError(404,'not_found','Public GitHub resource was not found');
  if(r.status===422)throw new ApiError(422,'upstream_validation','GitHub rejected this query');
  if(r.status===403)throw new ApiError(403,'upstream_forbidden','GitHub does not permit this public request');
  throw new ApiError(502,'upstream_error','GitHub could not complete the request');
 }
 const text=await bounded(r);
 return spec.route.map(spec.route.text?text:JSON.parse(text),spec.query,r);
 }catch(err){
 if(err instanceof ApiError)throw err;
 if(err?.name==='TimeoutError'||err?.name==='AbortError')throw new ApiError(504,'upstream_timeout','GitHub did not respond in time');
 throw new ApiError(502,'upstream_error','GitHub returned an unavailable or unreadable response');
 }
}
export function openapi(){
 const paths={};
 for(const r of ROUTES){
 const parameters=[...[...r.path.matchAll(/\{(\w+)\}/g)].map(m=>({name:m[1],in:'path',required:true,schema:{type:m[1]==='number'?'integer':'string'}})),...(r.page?[{name:'page',in:'query',schema:{type:'integer',minimum:1,maximum:100,default:1}},{name:'per_page',in:'query',schema:{type:'integer',minimum:1,maximum:50,default:10}}]:[]),...(r.state?[{name:'state',in:'query',schema:{type:'string',enum:['open','closed','all'],default:'open'}}]:[]),...(r.search?[{name:'q',in:'query',required:true,schema:{type:'string',maxLength:256}}]:[]),...(r.calendar?[{name:'year',in:'query',schema:{type:'integer',minimum:2008,maximum:new Date().getUTCFullYear()}}]:[])];
 paths[r.path]={get:{summary:r.title,parameters,responses:{200:{description:'Public GitHub data',content:{'application/json':{schema:{type:'object'}}}},400:{description:'Invalid input'},403:{description:'Forbidden upstream'},404:{description:'Public resource not found'},413:{description:'Response exceeds size cap'},422:{description:'Invalid search'},429:{description:'Rate limited; retry later'},502:{description:'Upstream failure'},504:{description:'Upstream timeout'}}}};
 }
 paths['/health']={get:{summary:'Service status (not upstream status)',responses:{200:{description:'Healthy'}}}};
 return {openapi:'3.0.3',info:{title:'GitHub Reach API',version:'1.0.0',description:'Independent read-only gateway to GitHub public data. No personal credentials accepted.'},servers:[{url:'/api/v1'}],paths};
}
