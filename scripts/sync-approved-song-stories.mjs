import fs from 'node:fs';
import vm from 'node:vm';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';

const platforms=['spotify','youtube','appleMusic'];
function normalizeUrl(url, api){
  for(const name of platforms){const normalized=api.songUrl(url,name);if(normalized)return normalized;}
  return '';
}
function slugFor(row,url){
  const prefix=String(row.title).toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'').slice(0,40).replace(/-$/,'');
  return (prefix || 'song')+'-'+createHash('sha256').update(url).digest('hex').slice(0,12);
}
export function planPublicStories(catalog,published,approvedUrls,api){
  if(published?.status!=='published'||published.schemaVersion!==1)throw Error('Use an already published public landing snapshot.');
  const entries=published.content?.hero?.songStories?.entries;
  if(!Array.isArray(entries)||!Array.isArray(approvedUrls)||!approvedUrls.length||approvedUrls.length>60)
    throw Error('A published stories list and 1–60 separately approved direct song URLs are required.');
  const next=catalog.map(row=>({...row,links:{...row.links}}));
  const links=new Map(), descriptions=new Map(), used=new Set(next.map(row=>row.slug).filter(Boolean));
  next.forEach((row,i)=>{
    for(const u of Object.values(row.links||{})){
      const url=normalizeUrl(u,api);if(!url)continue;
      if(!links.has(url))links.set(url,new Set());
      links.get(url).add(i);
    }
  });
  for(const entry of entries){
    const url=normalizeUrl(entry?.url,api);
    if(!url)continue;
    if(!descriptions.has(url))descriptions.set(url,[]);
    descriptions.get(url).push(entry);
  }
  const touched=new Set(),review=[];
  for(const exact of approvedUrls){
    const url=normalizeUrl(exact,api), matches=links.get(url), records=descriptions.get(url);
    if(!url||matches?.size!==1||records?.length!==1)throw Error('Approved URL must match exactly one published story and one existing public catalog song.');
    const i=[...matches][0], row=next[i], entry=records[0];
    if(touched.has(i))throw Error('The same public song was selected twice via different links.');
    const text=typeof entry.description==='string'?entry.description.trim():'';
    if(!text||text.length>1600||/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(text))throw Error('Selected public story lacks a usable approved description.');
    if(!row.slug){
      // Base on a canonical existing recording URL, not the current story's provider.
      const key=platforms.map(k=>normalizeUrl(row.links[k],api)).find(Boolean);
      const slug=slugFor(row,key);
      if(used.has(slug))throw Error('Generated song address collides with another existing song.');
      row.slug=slug;used.add(slug);
    }
    const changed=row.description!==text;
    row.description=text;touched.add(i);
    review.push({title:row.title,path:'/songs/'+row.slug+'/',changed});
  }
  return {catalog:next,review};
}

if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  const [snapshotPath,approvalPath,option,...extra]=process.argv.slice(2);
  if(!snapshotPath||!approvalPath||extra.length||(option&&option!=='--write'))
    throw Error('Usage: node scripts/sync-approved-song-stories.mjs published-landing.json approved-direct-urls.json [--write]');
  const read=p=>JSON.parse(fs.readFileSync(p,'utf8'));
  const apiContext={window:{}};
  vm.runInNewContext(fs.readFileSync('landing-schema.js','utf8'),apiContext);
  const target='songs/catalog-data.json';
  const proposal=planPublicStories(read(target),read(snapshotPath),read(approvalPath),apiContext.window.VMM_LANDING_SCHEMA);
  console.log(JSON.stringify({mode:option?'local write':'dry run',songs:proposal.review},null,2));
  if(option==='--write')fs.writeFileSync(target,JSON.stringify(proposal.catalog)+'\n');
}
