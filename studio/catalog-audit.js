/* Private Studio only. No persistence or publication. */
(function () {
  'use strict';
  function clean(x) {
    return typeof x === 'string' ? x.trim().replace(/\s+/g,' ') : '';
  }
  function code(x) {
    return (typeof x === 'number' ? String(x) : clean(x)).toUpperCase().replace(/[\s-]/g,'');
  }
  function barcode(x) {
    if (!/^\d{12,13}$/.test(x)) return false;
    return x.split('').reverse().reduce(function(sum,d,i){
      return sum + Number(d)*(i%2 ? 3 : 1);
    },0)%10 === 0;
  }
  var fields = {
    title:'Название', artist:'Исполнитель', releaseDate:'Дата выхода', releaseStatus:'Статус',
    language:'Язык', genre:'Жанр', coverUrl:'Обложка (coverUrl)',
    masterOwner:'Права на запись (masterOwner)', workOwner:'Права на произведение (workOwner)',
    audio:'Фонограмма Drive', isrc:'ISRC', upc:'UPC/EAN'
  };
  function audit(tracks, recordings) {
    var files = new Set(), missing = {}, issues = [], codes = new Map(), products = new Map(), names = new Map();
    recordings.forEach(function(r){
      if (!r.archived && clean(r.driveFileId)) files.add(r.catalogId);
    });
    Object.keys(fields).forEach(function(k){missing[k]=0;});
    function index(map,key,row) {
      if (!key) return;
      if (!map.has(key)) map.set(key,[]);
      map.get(key).push(row);
    }
    tracks.forEach(function(t){
      var isrc=code(t.isrc), upc=code(t.upc);
      var row={label:[clean(t.title),clean(t.artist),t.sourceRow || t.id].join(' · '), notes:[]};
      Object.keys(fields).forEach(function(k){
        var present=k==='audio' ? files.has(t.id) : k==='isrc' ? isrc : k==='upc' ? upc :
          k==='releaseDate' && t[k] && typeof t[k].toDate==='function' || clean(t[k]);
        if (!present) { missing[k]++; row.notes.push(fields[k]); }
      });
      if (isrc && !/^[A-Z]{2}[A-Z0-9]{3}\d{7}$/.test(isrc)) row.notes.push('Проверить формат ISRC');
      if (upc && !barcode(upc)) row.notes.push('Проверить UPC/EAN');
      index(codes,isrc,row);
      index(products,upc,row);
      if (clean(t.title) && clean(t.artist)) index(names,JSON.stringify([clean(t.title),clean(t.artist)]).toLowerCase(),row);
      issues.push(row);
    });
    function repeated(map,message) {
      var count=0;
      map.forEach(function(rows,key){
        if (rows.length<2) return;
        count++;
        if (message) rows.forEach(function(r){r.notes.push(message+key);});
      });
      return count;
    }
    var shared=repeated(products), reused=repeated(codes,'Сверить версию ISRC '), similar=repeated(names,'Совпадение ');
    return {total:tracks.length,missing:missing,isrc:codes.size,upc:products.size,shared:shared,reused:reused,similar:similar,
      issues:issues.filter(function(r){return r.notes.length;})};
  }
  function read(db,name,documentId) {
    var rows=[], base=db.collection(name).orderBy(documentId).limit(250);
    function page(query) {
      return query.get({source:'server'}).then(function(snapshot){
        if(snapshot.metadata.fromCache || snapshot.metadata.hasPendingWrites) throw new Error('Unconfirmed snapshot');
        snapshot.docs.forEach(function(d){rows.push(Object.assign({},d.data(),{id:d.id}));});
        return snapshot.size===250 ? page(base.startAfter(snapshot.docs[249])) : rows;
      });
    }
    return page(base);
  }
  window.VMMCatalogAudit={audit:audit,fields:fields,read:read};
}());
