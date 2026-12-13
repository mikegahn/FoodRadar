const API_KEY = ''; // paste your Google Maps key between the quotes
const $ = id => document.getElementById(id);
const say = t => $('status').textContent = t;
let map, info, food = '', overlays = [];

function show(id){ ['sKey','sFood','sPlace'].forEach(s => $(s).hidden = s !== id); }

const styles = [
  {elementType:'geometry',stylers:[{color:'#05070c'}]},
  {elementType:'labels.text.fill',stylers:[{color:'#38bdf8'}]},
  {elementType:'labels.text.stroke',stylers:[{color:'#000000'}]},
  {featureType:'poi',stylers:[{visibility:'off'}]},
  {featureType:'road',elementType:'geometry',stylers:[{color:'#0b3a75'}]},
  {featureType:'road.highway',elementType:'geometry',stylers:[{color:'#0088ff'}]},
  {featureType:'water',elementType:'geometry',stylers:[{color:'#000000'}]}
];

function loadMaps(key){
  say('Connecting…');
  window.gm_authFailure = () => {
    try { localStorage.removeItem('gmKey'); } catch(e){}
    say('Google rejected that key. Check billing and key restrictions, then reload.');
  };
  window.mapsReady = async () => {
    await Promise.all(['maps','places','marker','core'].map(l => google.maps.importLibrary(l)));
    map = new google.maps.Map($('map'), {center:{lat:40.68,lng:-73.51}, zoom:12, styles, disableDefaultUI:true, zoomControl:true});
    info = new google.maps.InfoWindow();
    say(''); show('sFood');
  };
  const s = document.createElement('script');
  s.src = 'https://maps.googleapis.com/maps/api/js?loading=async&v=weekly&callback=mapsReady&key=' + encodeURIComponent(key);
  s.onerror = () => say('Google Maps did not load. Check your connection and reload.');
  document.head.appendChild(s);
}

$('saveKey').onclick = () => {
  const k = $('key').value.trim();
  if (!k) return say('Paste a key first.');
  try { localStorage.setItem('gmKey', k); } catch(e){}
  loadMaps(k);
};

function pickFood(f){
  food = f;
  $('placeQ').textContent = `Where should we look for ${f} food?`;
  show('sPlace'); $('addr').focus();
}
['Fast food','Chinese','Mexican','Greek','Italian','Japanese','Indian','Thai'].forEach(f => {
  const b = document.createElement('button');
  b.textContent = f; b.onclick = () => pickFood(f);
  $('chips').appendChild(b);
});
$('customGo').onclick = () => { const v = $('custom').value.trim(); if (v) pickFood(v); };
$('back').onclick = () => show('sFood');
$('addr').onkeydown = e => { if (e.key === 'Enter') search(); };
$('search').onclick = search;

function miles(a,b){
  const r = Math.PI/180, x = (b.lat()-a.lat())*r, y = (b.lng()-a.lng())*r;
  const h = Math.sin(x/2)**2 + Math.cos(a.lat()*r)*Math.cos(b.lat()*r)*Math.sin(y/2)**2;
  return 7917.6 * Math.asin(Math.sqrt(h));
}
// Blends rating with review count, so one 5-star review doesn't win
const score = p => (p.rating*p.userRatingCount + 4*50) / (p.userRatingCount + 50);

function marker(position, color, scale, label){
  const m = new google.maps.Marker({map, position,
    label: label ? {text:label, color:'#000000', fontWeight:'700'} : null,
    icon:{path:google.maps.SymbolPath.CIRCLE, scale, fillColor:color, fillOpacity:1, strokeColor:color, strokeOpacity:.35, strokeWeight:10}});
  overlays.push(m); return m;
}

function el(tag, text){ const e = document.createElement(tag); e.textContent = text; return e; }

async function search(){
  const address = $('addr').value.trim();
  if (!address) return say('Enter an address first.');
  const radius = +$('radius').value;
  $('search').disabled = true; $('radar').hidden = false;
  $('list').replaceChildren(); say('Scanning…');
  overlays.forEach(o => o.setMap(null)); overlays = []; info.close();
  try {
    const { Place } = google.maps.places;
    const spot = (await Place.searchByText({textQuery:address, fields:['location','formattedAddress'], maxResultCount:1})).places[0];
    if (!spot) return say('Couldn’t find that address. Add a city or ZIP.');
    const center = spot.location;
    const ring = new google.maps.Circle({map, center, radius:radius*1609.34, strokeColor:'#00d9ff', strokeWeight:1.5, fillColor:'#00d9ff', fillOpacity:.06});
    overlays.push(ring); map.fitBounds(ring.getBounds());
    marker(center, '#ffffff', 6);

    const { places } = await Place.searchByText({
      textQuery: `${food} restaurants`,
      fields:['displayName','location','formattedAddress','rating','userRatingCount','googleMapsURI'],
      locationBias:{center, radius:radius*1609.34},
      maxResultCount:20
    });
    const best = places
      .filter(p => p.rating >= 3.8 && miles(center,p.location) <= radius)
      .sort((a,b) => score(b)-score(a)).slice(0,10);
    if (!best.length) return say('Nothing rated 3.8 or higher in range. Try a wider distance.');
    say(`Top ${best.length} near ${spot.formattedAddress}`);

    best.forEach((p,i) => {
      const dist = miles(center,p.location).toFixed(1);
      const stats = `★ ${p.rating} (${p.userRatingCount} reviews), ${dist} mi`;
      const m = marker(p.location, i < 3 ? '#00d9ff' : '#2979ff', i < 3 ? 13 : 11, String(i+1));
      const open = () => {
        const box = document.createElement('div');
        const link = el('a','Open in Google Maps');
        link.href = p.googleMapsURI; link.target = '_blank'; link.rel = 'noopener';
        box.append(el('strong',p.displayName), el('div',stats), el('div',p.formattedAddress), link);
        info.setContent(box); info.open(map,m); map.panTo(p.location);
      };
      m.addListener('click', open);
      const row = document.createElement('button');
      row.append(el('b',`${i+1}. ${p.displayName}`), el('small',stats));
      row.onclick = open;
      $('list').appendChild(row);
    });
  } catch(e) {
    console.error(e);
    say('Search failed: ' + (e.message || e));
  } finally {
    $('search').disabled = false; $('radar').hidden = true;
  }
}

let saved;
try { saved = localStorage.getItem('gmKey'); } catch(e){}
const key = API_KEY || saved;
if (API_KEY) $('sKey').hidden = true;
if (key) loadMaps(key);
