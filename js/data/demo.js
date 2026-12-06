/* =====================================================================
 * demo.js — 예시 응답 (2026-11-11 저녁에 실제 페이지에서 받아 둔 내용)
 * ---------------------------------------------------------------------
 * 용도 ① PC 브라우저에서 index.html?demo=1 로 열어 화면을 미리 볼 때
 *      ② tests/ 의 해석 규칙 회귀 테스트
 * 앱(안드로이드)에서는 쓰이지 않는다. 앱은 항상 실제 페이지를 직접 조회한다.
 * ===================================================================== */
(function (root) {
  'use strict';
  root.FST_DEMO = [
    { match: 'wingo-marine.com/api/v1/seo/search?q=SUNRISE', data: {
      title: '', url: 'https://wingo-marine.com/api/v1/seo/search?q=SUNRISE%20SAMBU&limit=10',
      text: '{"items":[{"mmsi":440213000,"name":"SUNRISE SAMBU","imo":9288007,"category":"tanker","flag":"KR","url":"/ship/sunrise-sambu-440213000","lastSeen":"2026-11-11T11:00:21.016Z"}]}'
    } },
    { match: 'wingo-marine.com/api/v1/seo/search', data: {
      title: '', url: 'https://wingo-marine.com/api/v1/seo/search?q=SAMBU&limit=10',
      text: '{"items":[{"mmsi":525008065,"name":"SAMBU","imo":9508732,"category":"tanker","flag":"ID","url":"/ship/sambu-525008065","lastSeen":"2026-11-11T02:37:58.639Z"},{"mmsi":441312000,"name":"PACIFIC SAMBU","imo":9268306,"category":"tanker","flag":"KR","url":"/ship/pacific-sambu-441312000","lastSeen":"2026-11-11T11:04:54.341Z"},{"mmsi":440213000,"name":"SUNRISE SAMBU","imo":9288007,"category":"tanker","flag":"KR","url":"/ship/sunrise-sambu-440213000","lastSeen":"2026-11-11T11:00:21.016Z"}]}'
    } },
    // ---- 2026-12-05 구조(Shiptrail + Wingo API) 예시 응답 ----
    // Shiptrail: 2026-12-05 실제 응답의 구조를 따른 요약 (SUNRISE SAMBU 는 연안 수신이 끊긴 오래된 기록, GOLDEN HANA 는 최신)
    { match: 'shiptrail.io/agents?fst=ship-440213000', data: { title: 'Shiptrail for agents: live ships and ports over MCP', url: 'https://shiptrail.io/agents',
      ship: { mmsi: 440213000, name: 'SUNRISE SAMBU', imo: 9288007, callSign: 'DSNR6', type: 'Tanker', kind: 'tanker', flag: 'South Korea',
        lengthM: 92, beamM: 14, draughtM: 6.5, onMap: false, lastHeard: '2026-11-19T04:56:00.000Z',
        position: { lat: 34.6603, lon: 129.2098, at: '2026-11-19T05:03:00.000Z' },
        voyage: { destination: 'KR USN', boundFor: { locode: 'KRUSN', name: 'Ulsan', country: 'South Korea' }, eta: '2026-11-18T06:00:00.000Z', etaPassed: true } },
      track: { points: [] } } },
    { match: 'shiptrail.io/agents?fst=ship-441428000', data: { title: 'Shiptrail for agents: live ships and ports over MCP', url: 'https://shiptrail.io/agents',
      ship: { mmsi: 441428000, name: 'GOLDEN HANA', imo: 9473664, callSign: 'DSPR5', type: 'Tanker', kind: 'tanker', flag: 'South Korea', aisClass: 'A',
        lengthM: 89, beamM: 15, draughtM: 4.5, onMap: true, lastHeard: '2026-12-05T10:18:52.000Z',
        position: { lat: 22.537483, lon: 120.302277, at: '2026-12-05T10:18:52.000Z', speedKn: 2.2, courseDeg: 138.7, headingDeg: 129, status: 'Under way under engine power' },
        voyage: { destination: 'OPEN SEA', eta: '2026-12-05T15:00:00.000Z', from: { locode: 'TWKHH', name: 'Kaohsiung', country: 'Taiwan' }, departed: '2026-12-05T07:12:39.000Z' } },
      track: { points: [
        ['2026-12-05T07:30:00.000Z', 22.5925, 120.2830, 6.1, 200], ['2026-12-05T08:10:00.000Z', 22.5460, 120.2540, 8.9, 225],
        ['2026-12-05T08:50:00.000Z', 22.5100, 120.2610, 7.4, 150], ['2026-12-05T09:30:00.000Z', 22.5230, 120.2850, 5.2, 120],
        ['2026-12-05T10:00:00.000Z', 22.5380, 120.2990, 3.4, 148], ['2026-12-05T10:18:52.000Z', 22.537483, 120.302277, 2.2, 138.7]] } } },
    { match: 'shiptrail.io/agents?fst=find-', data: { title: 'Shiptrail for agents: live ships and ports over MCP', url: 'https://shiptrail.io/agents',
      found: { query: 'GOLDEN', ships: [
        { mmsi: 441428000, name: 'GOLDEN HANA', imo: 9473664, type: 'Tanker', kind: 'tanker', flag: 'South Korea', onMap: true, lastHeard: '2026-12-05T10:14:31.000Z' },
        { mmsi: 440250000, name: 'GOLDEN SKY HANA', type: 'Tanker', kind: 'tanker', flag: 'South Korea', onMap: false, lastHeard: '2026-12-03T22:55:00.000Z', nearMatch: true },
        { mmsi: 211000001, name: 'GOLDEN HOPE', type: 'Sailing vessel', kind: 'sail', flag: 'Germany', onMap: true, lastHeard: '2026-12-05T10:00:00.000Z' }] } } },
    // Wingo API: 가상 샘플 값 (구조는 OpenAPI 규격). 항적 주소가 상세 주소를 포함하므로 항적을 먼저 둔다
    { match: 'wingo-marine.com/api/public/v1/vessels/440213000/track', data: { status: 200, data: [
      { lat: 31.20, lon: 122.40, sog: 11.0, cog: 80, ts: '2026-12-05T04:00:00.000Z' }, { lat: 31.40, lon: 122.90, sog: 11.1, cog: 79, ts: '2026-12-05T06:00:00.000Z' },
      { lat: 31.70, lon: 123.50, sog: 11.2, cog: 76, ts: '2026-12-05T08:00:00.000Z' }, { lat: 31.95, lon: 124.00, sog: 11.2, cog: 75, ts: '2026-12-05T09:47:54.000Z' }] } },
    { match: 'wingo-marine.com/api/public/v1/vessels/440213000', data: { status: 200, data: {
      mmsi: 440213000, imo: 9288007, name: 'SUNRISE SAMBU', callsign: 'DSNR6', shipType: 80, category: 'tanker', lat: 31.95, lon: 124.0, sog: 11.2, cog: 75,
      heading: 74, navStatus: 0, destination: 'KR GWY', eta: '2026-12-08T03:00:00.000Z', positionTs: '2026-12-05T09:47:54.000Z', positionAccuracyM: 30,
      unverified: false, dimA: 70, dimB: 22, dimC: 7, dimD: 7, draught: 4.2, formerNames: [], formerMmsis: [] } } },
    { match: 'wingo-marine.com/api/public/v1/vessels/999999999', data: { status: 402, data: { message: 'Payment required' } } },
    { match: 'wingo-marine.com/api/public/v1/vessels/888888888', data: { status: 401, data: { message: 'Invalid API key' } } },
    { match: 'wingo-marine.com/ship/v-440213000', data: { // 2026-11-16 로그인 세션으로 받은 실제 응답 (개편 후 형식)
      title: 'SUNRISE SAMBU — IMO 9288007, MMSI 440213000 | Wingo Marine', url: 'https://wingo-marine.com/ship/sunrise-sambu-440213000',
      map: "{\"kind\": \"vessel\", \"gated\": true, \"center\": [38, 123]}",
      live: { status: 200, body: "{\"mmsi\": 440213000, \"lat\": 37.948887, \"lon\": 122.92149, \"sog\": 12, \"cog\": 136, \"heading\": null, \"positionTs\": \"2026-11-16T10:09:49.019Z\", \"track\": [[38.97268, 121.89569], [38.97269, 121.89571], [38.97269, 121.89574], [38.97269, 121.89574], [38.97269, 121.89571], [38.97269, 121.89572], [38.97271, 121.89572], [38.9727, 121.89574], [38.97269, 121.89572], [38.97457, 121.90775], [38.97018, 121.9231], [38.77889, 121.91438], [38.58088, 122.09483], [38.486, 122.22056], [38.486, 122.22056], [38.40555, 122.37004], [38.33709, 122.45419], [38.23341, 122.57822], [38.15866, 122.6574], [37.94889, 122.92149]], \"map\": {\"kind\": \"vessel\", \"position\": [37.948887, 122.92149], \"rotation\": 136, \"track\": [[38.97268, 121.89569], [38.97269, 121.89571], [38.97269, 121.89574], [38.97269, 121.89574], [38.97269, 121.89571], [38.97269, 121.89572], [38.97271, 121.89572], [38.9727, 121.89574], [38.97269, 121.89572], [38.97457, 121.90775], [38.97018, 121.9231], [38.77889, 121.91438], [38.58088, 122.09483], [38.486, 122.22056], [38.486, 122.22056], [38.40555, 122.37004], [38.33709, 122.45419], [38.23341, 122.57822], [38.15866, 122.6574], [37.94889, 122.92149]], \"port\": {\"lat\": 37.41667, \"lon\": 122.61667, \"name\": \"Longyan Pt\"}, \"openSea\": false}, \"text\": {\"position\": \"37.9489° N, 122.9215° E\", \"speed\": \"12.0 kn\", \"course\": \"136°\"}, \"trackLegend\": true}" },
      text: "Wingo Marine\nSUNRISE SAMBU\nTanker (hazardous cargo B)\n🇰🇷\nSouth Korea\nSUNRISE SAMBU\nIMO 9288007\nMMSI 440213000\nCall sign DSNR6\n65 km NE of Longyan Pt, China\nLive ·\n35 min ago\nOpen in map\n37.9489° N, 122.9215° E\nLast 24 h track\nSPEED\n12.0kn\nCOURSE\n136°\nDESTINATION\nUlsan\nVoyage\nDestination\nUlsan, South Korea\nAIS: KR USN\nSpeed\n12.0 kn\nCourse\n136°\nPosition\n37.9489° N, 122.9215° E\nLast report\n16 Nov 2026, 10:09 UTC\n35 min ago\nNearest port\nLongyan Pt\n65 km NE of the port\nParticulars\nIMO\n9288007\nMMSI\n440213000\nCall sign\nDSNR6\nFlag\n🇰🇷 South Korea\nType\nTanker (hazardous cargo B)\nAIS type 82\nLength\n92 m\nBeam\n14 m\nDraught\n4.8 m\nDeadweight\n3,613 t\nNot broadcast: ETA.\nAbout SUNRISE SAMBU\nSUNRISE SAMBU is a tanker.\nVessels nearby\nLIAOYINGYU55666\n🇨🇳 Fishing"
    } },
    { match: 'wingo-marine.com/ship/v-999999999', data: { // 2026-11-16 비로그인 화면 (위치 가림)
      title: 'SUNRISE SAMBU — IMO 9288007, MMSI 440213000 | Wingo Marine', url: 'https://wingo-marine.com/ship/sunrise-sambu-440213000',
      map: "{\"kind\": \"vessel\", \"gated\": true, \"center\": [38, 123]}",
      live: { status: 401, body: '{"error":"unauthorized"}' },
      text: "Wingo Marine\nSUNRISE SAMBU\nTanker (hazardous cargo B)\n🇰🇷\nSouth Korea\nSUNRISE SAMBU\nIMO 9288007\nMMSI 440213000\nCall sign DSNR6\n65 km NE of Longyan Pt, China\nLive ·\n32 min ago\nSee the exact position of SUNRISE SAMBU\nFree: enter your email and we’ll send you a 6-digit code. No password needed.\nYour email\nShow the position\nVoyage\nDestination\nUlsan, South Korea\nAIS: KR USN\nPosition\nShown after you enter your email\nLast report\n16 Nov 2026, 10:09 UTC\n32 min ago\nNearest port\nLongyan Pt\n65 km NE of the port\nParticulars\nIMO\n9288007\nMMSI\n440213000\nDraught\n4.8 m\nDeadweight\n3,613 t\nNot broadcast: ETA.\nAbout SUNRISE SAMBU\n"
    } },
    { match: 'wingo-marine.com/ship/v-441878000', data: {
      title: 'YC COSMOS — Position, IMO 9409364, MMSI 441878000 | Wingo Marine',
      url: 'https://wingo-marine.com/ship/yc-cosmos-441878000',
      map: '{"kind":"vessel","position":[33.903847,128.31282],"rotation":80,"track":[[34.67793,127.91001],[34.54709,127.94904],[34.36303,127.96674],[34.17561,128.00871],[34.04701,128.02446],[33.89852,128.05217],[33.84102,128.07079],[33.90412,128.29408],[33.90385,128.31282]],"port":{"lat":34.51667,"lon":128.41667,"name":"Kukdo"},"openSea":false}',
      text: 'Wingo Marine\nYC COSMOS\nTanker\n🇰🇷\nSouth Korea\nYC COSMOS\nIMO 9409364\nMMSI 441878000\nCall sign DSRJ2\n69 km S of Kukdo, South Korea\nLive ·\n15 min ago\n33.9038° N, 128.3128° E\nLast 24 h track\nSPEED\n5.9kn\nCOURSE\n76°\nDESTINATION\nYeosu\nVoyage\nDestination\nYeosu, South Korea\nAIS: KR YOS\nSpeed\n5.9 kn\nCourse\n76°\nHeading\n80°\nPosition\n33.9038° N, 128.3128° E\nLast report\n11 Nov 2026, 11:01 UTC\n15 min ago\nNearest port\nKukdo\n69 km S of the port\nParticulars\nIMO\n9409364\nMMSI\n441878000\nCall sign\nDSRJ2\nFlag\n🇰🇷 South Korea\nType\nTanker\nAIS type 80\nLength\n105 m\nBeam\n16 m\nDraught\n7.0 m\nDeadweight\n5,631 t\nNot broadcast: ETA.\nAbout YC COSMOS\nYC COSMOS is a tanker.\nVessels nearby\nXING YUAN'
    } },
    { match: 'wingo-marine.com/ship/v-413378950', data: {
      title: 'MI LAN — Position, IMO 9342047, MMSI 413378950 | Wingo Marine',
      url: 'https://wingo-marine.com/ship/mi-lan-413378950',
      map: '{"kind":"vessel","position":[40.440483,121.8409],"rotation":190,"track":[[40.43827,121.83858],[40.43863,121.83869],[40.43935,121.84003],[40.44048,121.8409]],"port":{"lat":40.68,"lon":122.23,"name":"Yingkou Pt"},"openSea":false}',
      text: 'Wingo Marine\nMI LAN\nTanker (hazardous cargo C)\n🇨🇳\nChina\nMI LAN\nIMO 9342047\nMMSI 413378950\nCall sign BPPB8\n39 km SW of Yingkou Pt, China\nLast seen\n1 h ago\n40.4405° N, 121.8409° E\nSPEED\n0.6kn\nCOURSE\n162°\nDESTINATION\nPANJIN\nVoyage\nDestination\nPANJIN\nSpeed\n0.6 kn\nCourse\n162°\nHeading\n190°\nPosition\n40.4405° N, 121.8409° E\nLast report\n11 Nov 2026, 10:05 UTC\n1 h ago\nNearest port\nYingkou Pt\n39 km SW of the port\nParticulars\nIMO\n9342047\nMMSI\n413378950\nCall sign\nBPPB8\nFlag\n🇨🇳 China\nType\nTanker (hazardous cargo C)\nAIS type 83\nLength\n96 m\nBeam\n15 m\nDraught\n4.5 m\nDeadweight\n3,799 t\nNot broadcast: ETA.\nAbout MI LAN\nMI LAN is a tanker.\nVessels nearby\nHE TAI TONG 8'
    } },
    { match: 'vesselfinder.com/vessels/details/9288007', data: {
      title: 'SUNRISE SAMBU, Chemical/Oil Products Tanker - Details and current position - IMO 9288007 - VesselFinder',
      url: 'https://www.vesselfinder.com/vessels/details/9288007',
      djson: '{ "v":true,"lrpd":"4 days ago ","lrpc":1,"sar":false,"mmsi":440213000,"ship_lat":25,"ship_lon":120,"ship_cog":24.8,"ship_sog":6.2,"ship_type":82,"no_pc":"No port calls detected"}',
      text: 'SUNRISE SAMBU\nChemical/Oil Products Tanker, IMO 9288007\n\nThe current position of SUNRISE SAMBU is at China Coast reported 4 days ago by AIS. The vessel is en route to the port of Yeosu, Korea, sailing at a speed of 6.2 knots and expected to arrive there on Nov 11, 22:00.\n\nTrack on Map\nAdd Photo\nAdd to fleet\nDestination\nYeosu, Korea\nETA: Nov 11, 22:00 (in 12 hours)\nPredicted ETA\t\nRemaining Distance\t\nDistance Sailed\t\nCourse / Speed\t24.8° / 6.2 kn\nCurrent draught\t6.4 m\nNavigation Status\t-\nPosition Received\t\n4 days ago\n\nIMO / MMSI\t9288007 / 440213000\nCallsign\tDSNR6\nAIS Type\tTanker (HAZ-B)\nAIS Flag\tKorea\nLength / Beam\t92 / 14 m\nLast Port\nAn Ping, Taiwan\nATD: Nov 7, 01:26 UTC (4 days ago)\nSHIP POSITION & VOYAGE\nTrack for $10 / month\nSatellite position: 12 min ago\nTrack on Map\nVESSEL PARTICULARS\nIMO number\t9288007\nVessel Name\tSUNRISE SAMBU\nShip Type\tChemical/Oil Products Tanker\nFlag\tKorea\nYear of Build\t2004\nLength Overall (m)\t91.60\nBeam (m)\t14.20\nGross Tonnage\t2748\nDeadweight (t)\t3613\n'
    } },
    { match: 'vesselfinder.com/vessels/details/9409364', data: {
      title: 'YC COSMOS, Chemical/Oil Products Tanker - Details and current position - IMO 9409364 - VesselFinder',
      url: 'https://www.vesselfinder.com/vessels/details/9409364',
      djson: '{ "v":true,"lrpd":"19 hours ago ","lrpc":2,"sar":false,"mmsi":441878000,"ship_lat":34,"ship_lon":128,"ship_cog":166.6,"ship_sog":11.6,"ship_type":80,"no_pc":"No port calls detected"}',
      text: 'YC COSMOS\nChemical/Oil Products Tanker, IMO 9409364\n\nThe current position of YC COSMOS is at East Asia reported 19 hours ago by AIS.\n\nTrack on Map\nAdd Photo\nAdd to fleet\nDestination\nYeosu, Korea\nETA: Nov 11, 23:00 (in 13 hours)\nPredicted ETA\t\nRemaining Distance\t\nDistance Sailed\t\nCourse / Speed\t166.6° / 11.6 kn\nCurrent draught\t5.0 m\nNavigation Status\t-\nPosition Received\t\n19 hours ago\n\nIMO / MMSI\t9409364 / 441878000\nCallsign\tDSRJ2\nAIS Type\tTanker\nAIS Flag\tKorea\nLength / Beam\t105 / 16 m\nLast Port\nGwangyang Anch., Korea\nATD: Nov 10, 10:12 UTC (1 day ago)\nVESSEL PARTICULARS\nIMO number\t9409364\nVessel Name\tYC COSMOS\nShip Type\tChemical/Oil Products Tanker\nFlag\tKorea\nYear of Build\t2008\nGross Tonnage\t4060\nDeadweight (t)\t5631\n'
    } },
    { match: 'vesselfinder.com/vessels?name=', data: {
      title: 'Vessels Database - VesselFinder', url: 'https://www.vesselfinder.com/vessels?name=SAMBU', text: '',
      rows: [
        { href: '/vessels/details/9288007', name: 'SUNRISE SAMBU', type: 'Chemical/Oil Products Tanker', flag: 'Korea', built: '2004', gt: '2748', dwt: '3613', size: '92 / 14' },
        { href: '/vessels/details/9354129', name: 'PACIFIC SAMBU', type: 'Chemical/Oil Products Tanker', flag: 'Korea', built: '-', gt: '-', dwt: '-', size: '-' },
        { href: '/vessels/details/211263840', name: 'SAMBU', type: 'Sailing vessel', flag: 'Germany', built: '-', gt: '-', dwt: '-', size: '16 / 5' }
      ]
    } },
    { match: 'yspilot.co.kr/forecast/status', data: {
      title: '여수항도선사회', url: 'http://www.yspilot.co.kr/forecast/status', error: '',
      days: [
        { date: '20261111', rows: [
          ['NO', 'Spec', 'SW', 'Vessel', 'GRT', 'DFT', 'Seq', 'POB', 'From', 'To', 'B', 'PLTs', '수습', 'CF', 'B/T', 'Tug', 'C', 'AGT', 'Line', 'C/S'],
          ['1', '도선', '', 'CHENNAI VOYAGER', '25,637', '9.80', '', '17:30', 'PS-3', 'CTN-15', '우', 'A', '1.0', '', '', '', '', '', '구38서43', 'L', '장금', '남양', '3E3614'],
          ['2', '도선', 'HH', 'CARONI PLAIN', '26,471', '8.50', '', '18:00', 'WA-B', 'OKC-2', '좌', 'LS', '1.0', '', '', '', '', '', '성53성55', 'L', '세바', '우리', 'VREQ2']
        ] },
        { date: '20261112', rows: [
          ['NO', 'Spec', 'SW', 'Vessel', 'GRT', 'DFT', 'Seq', 'POB', 'From', 'To', 'B', 'PLTs', '수습', 'CF', 'B/T', 'Tug', 'C', 'AGT', 'Line', 'C/S'],
          ['33', '예보', '', 'YC COSMOS', '4,060', '5.00', '', '19:30', 'WA-W', 'GSP-7', '우', '', '', '', '', '', '', '', '', 'B', '조영', '스카이마린', 'DSRJ2']
        ] },
        { date: '20261113', rows: [
          ['NO', 'Spec', 'SW', 'Vessel', 'GRT', 'DFT', 'Seq', 'POB', 'From', 'To', 'B', 'PLTs', '수습', 'CF', 'B/T', 'Tug', 'C', 'AGT', 'Line', 'C/S']
        ] }
      ]
    } }
  ];
})(typeof window !== 'undefined' ? window : globalThis);
