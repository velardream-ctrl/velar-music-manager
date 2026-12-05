(function () {
  'use strict';

  var form = document.getElementById('analytics-report-form');
  var status = document.getElementById('analytics-report-status');
  var output = document.getElementById('analytics-report-results');
  var property = form.elements.namedItem('property');
  var period = form.elements.namedItem('period');
  var submit = form.querySelector('button[type="submit"]');
  var propertyKey = 'velar-ga4-property';
  var scope = 'https://www.googleapis.com/auth/analytics.readonly';
  var token = '', owner = '', revision = 0;
  var events = {
    velar_mp3_start:'Запуски MP3',
    velar_youtube_start:'Запуски YouTube',
    velar_player_open:'Открытия плеера',
    velar_radio_open:'Открытия радио',
    velar_radio_next:'Переключения радио'
  };

  try { property.value = localStorage.getItem(propertyKey) || ''; } catch (_) {}

  function request(id, days, dimensions, metrics, extra, accessToken) {
    var body = {
      dateRanges:[{startDate:days + 'daysAgo',endDate:'today'}],
      dimensions:dimensions.map(function (name) { return {name:name}; }),
      metrics:metrics.map(function (name) { return {name:name}; }),
      limit:100
    };
    Object.keys(extra).forEach(function (key) { body[key] = extra[key]; });
    return window.fetch('https://analyticsdata.googleapis.com/v1beta/properties/' + id + ':runReport', {
      method:'POST', cache:'no-store',
      headers:{Authorization:'Bearer ' + accessToken,'Content-Type':'application/json'},
      body:JSON.stringify(body)
    }).then(function (response) {
      if (response.ok) return response.json();
      return response.json().catch(function () { return {}; }).then(function (data) {
        var error = new Error('GA4 HTTP ' + response.status);
        error.status = response.status;
        error.reason = ((data.error || {}).details || []).map(function (item) { return item.reason; });
        throw error;
      });
    });
  }

  function text(parent, tag, value) {
    var node = document.createElement(tag);
    node.textContent = value;
    parent.appendChild(node);
    return node;
  }

  function table(title, columns, rows) {
    var heading = text(output,'h3',title);
    if (!rows.length) { text(output,'p','За выбранный период данных нет.'); return; }
    var scroll = text(output,'div','');
    scroll.className = 'vmm-table-wrap';
    var t = text(scroll,'table','');
    t.setAttribute('aria-label',heading.textContent);
    var head = text(text(t,'thead',''),'tr','');
    columns.forEach(function (column) { text(head,'th',column).scope='col'; });
    var body = text(t,'tbody','');
    rows.forEach(function (values) {
      var row = text(body,'tr','');
      values.forEach(function (value) { text(row,'td',value); });
    });
  }

  function reportRows(report, map) {
    return (report.rows || []).map(function (row) {
      return map((row.dimensionValues || []).map(function (item) { return item.value; }),
        row.metricValues.map(function (item) { return item.value; }));
    });
  }

  function count(value) { return Number(value).toLocaleString('ru-RU'); }
  function date(value) { return value.slice(6,8)+'.'+value.slice(4,6)+'.'+value.slice(0,4); }

  function cards(values) {
    var grid = text(output,'div','');
    grid.className = 'statistics-cards';
    ['Посетители','Сеансы','Просмотры','Запуски музыки'].forEach(function (label, index) {
      var card = text(grid,'div',label);
      card.className = 'statistics-card';
      text(card,'strong',values[index] === undefined ? '—' : count(values[index]));
    });
  }

  function dailyChart(rows) {
    if (!rows.length) return;
    var ordered = rows.slice().reverse();
    var max = Math.max.apply(null,[1].concat(ordered.map(function (row) { return Number(row[1]); })));
    var figure = text(output,'figure','');
    figure.className = 'statistics-chart';
    text(figure,'h3','Сеансы по дням');
    var plot = text(figure,'div','');
    plot.className = 'statistics-daily';
    plot.setAttribute('aria-hidden','true');
    ordered.forEach(function (row) {
      var bar = text(plot,'span','');
      bar.style.height = (Number(row[1]) / max * 100) + '%';
      bar.title = row[0] + ' · ' + count(row[1]);
    });
    text(figure,'figcaption',ordered[0][0] + ' — ' + ordered[ordered.length - 1][0] + ' · максимум ' + count(max));
  }

  function ranking(title, rows) {
    if (!rows.length) return;
    var section = text(output,'section','');
    section.className = 'statistics-ranking';
    text(section,'h3',title);
    var list = text(section,'ol','');
    var top = rows.slice(0,5);
    var max = Math.max.apply(null,[1].concat(top.map(function (row) { return Number(row[1]); })));
    top.forEach(function (row) {
      var item = text(list,'li','');
      var label = text(item,'div','');
      text(label,'span',row[0]);
      text(label,'strong',count(row[1]));
      var track = text(item,'div','');
      track.className = 'statistics-bar';
      track.setAttribute('aria-hidden','true');
      text(track,'span','').style.width = (Number(row[1]) / max * 100) + '%';
    });
  }

  function show(reports) {
    output.textContent = '';
    var totals = reportRows(reports[0],function (_,metrics) { return metrics; })[0] || [];
    var activity = reportRows(reports[3],function (d,m) { return [d[0],m[0]]; });
    var starts = activity.filter(function (row) {
      return row[0] === 'velar_mp3_start' || row[0] === 'velar_youtube_start';
    }).reduce(function (sum,row) { return sum + Number(row[1]); },0);
    cards([totals[0],totals[1],totals[2],starts]);
    var daily = reportRows(reports[1],function (d,m) { return [date(d[0]),m[0],m[1]]; });
    dailyChart(daily);
    var countries = reportRows(reports[4],function (d,m) { return [d[0],m[0]]; });
    if (reports[6]) {
      var tracks = reportRows(reports[6],function (d,m) { return [d[0],events[d[1]],m[0]]; });
      var byTitle = Object.create(null);
      tracks.forEach(function (row) { byTitle[row[0]] = (byTitle[row[0]] || 0) + Number(row[2]); });
      ranking('Популярные песни по запускам',Object.keys(byTitle).map(function (title) {
        return [title,byTitle[title]];
      }).sort(function (a,b) { return b[1] - a[1]; }));
      table('Запуски по песням', ['Песня','Плеер','Запуски'],tracks.map(function (row) {
        return [row[0],row[1],count(row[2])];
      }));
    } else {
      text(output,'p','Рейтинг песен недоступен. Проверь, что в GA4 создан специальный параметр события song_title.');
    }
    ranking('Страны по количеству сеансов',countries);
    table('Страницы', ['Путь','Просмотры'], reportRows(reports[2],function (d,m) { return [d[0],count(m[0])]; }));
    table('Страны', ['Страна','Сеансы'],countries.map(function (row) { return [row[0],count(row[1])]; }));
    table('Города', ['Город','Страна','Сеансы'], reportRows(reports[5],function (d,m) { return [d[0],d[1],count(m[0])]; }));
    table('По дням', ['Дата','Сеансы','Просмотры'],daily.map(function (row) {
      return [row[0],count(row[1]),count(row[2])];
    }));
    table('Музыкальные события', ['Событие','Количество'],activity.map(function (row) {
      return [events[row[0]] || row[0],count(row[1])];
    }));
  }

  function load(id, days, accessToken) {
    return Promise.all([
      request(id,days,[],['activeUsers','sessions','screenPageViews'],{},accessToken),
      request(id,days,['date'],['sessions','screenPageViews'],{orderBys:[{dimension:{dimensionName:'date'},desc:true}]},accessToken),
      request(id,days,['pagePath'],['screenPageViews'],{orderBys:[{metric:{metricName:'screenPageViews'},desc:true}]},accessToken),
      request(id,days,['eventName'],['eventCount'],{
        dimensionFilter:{filter:{fieldName:'eventName',inListFilter:{values:Object.keys(events)}}},
        orderBys:[{metric:{metricName:'eventCount'},desc:true}]
      },accessToken),
      request(id,days,['country'],['sessions'],{orderBys:[{metric:{metricName:'sessions'},desc:true}]},accessToken),
      request(id,days,['city','country'],['sessions'],{orderBys:[{metric:{metricName:'sessions'},desc:true}]},accessToken),
      request(id,days,['customEvent:song_title','eventName'],['eventCount'],{
        dimensionFilter:{andGroup:{expressions:[
          {filter:{fieldName:'eventName',inListFilter:{values:['velar_mp3_start','velar_youtube_start']}}},
          {notExpression:{filter:{fieldName:'customEvent:song_title',inListFilter:{values:['(not set)','']}}}}
        ]}},
        orderBys:[{metric:{metricName:'eventCount'},desc:true}]
      },accessToken).catch(function () { return null; })
    ]);
  }

  function authorize(user) {
    if (token && owner === user.uid) return Promise.resolve(token);
    var provider = new firebase.auth.GoogleAuthProvider();
    provider.addScope(scope);
    return user.reauthenticateWithPopup(provider).then(function (result) {
      var credential = result.credential;
      if (!credential || !credential.accessToken) throw new Error('missing-token');
      return credential.accessToken;
    });
  }

  form.onsubmit = function (event) {
    event.preventDefault();
    var user = window.firebase && firebase.auth().currentUser;
    var id = property.value.trim();
    if (!user || !/^[0-9]{1,20}$/.test(id)) {
      status.textContent='Введи числовой ID ресурса GA4 и войди в Studio.';
      return;
    }
    var days = Number(period.value);
    var run = ++revision;
    submit.disabled = true;
    output.textContent = '';
    status.textContent = 'Запрашиваем отчёты Google Analytics…';
    // Call the popup in the click/submit event to retain Safari user activation.
    var access;
    try { access = authorize(user); } catch (error) { access = Promise.reject(error); }
    access.then(function (accessToken) {
      if (run !== revision || firebase.auth().currentUser !== user) return;
      token = accessToken;
      owner = user.uid;
      return load(id,days - 1,accessToken).then(function (reports) {
        if (run !== revision || firebase.auth().currentUser !== user) return;
        try { localStorage.setItem(propertyKey,id); } catch (_) {}
        show(reports);
        status.textContent = 'Отчёт за ' + days + ' дней загружен.';
      });
    }).catch(function (error) {
      if (run !== revision) return;
      if (error.status === 401) { token = ''; status.textContent = 'Доступ Google истёк. Нажми кнопку ещё раз.'; }
      else if (error.reason && (error.reason.indexOf('SERVICE_DISABLED') >= 0 || error.reason.indexOf('accessNotConfigured') >= 0))
        status.textContent = 'В проекте Studio нужно включить Google Analytics Data API.';
      else if (error.status === 403) { token = ''; status.textContent = 'Проверь доступ этого аккаунта к ресурсу GA4 и разрешение на чтение отчётов.'; }
      else if (error.status === 400 || error.status === 404) status.textContent = 'Проверь числовой ID ресурса GA4 и повтори запрос.';
      else if (error.code === 'auth/popup-blocked') status.textContent = 'Браузер заблокировал окно Google. Разреши всплывающие окна для сайта.';
      else status.textContent = 'Не удалось загрузить отчёт. Проверь вход Google и подключение.';
    }).then(function () { if (run === revision) submit.disabled = false; });
  };

  window.VMM_ANALYTICS_REPORT = {reset:function () {
    revision++;
    token = '';
    owner = '';
    submit.disabled = false;
    status.textContent = '';
    output.textContent = '';
  }};
}());
