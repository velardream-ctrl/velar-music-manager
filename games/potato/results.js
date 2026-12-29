/* Shared match results. Uses the authoritative winner and only real game metrics.
   A private account summary is optional; public match scores never expose account history. */
(function(root,factory){var v=factory();if(typeof module!=='undefined'&&module.exports)module.exports=v;else root.VDResults=v})(typeof window!=='undefined'?window:globalThis,function(){
'use strict';
var dict={
ru:{title:'Итоги партии',winner:'Победитель',draw:'Ничья',win:'Победа',loss:'Поражение',player:'Игрок',result:'Результат',score:'Очки',captures:'Захвачено точек',hits:'Попадания',leader:'Лучший результат партии',leaders:'Лидеры по результату',mine:'Моя статистика',played:'Партий',wins:'Побед',losses:'Поражений',draws:'Ничьих',record:'Новый личный рекорд!',best:'Личный рекорд',first:'Первый результат',levelTitle:'Итоги уровня',finished:'Уровень пройден',allFinished:'Игра пройдена',failed:'Попытка завершена',levelScore:'Очки за уровень',total:'Общий счёт',harvest:'Собрано',level:'Уровень',you:'Вы',unknown:'Игрок',superWon:'Суперигра выиграна: золотой суперприз завоёван.',superLost:'Суперигра проиграна: призы победителя потеряны.',wordWinner:'Победитель по разгаданному слову',earned:'Набрано за игру',remaining:'Осталось очков',afterPrizes:'Очки после призов',prizes:'Призы',none:'—'},
en:{title:'Match results',winner:'Winner',draw:'Draw',win:'Win',loss:'Loss',player:'Player',result:'Result',score:'Points',captures:'Dots captured',hits:'Hits',leader:'Best match result',leaders:'Joint leaders',mine:'My statistics',played:'Played',wins:'Wins',losses:'Losses',draws:'Draws',record:'New personal best!',best:'Personal best',first:'First result',levelTitle:'Level results',finished:'Level completed',allFinished:'Game completed',failed:'Attempt ended',levelScore:'Level score',total:'Total score',harvest:'Harvest collected',level:'Level',you:'You',unknown:'Player',none:'—'},
fi:{title:'Ottelun tulokset',winner:'Voittaja',draw:'Tasapeli',win:'Voitto',loss:'Tappio',player:'Pelaaja',result:'Tulos',score:'Pisteet',captures:'Vangitut pisteet',hits:'Osumat',leader:'Ottelun paras tulos',leaders:'Jaettu kärkisija',mine:'Omat tilastot',played:'Pelit',wins:'Voitot',losses:'Tappiot',draws:'Tasapelit',record:'Uusi henkilökohtainen ennätys!',best:'Oma ennätys',first:'Ensimmäinen tulos',levelTitle:'Tason tulokset',finished:'Taso suoritettu',allFinished:'Peli suoritettu',failed:'Yritys päättyi',levelScore:'Tason pisteet',total:'Kokonaispisteet',harvest:'Sato kerätty',level:'Taso',you:'Sinä',unknown:'Pelaaja',none:'—'}
};
var safe=function(x){return String(x==null?'':x).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]})};
var words=function(lang){return dict[lang]||dict.en},finite=function(x){return typeof x==='number'&&Number.isFinite(x)},fmt=function(x,lang){return finite(x)?x.toLocaleString(lang==='fi'?'fi-FI':lang==='ru'?'ru-RU':'en-GB',{maximumFractionDigits:2}):words(lang).none};
var validPair=function(a){return Array.isArray(a)&&a.length===2&&a.every(finite)};
function leaderIds(values){if(!Array.isArray(values)||!values.length||!values.every(finite))return [];var top=Math.max.apply(null,values);return values.map(function(x,i){return x===top?i:-1}).filter(function(i){return i>=0})}
function metric(r){
 var m=r.match;
 if(r.game==='dots'&&validPair(m.captures))return {key:'captures',values:m.captures};
 if(r.game==='go'&&validPair(m.score))return {key:'score',values:m.score};
 if(r.game==='sea'&&[0,1].includes(r.you)&&Array.isArray(m.enemyShots)&&Array.isArray(m.ownShots)){
  var vals=[0,0];vals[r.you]=m.enemyShots.filter(function(x){return x&&x.hit===true}).length;vals[1-r.you]=m.ownShots.filter(function(x){return x&&x.hit===true}).length;
  return {key:'hits',values:vals}
 }
 return null
}
function badge(text,style){return '<span class="vd-result-badge '+(style||'')+'">'+safe(text)+'</span>'}
function panel(title,body,kind,own){return '<section class="vd-results vd-results-'+kind+'" aria-label="'+safe(title)+'"><h2 class="vd-results-title">'+safe(title)+'</h2>'+body+(own?'<div class="vd-own-summary" data-vd-own-summary hidden></div>':'')+'</section>'}
function board(r,lang,names){
 if(!r||!r.playing||!r.match||![-1,0,1].includes(r.match.winner))return '';
 var d=words(lang),w=r.match.winner,ps=[0,1].map(function(i){return (names&&names[i])||(r.players[i]&&r.players[i].name)||d.unknown}),q=metric(r),ls=q?leaderIds(q.values):[];
 var text=w===-1?'🤝 '+d.draw:'🏆 '+d.winner+': '+ps[w];
 var body='<div class="vd-results-head">'+safe(text)+'</div><table class="vd-results-table"><thead><tr><th scope="col">'+safe(d.player)+'</th><th scope="col">'+safe(d.result)+'</th>'+(q?'<th scope="col" class="vd-score">'+safe(d[q.key])+'</th>':'')+'</tr></thead><tbody>';
 for(var i=0;i<2;i++)body+='<tr'+(w===i?' class="vd-result-winner"':'')+'><th scope="row">'+safe(ps[i])+'</th><td>'+badge(w===-1?d.draw:w===i?d.win:d.loss,w===i?'is-win':w===-1?'is-draw':'is-loss')+'</td>'+(q?'<td class="vd-score">'+fmt(q.values[i],lang)+'</td>':'')+'</tr>';
 body+='</tbody></table>';
 // Never infer victory from numeric metrics: resignation, clock, rules determine the result.
 if(q&&ls.length)body+='<p class="vd-results-note">'+safe(ls.length>1?d.leaders:d.leader)+': <strong>'+safe(ls.map(function(i){return ps[i]}).join(' · '))+'</strong> · '+fmt(q.values[ls[0]],lang)+' '+safe(d[q.key].toLowerCase())+'</p>';
 return panel(d.title,body,'board',!!r.accountRoom&&[0,1].includes(r.you));
}
function zver(r){
 if(!r||r.phase!=='finished'||!r.players||r.players.length!==3||!Number.isInteger(r.winner)||!r.players[r.winner])return '';
 var d=words('ru'),ps=r.players,earned=ps.every(function(p){return finite(p.roundScore)}),vals=ps.map(function(p){return earned?p.roundScore:(finite(p.score)?p.score:null)}),ls=leaderIds(vals),remain=earned&&ps.some(function(p,i){return finite(p.score)&&p.score!==vals[i]});
 var body='<div class="vd-results-head">🏆 '+safe(d.wordWinner)+': '+safe(ps[r.winner].name)+'</div><table class="vd-results-table"><thead><tr><th scope="col">'+safe(d.player)+'</th><th scope="col" class="vd-score">'+safe(earned?d.earned:d.afterPrizes)+'</th>'+(remain?'<th class="vd-score" scope="col">'+safe(d.remaining)+'</th>':'')+'</tr></thead><tbody>';
 var order=[0,1,2].sort(function(a,b){return (vals[b]||0)-(vals[a]||0)||a-b});
 order.forEach(function(i){var p=ps[i];body+='<tr'+(i===r.winner?' class="vd-result-winner"':'')+'><th scope="row">'+safe(p.name)+(i===r.winner?'<br>'+badge(d.win,'is-win'):'')+'</th><td class="vd-score">'+fmt(vals[i],'ru')+'</td>'+(remain?'<td class="vd-score">'+fmt(p.score,'ru')+'</td>':'')+'</tr>'});
 body+='</tbody></table>';
 if(ls.length)body+='<p class="vd-results-note">'+safe(ls.length>1?d.leaders:d.leader)+': <strong>'+safe(ls.map(function(i){return ps[i].name}).join(' · '))+'</strong> · '+fmt(vals[ls[0]],'ru')+' очков'+(!earned?' (после призов)':'')+'</p>';
 if(r.superResult==='lost'||r.superResult==='won')body+='<p class="vd-results-note">'+safe(r.superResult==='won'?d.superWon:d.superLost)+'</p>';
 return panel(d.title,body,'zver',!!r.accountRoom&&!r.host&&r.you>=0);
}
function potato(data,lang){
 if(!data||!['won','lost'].includes(data.state))return '';
 var d=words(lang),done=data.state==='won';
 var body='<div class="vd-results-head">'+(done?'🏆 ':'')+safe(done?(data.finalLevel?d.allFinished:d.finished):d.failed)+'</div>';
 body+='<dl class="vd-results-metrics"><div><dt>'+safe(d.level)+'</dt><dd>'+fmt(data.level,lang)+'</dd></div><div><dt>'+safe(d.levelScore)+'</dt><dd>'+fmt(data.score,lang)+'</dd></div><div><dt>'+safe(d.total)+'</dt><dd>'+fmt(data.total,lang)+'</dd></div><div><dt>'+safe(d.best)+'</dt><dd>'+fmt(data.best,lang)+'</dd></div><div><dt>'+safe(d.harvest)+'</dt><dd>'+fmt(data.collected,lang)+' / '+fmt(data.crops,lang)+'</dd></div></dl>';
 if(data.newRecord===true)body+='<p class="vd-results-record">⭐ '+safe(d.record)+'</p>';
 return panel(d.levelTitle,body,'potato',false)
}
var summaryCache=new Map();
async function ownSummary(scope,r,lang){
 if(!scope||!r||!r.accountRoom||r.host||r.you<0||!r.round||typeof window==='undefined'||!window.VDAccount)return;
 var holder=scope.querySelector('[data-vd-own-summary]');if(!holder)return;
 var d=words(lang),account=await window.VDAccount.ready;if(!account||!holder.isConnected)return;
 var game=r.game||'zver',key=account.id+'|'+game+'|'+r.code+'|'+r.round;
 var pending=summaryCache.get(key);
 if(!pending){
   pending=window.VDAccount.api('summary',{game:game,code:r.code,round:r.round}).then(function(x){if(!x.summary)summaryCache.delete(key);return x.summary||null}).catch(function(){summaryCache.delete(key);return null});
   summaryCache.set(key,pending);if(summaryCache.size>24)summaryCache.delete(summaryCache.keys().next().value)
 }
 var s=await pending;if(!s||!holder.isConnected)return;
 holder.innerHTML='<h3>'+safe(d.mine)+'</h3><div class="vd-summary-counts">'+[d.played,d.wins,d.losses,d.draws].map(function(label,i){return '<div><strong>'+fmt([s.played,s.wins,s.losses,s.draws][i],lang)+'</strong><span>'+safe(label)+'</span></div>'}).join('')+'</div>'+
 (finite(s.personalBest)?'<p class="vd-results-note">'+safe(d.best)+': <strong>'+fmt(s.personalBest,lang)+'</strong>'+(s.firstResult?' · '+safe(d.first):'')+'</p>':'')+
 (s.newRecord===true?'<p class="vd-results-record">⭐ '+safe(d.record)+'</p>':'');
 holder.hidden=false
}
return {board:board,zver:zver,potato:potato,ownSummary:ownSummary,metric:metric,leaderIds:leaderIds}
});
