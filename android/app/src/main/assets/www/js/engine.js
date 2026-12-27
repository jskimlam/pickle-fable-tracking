/* =====================================================================
 * engine.js — 갱신(직접 조회) 순서 제어와 항차 상태 계산
 * ---------------------------------------------------------------------
 * [갱신] 사용자가 갱신 버튼을 누르면 선박 한 척에 대해 차례로
 *   ① Shiptrail (무료·키 없음)     : 위치·24시간 항적(실제 시각)·직전 출항항과 출항 시각·목적지·ETA. 연안 수신이라 수신권 밖은 오래된 값
 *   ② Wingo 공개 API (사용자 키)    : 더 최신 위치·속력·침로·목적지·ETA. 상세 1크레딧, 항적 5크레딧(필요할 때만). 키가 없으면 건너뜀
 *   ③ VesselFinder 선박 상세        : 직전 항만·출항 시각·AIS 입력 ETA·제원 (보조 소스)
 *   ④ 사용자 지정 소스               : 추가 교차 확인용
 *   ⑤ 목적 항만 도선예보(여수)       : 도선사 승선 예정 시각·선석
 *   를 직접 읽는다. 주기적 수신·백그라운드 통신은 없다.
 *   위치는 모든 소스의 실측을 함께 보관해 '수신 시각이 가장 최신인 값'이 현재 위치가 된다.
 *   목적지·ETA 등 항차 값도 수신 시각이 더 최신인 소스가 차지한다 (applyVoyage).
 * [계산] 화면은 view() 가 만든 "항차 상태" 한 덩어리만 보고 그린다.
 *   - 실측(fix)과 추정(추측항법, DR)을 섞지 않고 따로 담는다.
 * ===================================================================== */
(function (root) {
  'use strict';
  var FST = root.FST = root.FST || {};
  var U = FST.Util, R = FST.Route, P = FST.Parsers, B = FST.Bridge, S = FST.Store;
  var E = FST.Engine = {};

  var DR_MAX_HOURS = 96;                               // 이보다 오래된 실측으로는 추정 위치를 만들지 않는다
  var routeCache = {};                                 // 항로 계산 결과 캐시 (같은 입력이면 다시 계산하지 않음)
  var pilotRaw = null;                                 // 여수 도선예보 원본(2분 보관): 전체 갱신 때 선박마다 다시 읽지 않게

  /* ================= 갱신 ================= */

  // 설정에 넣어 둔 Wingo API 키 (없으면 빈 문자열)
  function wingoKey() { return String((S.get().settings || {}).wingoKey || '').trim(); }
  E.hasWingoKey = function () { return !!wingoKey(); };

  // Wingo API 한 번 호출 → Promise<{ok, data} | {ok:false, error}>
  // 성공(200)했을 때만 사용 크레딧을 센다 (응답 헤더의 남은 크레딧은 CORS 때문에 화면에서 읽을 수 없어 앱이 직접 센다)
  function wingoApi(url, cost) {
    var key = wingoKey();
    if (!key) return Promise.resolve({ ok: false, error: 'nokey' });
    return B.apiGet(url, { 'X-API-Key': key }, 15000).then(function (r) {
      if (r.status === 200 && r.data != null) {
        var st = S.get().settings;
        st.wingoUsed = (st.wingoUsed || 0) + cost;
        return { ok: true, data: r.data };
      }
      var e = r.status === 401 ? 'badkey' : r.status === 402 ? 'credits' : r.status === 429 ? 'ratelimit'
        : r.status === 404 ? 'notfound' : r.status === 0 ? (r.error || 'load') : 'fetch';
      return { ok: false, error: e };
    });
  }

  // 선명·번호 검색 소스 3개 (모두 무료·키 없음): Shiptrail → Wingo 공개 검색 → VesselFinder 검색 화면
  function searchShiptrail(q) {
    return B.scrape({ url: P.shiptrailPageUrl('find-' + q), script: P.shiptrailScript({ kind: 'find', query: q }), timeoutMs: 20000 }).then(function (res) {
      var r = res.ok ? P.parseShiptrailSearch(res.data) : { ok: false, error: res.error, list: [] };
      r.src = 'shiptrail';
      return r;
    });
  }
  function searchWingoPublic(q) {
    return B.scrape({ url: P.wingoSearchUrl(q), script: P.wingoSearchScript(), timeoutMs: 15000 }).then(function (res) {
      var r = res.ok ? P.parseWingoSearch(res.data) : { ok: false, error: res.error, list: [] };
      r.src = 'wingo';
      return r;
    });
  }
  function searchVf(q) {
    return B.scrape({ url: P.vfSearchUrl(q), script: P.vfSearchScript(), timeoutMs: 20000 }).then(function (res) {
      if (!res.ok) return { ok: false, error: res.error, list: [], src: 'vf' };
      var r = P.parseVfSearch(res.data);
      r.src = 'vf';
      return r;
    });
  }
  function hasList(r) { return !!(r && r.ok && r.list && r.list.length); }

  // 선명·번호로 선박 후보 찾기: 앞 소스에서 결과가 나오면 거기서 멈춘다 (Shiptrail 은 정확히 일치한 것이 있을 때만)
  E.searchByName = function (name) {
    var first = null;
    return searchShiptrail(name).then(function (r1) {
      if (hasList(r1) && r1.list.some(function (x) { return !x.nearMatch; })) return r1;
      first = hasList(r1) ? r1 : null;                 // 비슷한 이름뿐이면 일단 보관하고 다른 소스도 본다
      return searchWingoPublic(name).then(function (r2) {
        if (hasList(r2)) return r2;
        return searchVf(name).then(function (r3) {
          if (hasList(r3)) return r3;
          return first || (r3.ok ? r3 : r2.ok ? r2 : r1.ok ? r1 : r3);
        });
      });
    });
  };

  // 선박 한 척 갱신. onStep(단계이름, 상태) 으로 진행 상황을 알려 준다. → Promise<요약>
  E.refreshVessel = function (v, onStep) {
    var now = Date.now();
    var step = onStep || function () {};
    var summary = { vessel: v.id, steps: [] };
    var stTrackN = 0;                                   // Shiptrail 이 준 최근 24시간 항적 점 수 (Wingo 항적을 따로 받을지 판단)

    function record(id, label, r) {                    // 소스별 결과를 선박에 기록
      v.src[id] = { ok: !!r.ok, at: Date.now(), error: r.ok ? '' : (r.error || 'unknown'), label: label, info: r.info || '' };
      summary.steps.push({ id: id, label: label, ok: !!r.ok, error: v.src[id].error, info: v.src[id].info });
      step(label, r.ok ? 'ok' : 'fail');
    }

    // ⓪ MMSI 확보: Shiptrail 은 MMSI 로만 조회되므로, 없으면 검색으로 알아낸다
    function doResolve() {
      if (v.mmsi) return Promise.resolve();
      var q = v.imo || v.name;
      if (!q) return Promise.resolve();
      step('선박 검색', 'run');
      return searchShiptrail(q).then(function (r) {
        var hit = r.ok ? P.pickWingoMatch(r.list, v) : null;
        if (hit) return hit;
        return searchWingoPublic(q).then(function (r2) { return r2.ok ? P.pickWingoMatch(r2.list, v) : null; });
      }).then(function (hit) {
        if (!hit) { record('find', '선박 검색', { ok: false, error: 'notfound' }); return; }
        v.mmsi = hit.mmsi;
        if (!v.imo && hit.imo) v.imo = hit.imo;
        record('find', '선박 검색', { ok: true, info: hit.name + ' · MMSI ' + hit.mmsi });
      });
    }

    // ① Shiptrail (무료): 위치·24시간 항적(실제 시각)·직전 출항항과 출항 시각·목적지·ETA
    function doShiptrail() {
      if (!v.mmsi) { record('shiptrail', 'Shiptrail', { ok: false, error: 'noid' }); return Promise.resolve(); }
      step('Shiptrail', 'run');
      return B.scrape({ url: P.shiptrailPageUrl('ship-' + v.mmsi), script: P.shiptrailScript({ kind: 'ship', mmsi: String(v.mmsi) }), timeoutMs: 25000 }).then(function (res) {
        if (!res.ok) { record('shiptrail', 'Shiptrail', { ok: false, error: P.isChallenge(res.title, '') ? 'challenge' : res.error }); return; }
        var d = P.parseShiptrailShip(res.data, Date.now());
        if (!d.ok) { record('shiptrail', 'Shiptrail', d); return; }
        stTrackN = d.track.filter(function (q) { return Date.now() - q.t < 24 * 36e5; }).length;
        applyShiptrail(v, d);
        record('shiptrail', 'Shiptrail', { ok: true, info: '마지막 수신 ' + (d.posTs ? U.ago(d.posTs, Date.now()) : '시각 미상') + (d.onMap ? '' : ' · 수신 끊김') });
      });
    }

    // ② Wingo API (키가 있을 때): 선박 상세 1크레딧. 항적(5크레딧)은 꼭 필요할 때만
    function doWingo() {
      var id = v.mmsi || v.imo;
      if (!id) { record('wingo', 'Wingo API', { ok: false, error: 'noid' }); return Promise.resolve(); }
      if (!wingoKey()) { record('wingo', 'Wingo API', { ok: false, error: 'nokey' }); return Promise.resolve(); }
      step('Wingo API', 'run');
      return wingoApi(P.wingoApiDetailUrl(id), P.WINGO_COST.detail).then(function (r) {
        if (!r.ok) { record('wingo', 'Wingo API', r); return; }
        var d = P.parseWingoApiVessel(r.data, Date.now());
        if (!d.ok) { record('wingo', 'Wingo API', d); return; }
        // 항적은 Shiptrail 이 못 준 배(수신권 밖)가 움직이는 중이고, 하루 안에 받은 적이 없을 때만 받는다
        var wantTrack = stTrackN < 3 && d.posTs != null && Date.now() - d.posTs < 48 * 36e5 && (d.sog == null || d.sog >= 1) &&
          (!v.voyage.wingoTrackAt || Date.now() - v.voyage.wingoTrackAt > 24 * 36e5);
        var tp = wantTrack ? wingoApi(P.wingoApiTrackUrl(id, 24), P.WINGO_COST.track) : Promise.resolve(null);
        return tp.then(function (tr) {
          var pts = tr && tr.ok ? P.parseWingoApiTrack(tr.data) : [];
          applyWingoApi(v, d, pts);
          if (tr && tr.ok) v.voyage.wingoTrackAt = Date.now();
          record('wingo', 'Wingo API', { ok: true, info: (d.posTs ? '위치 수신 ' + U.ago(d.posTs, Date.now()) : '수신 시각 미상') +
            (tr && tr.ok ? ' · 항적 ' + pts.length + '점' : '') + (tr && !tr.ok ? ' · 항적 실패(' + B.errorText(tr.error) + ')' : '') });
        });
      });
    }

    // ③ VesselFinder (직전 항만·출항 시각·AIS ETA·제원 보충)
    function doVf() {
      var url = P.vfDetailUrl(v);
      if (!url) { record('vf', 'VesselFinder', { ok: false, error: 'noid' }); return Promise.resolve(); }
      step('VesselFinder', 'run');
      return B.scrape({ url: url, script: P.dumpScript(2500, '#djson'), timeoutMs: 22000 }).then(function (res) {
        if (!res.ok) { record('vf', 'VesselFinder', { ok: false, error: P.isChallenge(res.title, '') ? 'challenge' : res.error }); return; }
        var d = P.parseVesselFinder(res.data, Date.now());
        if (!d.ok) { record('vf', 'VesselFinder', d); return; }
        applyVf(v, d);
        record('vf', 'VesselFinder', { ok: true, info: d.posAgeText ? '위치 수신 ' + d.posAgeText : '' });
      });
    }

    // ③' Maritime Optima 공개 페이지 (직전 출항항: 다른 무료 소스가 놓치는 중국 항만 입출항 보충)
    function doMo() {
      var url = P.moUrl(v);
      if (!url) { record('mo', 'Maritime Optima', { ok: false, error: 'noid' }); return Promise.resolve(); }
      step('Maritime Optima', 'run');
      return B.scrape({ url: url, script: P.dumpScript(2500, ''), timeoutMs: 20000 }).then(function (res) {
        if (!res.ok) { record('mo', 'Maritime Optima', { ok: false, error: P.isChallenge(res.title, '') ? 'challenge' : res.error }); return; }
        var d = P.parseMaritimeOptima(res.data, v, Date.now());
        if (!d.ok) { record('mo', 'Maritime Optima', d); return; }
        v.voyage = v.voyage || {};
        if (d.fromText) v.voyage.moFrom = { text: d.fromText, ts: d.fromTs };
        record('mo', 'Maritime Optima', { ok: true, info: d.fromText ? d.fromText + ' ' + U.fmtKst(d.fromTs) + ' 출항' : '출항 기록 없음(입항 중)' });
      });
    }

    // ④ 사용자 지정 소스 (설정에 등록한 순서대로)
    function doCustom() {
      var list = (S.get().settings.customSources || []).filter(function (c) { return c.url; });
      return list.reduce(function (chain, c) {
        return chain.then(function () {
          var url = P.fillTemplate(c.url, v);
          step(c.name, 'run');
          return B.scrape({ url: url, script: P.dumpScript(9000, ''), timeoutMs: 30000 }).then(function (res) {
            var sid = 'c:' + c.id;
            if (!res.ok) { record(sid, c.name, { ok: false, error: P.isChallenge(res.title, '') ? 'challenge' : res.error }); return; }
            if (P.isChallenge(res.data.title, res.data.text)) { record(sid, c.name, { ok: false, error: 'challenge' }); return; }
            var g = P.parseGeneric(res.data.text);
            if (!g.ok) { record(sid, c.name, g); return; }
            var ageMs = P.agoToMs(g.posTimeText);      // "12 min ago" 같은 표기가 있으면 그만큼 과거로
            S.addFix(v, {
              t: Date.now() - (ageMs || 0), lat: g.lat, lon: g.lon, sog: g.sog, cog: g.cog,
              src: sid, timeAssumed: ageMs == null       // 수신 시각을 못 읽었으면 '조회 시각으로 간주' 표시
            });
            if (g.destText && !v.voyage.destText) v.voyage.destText = g.destText;
            record(sid, c.name, { ok: true, info: U.fmtPos(g.lat, g.lon) });
          });
        });
      }, Promise.resolve());
    }

    // ⑤ 도선예보 (목적 항만이 지원 대상일 때만)
    function doPilot() {
      // 목적지와 상관없이 모든 선박에 대해 예보표를 본다: 표에 올라와 있으면 도선사회가 배정한 실제 여수·광양 일정이다
      var port = v.destPortId && R.portById(v.destPortId);
      if (port && port.pilot !== 'yspilot') { v.pilotRows = []; return Promise.resolve(); } // 사용자가 다른 항만으로 지정했으면 조회하지 않는다
      step('여수 도선예보', 'run');
      var dates = [0, 1, 2].map(function (k) { return U.kstYmd(Date.now(), k); }); // 오늘·내일·모레
      var pkey = dates.join(',');
      var pq = (pilotRaw && pilotRaw.key === pkey && Date.now() - pilotRaw.t < 120000) ? Promise.resolve(pilotRaw.res) // 같은 갱신 안에서는 한 번만 읽는다
        : B.scrape({ url: P.YSPILOT_URL, script: P.yspilotScript(dates), timeoutMs: 25000 }).then(function (r) {
          if (r.ok) pilotRaw = { key: pkey, t: Date.now(), res: r };
          return r;
        });
      return pq.then(function (res) {
        if (!res.ok) { record('yspilot', '여수 도선예보', { ok: false, error: res.error }); return; }
        var d = P.parseYsPilot(res.data, v);
        if (!d.ok) { record('yspilot', '여수 도선예보', d); return; }
        v.pilotRows = d.rows;
        record('yspilot', '여수 도선예보', { ok: true, info: d.rows.length ? d.rows.length + '건 일치' : '예보에 아직 없음' });
      });
    }

    return doResolve().then(doShiptrail).then(doWingo).then(doVf).then(doMo).then(doCustom).then(doPilot).then(function () {
      v.lastRefresh = now;
      routeCache = {};                                 // 위치가 바뀌었을 수 있으니 항로 캐시 비움
      S.save();
      return summary;
    });
  };

  // 설정 화면의 '키 확인': 선택한 선박의 Wingo 상세를 한 번(1크레딧) 불러 값을 반영하고 결과 문장을 돌려준다
  E.wingoCheck = function (v) {
    var id = v && (v.mmsi || v.imo);
    if (!id) return Promise.resolve({ ok: false, text: B.errorText('noid') });
    return wingoApi(P.wingoApiDetailUrl(id), P.WINGO_COST.detail).then(function (r) {
      if (!r.ok) { S.save(); return { ok: false, text: B.errorText(r.error) }; }
      var d = P.parseWingoApiVessel(r.data, Date.now());
      if (!d.ok) { S.save(); return { ok: false, text: B.errorText(d.error) }; }
      applyWingoApi(v, d, []);
      routeCache = {};
      S.save();
      return { ok: true, text: 'Wingo 키가 정상입니다. ' + v.name + ' 위치 수신 ' + (d.posTs ? U.ago(d.posTs, Date.now()) : '시각 미상') + ' (1크레딧 사용)' };
    });
  };

  // 항적에서 마지막 '정지 구간'을 찾아 근처 항만을 출항지로 추정한다.
  // 조건: 0.5해리 안에 3점 이상 모여 있고, 지금은 그곳에서 3해리 넘게 떠났고, 15해리 안에 등록 항만이 있을 것
  // times 가 있으면(항적 점마다 실제 시각) 출항 시각도 그 시각으로 잡는다
  function trackOrigin(track, here, sog, times) {
    if (!track || track.length < 3 || sog == null || sog < 3) return null; // 지금 움직이고 있을 때만 의미가 있다
    for (var i = track.length - 2; i >= 0; i--) {                          // 끝(현재)에서 거꾸로 훑는다
      if (U.distNm(track[i], track[i + 1]) > 0.5) continue;                // 정지 구간이 아님
      var c = track[i];
      var near = 0;                                                        // c 반경 0.5해리 안의 점 수 (같은 점이 한 번 반복된 것은 정지가 아니다)
      for (var q = 0; q < track.length; q++) if (U.distNm(track[q], c) <= 0.5) near++;
      if (near < 3) continue;
      if (U.distNm(c, here) < 3) continue;                                 // 아직 그 자리 근처: 출항 전·직후
      var port = R.nearPort(c, 15);
      if (!port) return null;                                              // 바다 위 대기(투묘)였음 → 기항 아님
      var along = 0;                                                       // 정지 지점 → 현재까지 항적 길이
      for (var k = i + 1; k < track.length; k++) along += U.distNm(track[k - 1], track[k]);
      along += U.distNm(track[track.length - 1], here);
      return { portId: port.id, lat: c[0], lon: c[1], alongNm: along, depTs: times && times[i + 1] ? times[i + 1] : null };
    }
    return null;
  }

  // 항적 안의 정지 구간으로 출항지를 추정해 항차에 기록한다 (목적지가 바뀌었으면 이전 추정은 버린다)
  function setTrackOrigin(v, pts, here, sog, posTs, destKey) {
    var vo = v.voyage = v.voyage || {};
    var arr = pts.map(function (q) { return [q.lat, q.lon]; });
    var to = trackOrigin(arr, here, sog, pts.map(function (q) { return q.t; }));
    if (to) {
      to.dest = destKey || '';                                              // 어느 항차에 대한 추정인지 표시
      if (!to.depTs && to.alongNm != null) to.depTs = Math.round(posTs - to.alongNm / Math.max(sog || 0, 6) * 36e5);
      vo.trackOrigin = to;
    } else if (vo.trackOrigin && vo.trackOrigin.dest !== (destKey || '')) {
      vo.trackOrigin = null;
    }
  }

  // 항적 점들을 실측으로 기록: 현재 위치와 같은 점·너무 촘촘한 점·다른 소스가 이미 기록한 점은 솎아 낸다
  function addTrackFixes(v, pts, src, here) {
    var kept = [], last = null;
    pts.forEach(function (q) {
      if (here && U.distNm([q.lat, q.lon], here) < 0.05) return;
      if (last && U.distNm([last.lat, last.lon], [q.lat, q.lon]) < 0.3) return;
      var dup = v.fixes.some(function (f) { return Math.abs(f.t - q.t) < 12e4 && U.distNm([f.lat, f.lon], [q.lat, q.lon]) < 0.2; });
      if (dup) return;
      kept.push(q);
      last = q;
    });
    kept.slice(-60).forEach(function (q) { S.addFix(v, { t: q.t, lat: q.lat, lon: q.lon, sog: q.sog, cog: q.cog, src: src }); });
  }

  // 항차 값(목적지·ETA·흘수·속력·침로)은 '수신 시각이 더 최신인 소스'가 차지한다.
  // 더 오래된 소스는 비어 있는 칸만 채운다 (오래된 값이 새 값을 덮지 않게)
  function applyVoyage(v, d) {
    var vo = v.voyage = v.voyage || {};
    var nowTs = Date.now();
    // 낡은 항해정보(ETA 가 출항 이전이거나 3일 넘게 지남)는 선원이 갱신하지 않은 지난 항차 값이다. 같은 메시지의 목적지도 함께 버린다
    if (d.etaTs && E.etaStale(vo, d.etaTs, nowTs)) {
      d = { posTs: d.posTs, destText: '', etaTs: null, draught: d.draught, sog: d.sog, cog: d.cog, staleEtaTs: d.etaTs };
    }
    var curStale = !!(vo.etaTs && E.etaStale(vo, vo.etaTs, nowTs));
    var nd = U.normName(d.destText || ''), no = U.normName(vo.destText || '');
    var newer = d.posTs != null && (vo.posTs == null || d.posTs >= vo.posTs);
    if (newer) {
      if (nd && nd !== no) { vo.etaTs = null; vo.etaText = ''; vo.etaKind = ''; } // 목적지가 바뀌었으면 이전 ETA 는 무효
      if (d.destText) vo.destText = d.destText;
      if (d.etaTs) { vo.etaTs = d.etaTs; vo.etaText = d.etaText || ''; vo.etaKind = d.etaKind || 'ETA'; }
      if (d.draught != null) vo.draught = d.draught;
      if (d.sog != null) vo.sog = d.sog;
      if (d.cog != null) vo.cog = d.cog;
      vo.posTs = d.posTs;
    } else {
      if (curStale && d.etaTs) {                       // 지금 들고 있는 항해정보가 낡았으면, 더 오래된 소스라도 유효한 목적지·ETA 가 이긴다
        if (d.destText) vo.destText = d.destText;
        vo.etaTs = d.etaTs; vo.etaText = d.etaText || ''; vo.etaKind = d.etaKind || 'ETA';
      }
      if (d.destText && !vo.destText) vo.destText = d.destText;
      if (d.etaTs && !vo.etaTs && (!no || nd === no)) { vo.etaTs = d.etaTs; vo.etaText = d.etaText || ''; vo.etaKind = d.etaKind || 'ETA'; }
      if (d.draught != null && vo.draught == null) vo.draught = d.draught;
      if (d.sog != null && vo.sog == null) vo.sog = d.sog;
      if (d.cog != null && vo.cog == null) vo.cog = d.cog;
    }
    if (d.staleEtaTs) vo.staleEtaTs = d.staleEtaTs;     // 버린 값은 화면에 '낡은 값'으로 알리려고 남긴다
    else if (d.etaTs) vo.staleEtaTs = null;
    vo.at = nowTs;
  }

  E._applyVoyage = applyVoyage;                       // 테스트용 공개

  // 제원(번호·호출부호·선종·국적·크기)을 비어 있는 칸에 채운다
  function applyIdentity(v, d) {
    ['imo', 'mmsi', 'callsign'].forEach(function (k) { if (d[k] && !v[k]) v[k] = d[k]; });
    if (d.type && !v.type) v.type = d.type;
    if (d.flag && !v.flag) v.flag = d.flag;
    if (d.loa && !v.loa) v.loa = d.loa;
    if (d.name && (!v.name || /^(IMO|MMSI) \d+$/.test(v.name))) v.name = d.name.toUpperCase(); // 번호로만 등록했던 배는 선명을 채운다
  }

  // Wingo API 에서 읽은 값을 선박에 반영: 위치는 실측, 항적도 실제 시각이 있는 실측으로 기록
  function applyWingoApi(v, d, pts) {
    applyIdentity(v, d);
    if (d.category && !v.type) v.type = d.category;
    var posTs = d.posTs || Date.now();
    var here = [d.lat, d.lon];
    S.addFix(v, { t: posTs, lat: d.lat, lon: d.lon, sog: d.sog, cog: d.cog != null ? d.cog : d.heading, src: 'wingo',
      timeAssumed: d.posTs == null ? true : undefined, acc: d.accuracyM != null ? d.accuracyM : undefined });
    if (pts && pts.length) {
      addTrackFixes(v, pts, 'wingo', here);
      setTrackOrigin(v, pts, here, d.sog, posTs, d.destText);
    }
    var vo = v.voyage = v.voyage || {};
    if (d.navStatus != null) vo.navCode = d.navStatus;
    applyVoyage(v, { posTs: d.posTs, destText: d.destText, etaTs: d.etaTs, draught: d.draught, sog: d.sog, cog: d.cog });
  }

  // Shiptrail 에서 읽은 값을 선박에 반영: 위치·항적(실제 시각)·직전 출항항(출항 시각 포함)
  function applyShiptrail(v, d) {
    applyIdentity(v, d);
    var posTs = d.posTs || Date.now();
    var here = [d.lat, d.lon];
    S.addFix(v, { t: posTs, lat: d.lat, lon: d.lon, sog: d.sog, cog: d.cog != null ? d.cog : d.heading, src: 'shiptrail',
      timeAssumed: d.posTs == null ? true : undefined });
    if (d.track && d.track.length) {
      addTrackFixes(v, d.track, 'shiptrail', here);
      if (!d.fromTs) setTrackOrigin(v, d.track, here, d.sog, posTs, d.destText);   // 출항 기록이 없을 때만 항적에서 추정
    }
    var vo = v.voyage = v.voyage || {};
    vo.stFrom = d.fromText && d.fromTs ? { text: d.fromText, ts: d.fromTs } : null;  // 직전 출항항 (이번 항차의 출발지)
    vo.stPosTs = d.posTs;                                                           // 이 기록이 얼마나 최신인지 (오래되면 출항지로 쓰지 않는다)
    applyVoyage(v, { posTs: d.posTs, destText: d.destText, etaTs: d.etaTs, draught: d.draught, sog: d.sog, cog: d.cog });
  }

  // VesselFinder 에서 읽은 값을 선박에 반영 (직전 항만·출항 시각은 항상, 나머지는 더 최신인 소스가 있으면 빈 칸만 채움)
  function applyVf(v, d) {
    ['imo', 'mmsi', 'callsign', 'type', 'flag'].forEach(function (k) { if (d[k]) v[k] = d[k]; });
    if (d.dwt) v.dwt = d.dwt;
    if (d.loa) v.loa = d.loa;
    if (d.name && U.normName(d.name) && !v.name) v.name = d.name.toUpperCase();
    var vo = v.voyage = v.voyage || {};
    applyVoyage(v, { posTs: d.posTs, destText: d.destText, etaTs: d.etaTs, etaText: d.etaText, etaKind: d.etaKind,
      draught: d.draught, sog: d.sog, cog: d.cog });
    vo.lastPortText = d.lastPortText || vo.lastPortText || '';
    vo.atdTs = d.atdTs || vo.atdTs || null;
    vo.navStatus = d.navStatus || '';
    vo.posAgeText = d.posAgeText || '';
    vo.satNote = d.satNote || '';
    if (d.lat != null && d.coarse) {                   // 1도 단위 개략 위치는 항적에 넣지 않고 따로 보관
      v.voyage.coarse = { lat: d.lat, lon: d.lon, ts: d.posTs };
    } else if (d.lat != null && d.posTs) {             // 정밀 좌표가 나온 경우에만 실측으로 기록
      S.addFix(v, { t: d.posTs, lat: d.lat, lon: d.lon, sog: d.sog, cog: d.cog, src: 'vf' });
    }
  }

  // 손으로 위치 입력 (대리점 통보, Wingo 화면을 보고 옮겨 적는 경우)
  E.addManualFix = function (v, o) {
    var ok = S.addFix(v, { t: o.t || Date.now(), lat: +o.lat, lon: +o.lon, sog: o.sog === '' || o.sog == null ? null : +o.sog,
      cog: o.cog === '' || o.cog == null ? null : +o.cog, src: 'manual' });
    routeCache = {};
    S.save();
    return ok;
  };

  /* ================= 계산 ================= */

  // 목적 항만: 사용자가 고른 값 우선, 없으면 AIS 목적지 문구에서 추정
  E.ORIGIN_MIN_KN = 3;                                  // 출항 후 평균 속력이 이보다 느리면 출항 기록이 낡은 것으로 본다
  E.PILOT_MAX_NM = 1000;  // 3일 예보에 닿을 수 있는 한계 거리 (약 14노트 × 72시간). 이보다 멀면 이름만 같은 다른 배의 줄로 본다
  // 아직 끝나지 않은 도선 일정이 있는가 (여수 도선예보에 이 배가 올라와 있는가)
  E.hasLivePilot = function (v, now) {
    now = now || Date.now();
    return (v.pilotRows || []).some(function (r) { return r.ts && r.ts > now - 3 * 36e5 && r.spec !== '완료'; });
  };
  // 목적 항만. 우선순위: 사용자가 고른 값 > 여수 도선예보에 올라와 있음(도선사회가 배정한 실제 일정) > AIS 목적지
  E.destPort = function (v, now) {
    if (v.destPortId && R.portById(v.destPortId)) return R.portById(v.destPortId);
    if (E.hasLivePilot(v, now)) return R.portById('yeosu');
    return R.matchPort(v.voyage && v.voyage.destText) || null;
  };
  // 사용자가 목적지를 따로 지정했는데 AIS 목적지가 다른 항만이면 그 AIS 항만 (경고용)
  E.destConflict = function (v) {
    if (!v.destPortId) return null;
    var up = R.portById(v.destPortId), ap = R.matchPort(v.voyage && v.voyage.destText);
    return (up && ap && ap.id !== up.id) ? { user: up, ais: ap, text: v.voyage.destText } : null;
  };
  // 모든 선박의 목적지를 AIS 자동 추적으로 되돌린다
  E.resetDestAuto = function () {
    var n = 0;
    S.get().vessels.forEach(function (v) { if (v.destPortId) { v.destPortId = ''; n++; } });
    routeCache = {};
    S.save();
    return n;
  };
  // 낡은 AIS ETA 판정: 출항 시각보다 이르거나(지난 항차 값), 지난 지 3일이 넘은 값
  var ETA_STALE_MS = 3 * 864e5;
  E.etaStale = function (vo, etaTs, now, depExtra) {
    if (!etaTs) return false;
    if (now - etaTs > ETA_STALE_MS) return true;
    var deps = [vo && vo.atdTs, vo && vo.stFrom && vo.stFrom.ts, depExtra].filter(function (x) { return x; });
    return deps.some(function (t) { return etaTs < t; });
  };
  // 출항 항만과 그 근거. 우선순위: 사용자가 고른 값 > Maritime Optima(더 최근일 때) > Shiptrail 출항 기록 > 항적의 정지 지점 > VesselFinder 직전 항만 > 예비값(이관값)
  // → {port, kind:'user'|'mo'|'st'|'track'|'vf'|'hint', ts, tsEst, text}
  E.originInfo = function (v) {
    var vo = v.voyage || {};
    var vfPort = R.matchPort(vo.lastPortText);
    if (v.originPortId && v.originUser) {
      var up = R.portById(v.originPortId);
      if (up) return { port: up, kind: 'user', ts: vfPort && vfPort.id === up.id ? vo.atdTs : null, tsEst: false, text: up.ko };
    }
    // Maritime Optima 의 출항 기록이 다른 소스보다 최근이면 그것이 이번 항차의 출항지다 (다른 소스가 중간 기항을 놓친 경우)
    var mo = vo.moFrom, H12 = 12 * 36e5;
    if (mo && mo.text && mo.ts && (!vo.atdTs || mo.ts > vo.atdTs + H12 || !vo.lastPortText) && (!vo.stFrom || !vo.stFrom.ts || mo.ts > vo.stFrom.ts + H12) &&
        (!vo.trackOrigin || !vo.trackOrigin.depTs || mo.ts > vo.trackOrigin.depTs - H12)) {
      var moPort = R.matchPort(mo.text);
      return { port: moPort, kind: 'mo', ts: mo.ts, tsEst: false, text: (moPort && moPort.ko) || mo.text };
    }
    // Shiptrail 이 AIS 로 감지한 직전 출항항. 아래 두 경우는 지난 항차의 기록일 수 있어 쓰지 않는다:
    //  ① VesselFinder 의 출항 시각이 더 최근인 경우  ② Shiptrail 수신이 가장 최근 실측보다 12시간 넘게 오래된 경우(그 사이 다른 항차로 넘어갔을 수 있음)
    var sf = vo.stFrom;
    if (sf && sf.text && sf.ts) {
      var lastFixT = v.fixes && v.fixes.length ? v.fixes[v.fixes.length - 1].t : 0;
      var stFresh = vo.stPosTs != null && lastFixT - vo.stPosTs < 12 * 36e5;
      var stPort = R.matchPort(sf.text);
      if (stPort && stFresh && (!vo.atdTs || sf.ts >= vo.atdTs - 10 * 6e4)) {
        return { port: stPort, kind: 'st', ts: sf.ts, tsEst: false, text: stPort.ko };
      }
    }
    var to = vo.trackOrigin;
    if (to && R.portById(to.portId)) {
      var tp = R.portById(to.portId);
      return { port: tp, kind: 'track', ts: to.depTs || null, tsEst: true, text: tp.ko };
    }
    if (vfPort || vo.lastPortText) {
      return { port: vfPort, kind: 'vf', ts: vo.atdTs || null, tsEst: false, text: (vfPort && vfPort.ko) || vo.lastPortText };
    }
    var hp = v.originHint && R.portById(v.originHint);  // 마지막 예비값: 피클 이관 출항지 등 (갱신 전 임시)
    if (hp) return { port: hp, kind: 'hint', ts: null, tsEst: false, text: hp.ko };
    return null;
  };
  E.originPort = function (v) { var o = E.originInfo(v); return o ? o.port : null; };

  // 소스 id → 화면 표시 이름
  E.srcName = function (src) {
    if (src === 'wingo') return 'Wingo Marine';
    if (src === 'shiptrail') return 'Shiptrail';
    if (src === 'wingo-find' || src === 'find') return '선박 검색';
    if (src === 'vf') return 'VesselFinder';
    if (src === 'mo') return 'Maritime Optima';
    if (src === 'manual') return '수동 입력';
    if (src === 'seed') return '피클 이관값';
    if (src && src.indexOf('c:') === 0) {
      var id = src.slice(2), hit = (S.get().settings.customSources || []).filter(function (c) { return c.id === id; })[0];
      return hit ? hit.name : '사용자 소스';
    }
    return src || '-';
  };

  function cached(key, fn) {
    if (!routeCache[key]) routeCache[key] = fn();
    return routeCache[key];
  }

  // 화면이 쓰는 항차 상태 한 덩어리
  E.view = function (v, now) {
    now = now || Date.now();
    var vw = { v: v, now: now };
    var fixes = v.fixes || [];
    var fix = fixes.length ? fixes[fixes.length - 1] : null; // 가장 최근 실측
    vw.fix = fix;
    vw.coarse = (!fix && v.voyage && v.voyage.coarse) ? v.voyage.coarse : null; // 실측이 없을 때만 개략 위치 사용
    vw.dest = E.destPort(v, now);
    var oi = E.originInfo(v);
    vw.originInfo = oi;
    vw.origin = oi ? oi.port : null;
    vw.destText = (vw.dest && vw.dest.ko) || (v.voyage && v.voyage.destText) || '';
    vw.originText = oi ? oi.text : '';
    vw.originTs = oi ? oi.ts : null;                    // 출항 시각 (tsEst 면 항적으로 계산한 대략값)
    vw.originTsEst = oi ? oi.tsEst : false;
    vw.originDoubt = false;
    // VesselFinder 직전 항만이 목적지와 같은데 배가 그곳에서 멀리 있으면, 기항을 놓친 오래된 기록일 가능성이 크다
    if (oi && oi.kind === 'vf' && vw.origin && vw.dest && vw.origin.id === vw.dest.id && fix &&
        U.distNm([fix.lat, fix.lon], [vw.dest.lat, vw.dest.lon]) > 20) {
      vw.originDoubt = true;
      vw.origin = null;                                  // 지도에 엉뚱한 추정선을 그리지 않는다
      vw.originText = '직전 항만 미확인';
      vw.originTs = null;
    }

    // 속력·침로: 실측에 없으면 VesselFinder 값으로 보충
    vw.sog = fix && fix.sog != null ? fix.sog : (v.voyage && v.voyage.sog != null ? v.voyage.sog : null);
    vw.cog = fix && fix.cog != null ? fix.cog : (v.voyage && v.voyage.cog != null ? v.voyage.cog : null);

    // 실측 신선도
    vw.fixAgeH = fix ? (now - fix.t) / 36e5 : null;
    vw.fresh = !fix ? 'none' : vw.fixAgeH < 1 ? 'fresh' : vw.fixAgeH < 6 ? 'ok' : vw.fixAgeH < 24 ? 'aging' : 'stale';

    // 앞으로 갈 항로 (실측 위치 → 목적 항만)
    vw.future = [];
    if (fix && vw.dest) {
      vw.future = cached('f|' + fix.lat.toFixed(3) + '|' + fix.lon.toFixed(3) + '|' + vw.dest.id, function () {
        return R.toPort([fix.lat, fix.lon], vw.dest);
      });
    }
    var totalAhead = vw.future.length > 1 ? U.pathNm(vw.future) : null; // 실측 시점의 잔여 거리

    // 추측항법(DR): 실측 이후 같은 속력으로 항로를 따라갔다고 가정한 "지금쯤 위치"
    vw.dr = null;
    vw.arrivedEst = false;
    if (fix && totalAhead != null && vw.sog != null && vw.sog >= 0.5 && vw.fixAgeH > 0.05 && vw.fixAgeH <= DR_MAX_HOURS) {
      var adv = vw.sog * vw.fixAgeH;                   // 그동안 갔을 거리
      var pa = U.pointAlong(vw.future, adv);
      vw.dr = { lat: pa.pos[0], lon: pa.pos[1], bearing: pa.bearing, advNm: Math.min(adv, totalAhead) };
      vw.arrivedEst = adv >= totalAhead;               // 계산상 이미 도착했을 시간
    }
    vw.cur = vw.dr ? { lat: vw.dr.lat, lon: vw.dr.lon, est: true } : fix ? { lat: fix.lat, lon: fix.lon, est: false } : null;
    vw.heading = vw.dr ? vw.dr.bearing : vw.cog != null ? vw.cog : (vw.future.length > 1 ? U.bearing(vw.future[0], vw.future[1]) : 0);

    // 잔여 거리와 계산 ETA
    vw.remainNm = totalAhead == null ? null : Math.max(0, totalAhead - (vw.dr ? vw.dr.advNm : 0));
    vw.etaCalc = (vw.remainNm != null && vw.sog != null && vw.sog >= 0.5) ? now + vw.remainNm / vw.sog * 36e5 : null;

    // 지나온 길: 출항지 → 첫 실측(추정선) + 실측들 사이
    vw.pastEst = [];                                   // 출항지 ~ 첫 실측 (기록이 없어 추정)
    vw.pastTrack = [];                                 // 실측 기록을 이은 선
    var segFx = fixes;                                 // 이번 항차로 이어지는 실측만 쓴다
    for (var gi = fixes.length - 1; gi > 0; gi--) {    // 끝에서 거꾸로: 기록 공백이 길고 멀리 떨어졌으면 그 앞은 지난 항차/오래된 값
      if (fixes[gi].t - fixes[gi - 1].t > 12 * 36e5 && U.distNm([fixes[gi].lat, fixes[gi].lon], [fixes[gi - 1].lat, fixes[gi - 1].lon]) > 20) { segFx = fixes.slice(gi); break; }
    }
    if (oi && oi.ts && (oi.kind === 'st' || oi.kind === 'mo')) { // 감지된 출항 시각보다 앞선 실측은 지난 항차 것이다
      var after = segFx.filter(function (f) { return f.t >= oi.ts - 36e5; });
      if (after.length) segFx = after;
    }
    vw.pastGap = segFx.length < fixes.length;            // 오래된 실측을 선에서 뺐는지
    vw.segFixes = segFx;                                 // 지도에 점으로 찍을 실측 (오래된 값 제외)
    if (segFx.length) {
      var f0 = segFx[0];
      if (vw.origin) {
        vw.pastEst = cached('p|' + vw.origin.id + '|' + f0.lat.toFixed(3) + '|' + f0.lon.toFixed(3), function () {
          return R.fromPort(vw.origin, [f0.lat, f0.lon]);
        });
      }
      vw.pastTrack = cached('t|' + segFx.length + '|' + f0.t + '|' + fix.t, function () {
        var pts = [[f0.lat, f0.lon]];
        for (var i = 1; i < segFx.length; i++) {
          var a = [segFx[i - 1].lat, segFx[i - 1].lon], b = [segFx[i].lat, segFx[i].lon];
          if (U.distNm(a, b) < 0.05) continue;         // 사실상 같은 자리
          // 실측점은 그대로 잇되, 직선이 육지를 지나면 바다·강 물길을 따라 잇는다
          var seg = R.trackPath(a, b);
          pts = pts.concat(seg.slice(1));
        }
        return pts;
      });
    }
    // 출항 기록이 낡았는지: 출항 뒤 이틀 넘게 지났는데 평균 속력이 3노트도 안 되면, 그 사이 다른 항구에 들른 것으로 본다
    vw.originStale = null;
    if (oi && vw.origin && oi.ts && (oi.kind === 'st' || oi.kind === 'vf' || oi.kind === 'mo') && segFx.length && fix.t - oi.ts > 48 * 36e5 &&
        U.distNm([fix.lat, fix.lon], [vw.origin.lat, vw.origin.lon]) > 20) {
      var legNm = U.pathNm(vw.pastEst) + (vw.pastTrack.length > 1 ? U.pathNm(vw.pastTrack) : 0);
      var legKn = legNm / ((fix.t - oi.ts) / 36e5);
      if (legKn < E.ORIGIN_MIN_KN) {
        vw.originStale = { text: oi.text, ts: oi.ts, kn: legKn };
        vw.origin = null; vw.originTs = null; vw.originTsEst = false;
        vw.originText = '출항지 확인 불가';
        vw.pastEst = [];                                 // 들른 항구를 모르므로 옛 출항지에서 선을 긋지 않는다
      }
    }
    var sailed = (vw.pastEst.length > 1 ? U.pathNm(vw.pastEst) : 0) + (vw.pastTrack.length > 1 ? U.pathNm(vw.pastTrack) : 0) + (vw.dr ? vw.dr.advNm : 0);
    vw.sailedNm = vw.originStale ? null : sailed;         // 출항지를 모르면 항해 거리도 비워 둔다
    vw.progress = (!vw.originStale && vw.remainNm != null && sailed + vw.remainNm > 0) ? Math.max(0, Math.min(1, sailed / (sailed + vw.remainNm))) : null;

    // 운항 상태
    var berthDist = (vw.cur && vw.dest) ? U.distNm([vw.cur.lat, vw.cur.lon], [vw.dest.lat, vw.dest.lon]) : null;
    vw.state = !vw.cur ? 'unknown'
      : (berthDist != null && berthDist < 1.5 && !vw.cur.est) ? 'arrived'
      : vw.arrivedEst ? 'arrived-est'
      : vw.sog == null ? 'unknown'
      : vw.sog < 0.5 ? 'stopped' : vw.sog < 6 ? 'slow' : 'underway';

    // 도선예보: 아직 끝나지 않은 접안(B) 일정 중 가장 이른 것
    // 목적지가 여수·광양이 아니거나, 예보표(오늘~모레 3일)에 닿기엔 너무 먼 배(PILOT_MAX_NM 초과)면 도선 일정을 쓰지 않는다
    var pilotOk = !!(vw.dest && vw.dest.pilot === 'yspilot') && !(vw.remainNm != null && vw.remainNm > E.PILOT_MAX_NM);
    var rows = !pilotOk ? [] : (v.pilotRows || []).filter(function (r) { return r.ts && r.ts > now - 3 * 36e5 && r.spec !== '완료'; });
    vw.pilotNext = rows.filter(function (r) { return r.kind === 'B'; })[0] || rows[0] || null;
    vw.pilotRows = pilotOk ? (v.pilotRows || []) : [];

    // AIS 에 선박이 입력한 ETA (UTC 로 간주한 값)
    vw.etaAis = (v.voyage && v.voyage.etaKind !== 'ATA' && v.voyage.etaTs) ? v.voyage.etaTs : null;
    vw.etaAisStale = null;                              // 낡아서 쓰지 않는 AIS ETA (화면에 '오래된 값' 으로만 알림)
    if (vw.etaAis && E.etaStale(v.voyage, vw.etaAis, now, vw.originTs)) { vw.etaAisStale = vw.etaAis; vw.etaAis = null; }
    else if (!vw.etaAis && v.voyage && v.voyage.staleEtaTs) vw.etaAisStale = v.voyage.staleEtaTs;
    vw.destConflict = E.destConflict(v);                // 지정한 목적지와 AIS 목적지가 다르면 알린다

    // 대표 ETA: 도선예보 > 계산값 > AIS 입력값 순으로 신뢰
    vw.eta = vw.pilotNext && vw.pilotNext.kind === 'B' ? { ts: vw.pilotNext.ts, kind: 'pilot', label: '도선 승선 예정' }
      : (vw.etaCalc && vw.state !== 'stopped') ? { ts: vw.etaCalc, kind: 'calc', label: '계산 ETA' }
      : vw.etaAis ? { ts: vw.etaAis, kind: 'ais', label: 'AIS 입력 ETA' } : null;

    // 레이캔(도착 허용 기간) 대비
    vw.laycan = null;
    if (vw.eta && (v.laycanStart || v.laycanEnd)) {
      var ds = v.laycanStart ? ymdToTs(v.laycanStart, 0, 0) : null;
      var de = v.laycanEnd ? ymdToTs(v.laycanEnd, 23, 59) : null;
      vw.laycan = (de && vw.eta.ts > de) ? { level: 'late', hours: (vw.eta.ts - de) / 36e5 }
        : (ds && vw.eta.ts < ds) ? { level: 'early', hours: (ds - vw.eta.ts) / 36e5 }
        : { level: 'ok', hours: de ? (de - vw.eta.ts) / 36e5 : null };
    }
    return vw;
  };

  // 'YYYY-MM-DD' (한국 날짜) → 타임스탬프
  function ymdToTs(s, hh, mm) {
    var m = String(s).match(/(\d{4})-(\d{1,2})-(\d{1,2})/);
    return m ? U.kstToTs(+m[1], +m[2], +m[3], hh, mm) : null;
  }

  // 상태 코드를 한글로
  E.stateText = function (st) {
    return { underway: '항해 중', slow: '저속 항해', stopped: '정지·정박', arrived: '도착', 'arrived-est': '도착 추정', unknown: '상태 미확인' }[st] || st;
  };

  E.clearCache = function () { routeCache = {}; };
})(typeof window !== 'undefined' ? window : globalThis);
