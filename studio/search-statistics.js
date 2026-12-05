(function () {
  'use strict';

  var domain = 'sc-domain:velardream.com';
  var readScope = 'https://www.googleapis.com/auth/webmasters.readonly';
  var searchForm = document.getElementById('statistics-search-form');
  var indexForm = document.getElementById('statistics-index-form');
  var searchStatus = document.getElementById('statistics-search-status');
  var indexStatus = document.getElementById('statistics-index-status');
  var tabs = document.querySelectorAll('[data-statistics]');
  var searchResults = document.getElementById('statistics-search-results');
  var indexResults = document.getElementById('statistics-index-results');
  var token, owner, revision = 0, selected = 'visits';

  function element(parent, tag, value, className) {
    var node = document.createElement(tag);
    if (value) node.textContent = value;
    if (className) node.className = className;
    parent.appendChild(node);
    return node;
  }

  function post(url, body, accessToken) {
    return fetch(url, {
      method: 'POST', cache: 'no-store',
      headers: {Authorization: 'Bearer ' + accessToken, 'Content-Type': 'application/json'},
      body: JSON.stringify(body)
    }).then(function (response) {
      return response.json().then(function (data) {
        if (response.ok) return data;
        var error = new Error('Search Console HTTP ' + response.status);
        error.status = response.status;
        error.disabled = ((data.error || {}).details || []).some(function (detail) {
          return detail.reason === 'SERVICE_DISABLED';
        });
        throw error;
      });
    });
  }

  function search(days, accessToken, current) {
    var end = new Date();
    end.setUTCDate(end.getUTCDate() - 3);
    var start = new Date(end.getTime());
    start.setUTCDate(start.getUTCDate() - days + 1);
    var startDate = start.toISOString().slice(0, 10);
    var endDate = end.toISOString().slice(0, 10);
    var url = 'https://searchconsole.googleapis.com/webmasters/v3/sites/' +
      encodeURIComponent(domain) + '/searchAnalytics/query';
    return Promise.all([[], ['date'], ['query'], ['page']].map(function (dimensions) {
      return post(url, {
        startDate: startDate, endDate: endDate, dimensions: dimensions,
        rowLimit: dimensions[0] === 'date' ? days : 20
      }, accessToken);
    })).then(function (reports) {
      if (current()) renderSearch(reports, startDate, endDate);
    });
  }

  function number(value, digits) {
    return Number(value).toLocaleString('ru-RU', {maximumFractionDigits: digits || 0});
  }

  function ratio(value) {
    return number(value * 100, 1) + '%';
  }

  function table(parent, title, rows, firstHeading) {
    element(parent, 'h3', title);
    if (!rows.length) {
      element(parent, 'p', 'Данных за выбранный период пока нет.');
      return;
    }
    var wrap = element(parent, 'div', '', 'vmm-table-wrap');
    var grid = element(wrap, 'table');
    grid.setAttribute('aria-label', title);
    var header = element(element(grid, 'thead'), 'tr');
    [firstHeading, 'Клики', 'Показы', 'CTR'].forEach(function (name) {
      element(header, 'th', name).scope = 'col';
    });
    var body = element(grid, 'tbody');
    rows.forEach(function (entry) {
      var row = element(body, 'tr');
      [entry.keys[0], number(entry.clicks), number(entry.impressions), ratio(entry.ctr)].forEach(function (value) {
        element(row, 'td', value);
      });
    });
  }

  function chart(parent, rows, start, end) {
    if (!rows.length) return;
    var figure = element(parent, 'figure', '', 'statistics-chart');
    element(figure, 'h3', 'Клики из Google');
    var peak = Math.max.apply(null, [1].concat(rows.map(function (row) { return row.clicks; })));
    var svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '0 0 640 120');
    svg.setAttribute('aria-hidden', 'true');
    var marks = document.createElementNS(svg.namespaceURI, 'polyline');
    var span = Date.parse(end) - Date.parse(start);
    marks.setAttribute('points', rows.map(function (row) {
      var fraction = (Date.parse(row.keys[0]) - Date.parse(start)) / span;
      return (8 + 624 * fraction) + ',' + (110 - 100 * row.clicks / peak);
    }).join(' '));
    marks.setAttribute('fill', 'none');
    marks.setAttribute('stroke', '#e7cd96');
    marks.setAttribute('stroke-width', '3');
    marks.setAttribute('stroke-linecap', 'round');
    svg.appendChild(marks);
    figure.appendChild(svg);
    element(figure, 'figcaption', start + ' — ' + end);
    var details = element(figure, 'details');
    element(details, 'summary', 'Данные по дням');
    table(details, 'Переходы по дням', rows, 'Дата');
  }

  function renderSearch(reports, start, end) {
    searchResults.textContent = '';
    var total = (reports[0].rows || [])[0];
    element(searchResults, 'p', 'Данные Google за период ' + start + ' — ' + end, 'muted');
    var cards = element(searchResults, 'div', '', 'statistics-cards');
    [
      ['Клики из Google', total && number(total.clicks)],
      ['Показы', total && number(total.impressions)],
      ['CTR', total && ratio(total.ctr)],
      ['Средняя позиция', total && number(total.position, 1)]
    ].forEach(function (entry) {
      var card = element(cards, 'div', entry[0], 'statistics-card');
      element(card, 'strong', entry[1] || '—');
    });
    chart(searchResults, reports[1].rows || [], start, end);
    var tables = element(searchResults, 'div', '', 'statistics-tables');
    table(element(tables, 'section'), 'Поисковые запросы', reports[2].rows || [], 'Запрос');
    table(element(tables, 'section'), 'Страницы из поиска', reports[3].rows || [], 'Страница');
  }

  function inspect(url, accessToken, current) {
    return post('https://searchconsole.googleapis.com/v1/urlInspection/index:inspect', {
      siteUrl: domain, inspectionUrl: url, languageCode: 'ru-RU'
    }, accessToken).then(function (report) {
      indexResults.textContent = '';
      var info = (report.inspectionResult || {}).indexStatusResult || {};
      element(indexResults, 'h3', info.coverageState || 'Статус страницы пока недоступен');
      if (info.lastCrawlTime) {
        element(indexResults, 'p', 'Последний обход: ' + new Date(info.lastCrawlTime).toLocaleString('ru-RU'));
      }
      if (info.googleCanonical) element(indexResults, 'p', 'Канонический адрес Google: ' + info.googleCanonical);
    });
  }

  function run(form, request, interactive) {
    var user = window.firebase && firebase.auth().currentUser;
    if (!user || (!interactive && (!token || owner !== user.uid))) return;
    var status = form === searchForm ? searchStatus : indexStatus;
    var button = form.querySelector('button');
    if (button.disabled) return;
    button.disabled = true;
    if (form === searchForm) searchForm.elements.namedItem('days').disabled = true;
    var runId = revision;
    var access = Promise.resolve(token);
    status.textContent = 'Загружаем данные Search Console…';
    if (!token || owner !== user.uid) {
      try {
        var provider = new firebase.auth.GoogleAuthProvider();
        provider.addScope(readScope);
        access = user.reauthenticateWithPopup(provider).then(function (result) {
          var credential = result.credential;
          if (!credential || !credential.accessToken) throw new Error('missing-token');
          return credential.accessToken;
        });
      } catch (error) {
        access = Promise.reject(error);
      }
    }
    function current() {
      return runId === revision && firebase.auth().currentUser === user;
    }
    access.then(function (accessToken) {
      if (!current()) return;
      token = accessToken;
      owner = user.uid;
      return request(accessToken, current);
    }).then(function () {
      if (current()) status.textContent = '';
    }).catch(function (error) {
      if (!current()) return;
      if (error.disabled) status.textContent = 'Для проекта Google, используемого Studio, нужно включить Search Console API.';
      else if (error.status === 401) {
        token = null;
        status.textContent = 'Доступ Google истёк. Нажми кнопку загрузки ещё раз.';
      } else if (error.status === 403) {
        token = null;
        status.textContent = 'Проверь, что у аккаунта Google есть доступ к ресурсу velardream.com в Search Console.';
      } else if (error.code === 'auth/popup-blocked') {
        status.textContent = 'Браузер заблокировал окно входа Google. Разреши всплывающие окна для Studio.';
      } else status.textContent = 'Не удалось получить данные Search Console. Повтори попытку.';
    }).then(function () {
      if (current()) {
        button.disabled = false;
        if (form === searchForm) searchForm.elements.namedItem('days').disabled = false;
      }
    });
  }

  function loadSearch(interactive) {
    var days = Number(searchForm.elements.namedItem('days').value);
    run(searchForm, function (accessToken, current) {
      return search(days, accessToken, current);
    }, interactive);
  }

  searchForm.onsubmit = function (event) {
    event.preventDefault();
    loadSearch(true);
  };
  searchForm.elements.namedItem('days').onchange = function () { loadSearch(false); };

  indexForm.onsubmit = function (event) {
    event.preventDefault();
    var url;
    try { url = new URL(indexForm.elements.namedItem('page').value.trim()); } catch (_) {}
    if (!url || url.origin !== 'https://velardream.com' || url.username || url.password) {
      indexStatus.textContent = 'Укажи адрес страницы https://velardream.com.';
      return;
    }
    url.hash = '';
    run(indexForm, function (accessToken, current) { return inspect(url.href, accessToken, current); }, true);
  };

  Array.prototype.forEach.call(tabs, function (tab) {
    tab.onclick = function () {
      selected = tab.getAttribute('data-statistics');
      Array.prototype.forEach.call(tabs, function (other) {
        var panel = other.getAttribute('data-statistics');
        other.setAttribute('aria-pressed', String(panel === selected));
        document.getElementById('statistics-' + panel).classList.toggle('hidden', panel !== selected);
      });
      if (selected === 'search') loadSearch(false);
    };
  });

  window.VMM_SEARCH_STATISTICS = {
    open: function () { if (selected === 'search') loadSearch(false); },
    reset: function () {
      revision++;
      token = owner = null;
      searchStatus.textContent = indexStatus.textContent = searchResults.textContent = indexResults.textContent = '';
      searchForm.querySelector('button').disabled = indexForm.querySelector('button').disabled = false;
      searchForm.elements.namedItem('days').disabled = false;
    }
  };
}());
