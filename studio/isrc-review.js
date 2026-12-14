(function(){
  'use strict';
  // Integrity of the private review file only. Origin requires separate verification.
  var digest='ff8b4da05cc44d460b72a952018601503afc19f3577f977f302f3d8d57f882ae';
  function check(ok){if(!ok)throw new Error('ISRC review conflict');}
  function decode(bytes){
    return crypto.subtle.digest('SHA-256',bytes).then(function(hash){
      check(Array.from(new Uint8Array(hash),function(n){return ('0'+n.toString(16)).slice(-2);}).join('')===digest);
      return JSON.parse(new TextDecoder().decode(bytes));
    });
  }
  function matches(t,r){
    return t && String(t.upc)===r.upc && t.title===r.title && t.artist===r.artist &&
      Number(t.sourceRow)===r.sourceRow && (t.isrc==null?'':String(t.isrc))===r.was;
  }
  function plan(rows,tracks){
    var seen=new Set(tracks.map(function(t){return String(t.isrc||'').replace(/[\s-]/g,'').toUpperCase();}));
    return rows.map(function(r){
      var found=tracks.filter(function(t){return String(t.upc)===r.upc;});
      check(found.length===1 && matches(found[0],r) && (r.was===''||r.was==='62'));
      check(/^[A-Z]{2}[A-Z0-9]{3}\d{7}$/.test(r.isrc) && !seen.has(r.isrc));
      seen.add(r.isrc);
      return {id:found[0].id,row:r};
    });
  }
  function apply(db,changes,uid,stamp){
    var log=db.collection('vmm_audit').doc('isrc_'+digest);
    var refs=changes.map(function(c){return db.collection('vmm_catalog').doc(c.id);});
    return db.runTransaction(function(tx){
      return Promise.all([tx.get(log)].concat(refs.map(function(ref){return tx.get(ref);}))).then(function(s){
        check(!s[0].exists);
        var history=changes.map(function(c,i){
          var t=s[i+1].data();
          check(matches(t,c.row));
          return {referenceId:c.id,before:t.isrc===undefined?null:t.isrc,hadField:t.isrc!==undefined,proposal:c.row};
        });
        refs.forEach(function(ref,i){tx.update(ref,{isrc:changes[i].row.isrc,updatedAt:stamp(),updatedBy:uid});});
        tx.set(log,{operation:'Исправление ISRC',subject:'RouteNote / FreshTunes',result:String(history.length),
          actor:uid,time:stamp(),changes:history,sha256:digest});
      });
    });
  }
  window.VMMIsrcReview={decode:decode,plan:plan,apply:apply};
}());
