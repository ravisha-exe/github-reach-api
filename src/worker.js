import { ApiError,resolve,upstream,openapi } from './api.js';
import { html,js,css } from './web.js';
const base={'access-control-allow-origin':'*','access-control-allow-methods':'GET, OPTIONS','access-control-allow-headers':'accept,content-type','access-control-expose-headers':'retry-after,x-cache','x-content-type-options':'nosniff','referrer-policy':'no-referrer'};
const json=(value,status=200,extra={})=>new Response(JSON.stringify(value),{status,headers:{...base,'content-type':'application/json; charset=utf-8','cache-control':'no-store',...extra}});
const staticResponse=(body,type)=>new Response(body,{headers:{...base,'content-type':type,'cache-control':type.startsWith('text/html')?'no-cache':'public, max-age=300','content-security-policy':"default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' https://avatars.githubusercontent.com; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'"}});
export function createHandler({fetcher=fetch,localCache=null}={}){
 return async (request,env={},ctx={})=>{
 try{
 const url=new URL(request.url),path=url.pathname;
 if(request.method==='OPTIONS')return new Response(null,{status:204,headers:base});
 if(request.method!=='GET')throw new ApiError(405,'method_not_allowed','Only GET and OPTIONS are allowed');
 if(path==='/'||path==='/dashboard/'||path==='/dashboard'||path==='/api-docs/')return staticResponse(html,'text/html; charset=utf-8');
 if(path==='/app.js')return staticResponse(js,'text/javascript; charset=utf-8');
 if(path==='/style.css')return staticResponse(css,'text/css; charset=utf-8');
 if(path==='/openapi.json')return json(openapi());
 if(path==='/api/v1/health'||path==='/health')return json({status:'ok',service:'github-reach-api',version:'1.0.0',upstream:'GitHub public REST API',authentication:'none'});
 if(path==='/robots.txt')return staticResponse('User-agent: *\nAllow: /\nDisallow: /api/v1/\nSitemap: '+url.origin+'/sitemap.xml\n','text/plain; charset=utf-8');
 if(path==='/sitemap.xml')return staticResponse('<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>'+url.origin.replaceAll('&','&amp;')+'/</loc></url></urlset>','application/xml; charset=utf-8');
 const params=new URLSearchParams(url.searchParams);const format=params.get('format');if(format!==null){if(format!=='json'||params.getAll('format').length!==1)throw new ApiError(400,'invalid_request','format must be json');params.delete('format');}
 const spec=resolve(path,params);
 if(!spec)throw new ApiError(404,'not_found','Unknown endpoint; see /openapi.json');
 if(format!=='json'&&request.headers.get('accept')?.includes('text/html')){const target=new URL('/',url.origin);target.searchParams.set('view',path+(params.size?'?'+params:''));return Response.redirect(target.href,302);}
 if(env.API_RATE_LIMIT){const {success}=await env.API_RATE_LIMIT.limit({key:request.headers.get('CF-Connecting-IP')||'unknown'});if(!success)throw new ApiError(429,'rate_limited','Too many requests. Retry in 60 seconds.',60);}
 const cacheKey=new Request(url.origin+'/_cache/'+(spec.route.calendar?'calendar-v2/':'')+encodeURIComponent(spec.url.href),{method:'GET'});
 const edge=typeof caches!=='undefined'?caches.default:null;
 let hit=null;
 if(edge)try{hit=await edge.match(cacheKey);}catch{}
 else if(localCache){const item=localCache.get(cacheKey.url);if(item?.expires>Date.now())hit=new Response(item.body,{headers:item.headers});else localCache.delete(cacheKey.url);}
 if(hit){const h=new Headers(hit.headers);h.set('x-cache','HIT');return new Response(hit.body,{status:hit.status,headers:h});}
 const data=await upstream(spec,fetcher,{clientId:env.GITHUB_OAUTH_CLIENT_ID,clientSecret:env.GITHUB_OAUTH_CLIENT_SECRET});
 const response=json({data,source:spec.route.calendar?'github-public-calendar':'github-public-rest' },200,{'cache-control':spec.route.calendar?'public, max-age=1800':'public, max-age=300','x-cache':'MISS'});
 if(edge&&ctx.waitUntil)ctx.waitUntil(edge.put(cacheKey,response.clone()).catch(()=>{}));
 else if(localCache){if(localCache.size>=128)localCache.delete(localCache.keys().next().value);localCache.set(cacheKey.url,{expires:Date.now()+(spec.route.calendar?1800000:300000),body:await response.clone().text(),headers:[...response.headers]});}
 return response;
 }catch(error){
 const e=error instanceof ApiError?error:new ApiError(500,'internal_error','Unexpected internal error');
 if(e.status===500)console.error(JSON.stringify({event:'internal_error',message:e.message}));
 return json({error:{code:e.code,message:e.message}},e.status,{...(e.retry?{'retry-after':String(e.retry)}:{}),...(e.status===405?{'allow':'GET, OPTIONS'}:{})});
 }};
}
export default {fetch:createHandler()};
