import {read,save} from './preferences.js'

// Alternate the new cuts with the original four. Keep the saved song when
// the running order changes, including numeric saves from the first station.
const original = ['sideways', 'fog-line', 'lower-deck', 'sunset-circuit'];
const tracks = [
  {title: 'Westbound', file: 'westbound', lufs: -16.2},
  {title: 'Fog Line', file: 'fog-line', lufs: -19},
  {title: 'Pacific Static', file: 'pacific-static', lufs: -14.3},
  {title: 'Lower Deck', file: 'lower-deck', lufs: -14.8},
  {title: 'Mission Heat', file: 'mission-heat', lufs: -19.2},
  {title: 'Sunset Circuit', file: 'sunset-circuit', lufs: -15.5},
  {title: 'Twin Peaks', file: 'twin-peaks', lufs: -14.3},
  {title: 'Sideways', file: 'sideways', lufs: -16.5}
];
const targetLUFS = Math.min(...tracks.map(track => track.lufs));

function createStation() {
  const audio = document.getElementById('music');
  const level = document.getElementById('musicLevel');
  const decks = document.querySelectorAll('.deck');
  const pad = n => String(n).padStart(2, '0');
  const saved = read('track', '');
  const file = original[saved] ?? saved;
  let index = Math.max(0, tracks.findIndex(track => track.file === file));
  // A pause in the intro or title menu should not silently disable Bay FM
  // on the road. Ride menus, map and retries keep the rider's own setting.
  const preferences = {musicOn: read('musicOn', '1') === '1', rideMusicOn: read('rideMusicOn', '1') === '1'};
  let preference = 'musicOn';
  const shell = document.getElementById('gameShell');
  function setEnabled(value) {
    preferences[preference] = value;
    save(preference, +value);
  }
  level.value = read('musicLevel', '45');
  let masterLevel = Math.max(0, Math.min(1, Number(read('master', '100')) / 100));
  let muted = read('muted', '0') === '1', duck = 1, pending = 0, failed = false;

  const play=document.getElementById('trackPlay');
  const wave=document.getElementById('musicWave').getContext('2d');
  let tap,signal;
  const bars=new Float32Array(36);
  function waveform(context){
    if(!context)return;
    if(!tap){
      tap=context.createAnalyser();tap.fftSize=2048;
      signal=new Float32Array(tap.fftSize);
      const source=context.createMediaElementSource(audio);
      source.connect(context.destination);source.connect(tap)
    }
    const active=!audio.paused&&!muted;
    if(active)tap.getFloatTimeDomainData(signal);
    wave.clearRect(0,0,240,60);wave.fillStyle=active?'#ff914e':'#d8e1e4';
    for(let i=0;i<bars.length;i++){
      let power=0;
      if(active)for(let j=i*56;j<i*56+56;j++)power+=signal[j]**2;
      const rms=Math.sqrt(power/56)/Math.max(.045,audio.volume);
      const amplitude=Math.min(1,rms*2.55)*(.34+.66*Math.sin(Math.PI*(i+.5)/bars.length));
      bars[i]+=(amplitude-bars[i])*(active?.79:.28);
      const h=2+Math.round(bars[i]*25);
      wave.fillRect(2+i*6.65,30-h,4,h*2)
    }
  }
  function paint() {
    const off = !preferences[preference] || level.valueAsNumber === 0;
    const state = failed ? 'RETRY' : muted ? 'MUTED' : off ? 'OFF' : pad(index+1)+' / '+pad(tracks.length);
    play.dataset.state = muted || !masterLevel ? 'Muted' : off || failed ? 'Play' : 'Pause';
    play.querySelector('use').setAttribute('href', off || failed ? '#musicOn' : '#musicOff');
    play.setAttribute('aria-label',off || failed ? 'Play music' : 'Pause music');
    for (const deck of decks) {
      deck.querySelector('small').textContent = 'BAY FM  ·  '+state;
      deck.querySelector('strong').textContent = tracks[index].title;
      deck.classList.toggle('playing', !audio.paused && !muted && !off);
      const button = deck.querySelector('[data-tune="toggle"]');
      button.title = (failed ? 'Retry music' : off ? 'Turn music on' : 'Turn music off')+' (V)';
      button.setAttribute('aria-label', button.title);
      button.setAttribute('aria-pressed', String(!off && !failed));
      button.querySelector('use').setAttribute('href', off || failed ? '#musicOn' : '#musicOff');
    }
    document.getElementById('radioLevel').value = level.value;
    document.getElementById('radioPct').textContent = level.value+'%';
    document.getElementById('musicPercent').textContent = level.value+'%';
  }
  function mix() {
    audio.volume = masterLevel * level.valueAsNumber / 100 * duck * 10 ** ((targetLUFS-tracks[index].lufs)/20);
  }
  function sync() {
    mix();
    if (document.hidden || shell.inert || muted || !preferences[preference] || !level.valueAsNumber) {
      ++pending;
      failed = false;
      audio.pause();
    }
    else if (audio.paused || audio.error) {
      failed = false;
      const token = ++pending;
      if (audio.error) audio.load();
      audio.play().catch(() => {
        if (token === pending) { failed = true; paint(); }
      });
    }
    paint();
  }
  function select(step) {
    index = (index + step + tracks.length) % tracks.length;
    if (step) save('track', tracks[index].file);
    failed = false;
    audio.src = 'bay/music/'+tracks[index].file+'.mp3';
    sync();
  }
  function setVolume(value) {
    level.value = value;
    save('musicLevel', level.value);
    if (level.valueAsNumber > 0 && !preferences[preference]) {
      setEnabled(true);
    }
    sync();
  }
  function toggle() {
    if (!level.valueAsNumber) return setVolume(45);
    setEnabled(failed || !preferences[preference]);
    sync();
  }
  for (const button of document.querySelectorAll('[data-tune]')) {
    button.onclick = () => {
      button.blur();
      const command = button.dataset.tune;
      if (command === 'toggle') toggle();
      else select(Number(command));
    };
  }
  level.oninput = () => setVolume(level.value);
  audio.onended = () => select(1);
  // One player survives screen changes. Retry a browser-blocked start
  // on the next gesture without overriding a deliberate pause.
  const retry = event => {
    if (!shell.inert && !muted && preferences[preference] && level.valueAsNumber) {
      if (tap && tap.context.state !== 'running') tap.context.resume().catch(()=>{});
      const toggleGesture = event.target?.closest?.('[data-tune="toggle"]') ||
        event.code === 'KeyV' || event.code === 'KeyP';
      if ((failed || audio.paused) && !toggleGesture) sync();
    }
  };
  document.addEventListener('visibilitychange', sync);
  window.addEventListener('playabilitychange', sync);
  window.addEventListener('pageshow', retry);
  window.addEventListener('keydown', retry, true);
  window.addEventListener('pointerdown', retry, true);
  // Begin buffering before the renderer and city tiles load. If autoplay
  // is blocked, Start Game calls sync again inside the actual user gesture.
  if (!muted && preferences.musicOn && level.valueAsNumber) audio.preload = 'auto';
  select(0);

  return {
    waveform,
    start: sync,
    master(value) { masterLevel = value; mix(); },
    update(silent, mode) {
      if (mode === 'ride') preference = 'rideMusicOn';
      if (mode === 'home' || mode === 'tour') preference = 'musicOn';
      if (mode !== 'ride') duck = 1;
      muted = silent;
      sync();
    },
    duck(busy, speaking = false) {
      const target = speaking ? .38 : busy ? .68 : 1;
      if (duck === target) return;
      duck += (target-duck) * (speaking ? .48 : busy ? .22 : .08);
      if (Math.abs(target-duck) < .003) duck = target;
      mix();
    },
    key(code) {
      switch (code) {
        case 'BracketLeft': select(-1); break;
        case 'BracketRight': select(1); break;
        case 'KeyV': toggle(); break;
        case 'Minus': setVolume(level.valueAsNumber-5); break;
        case 'Equal': setVolume(level.valueAsNumber+5); break;
        default: return false;
      }
      return true;
    }
  };
}

// One player and one set of input listeners from the cover through the ride.
export const station = createStation();
