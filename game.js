'use strict';

const $ = selector => document.querySelector(selector);
const app = $('#app');
const names = ['Explorer 1','Explorer 2'];
const avatars = ['🦊','🐼','🦁','🐸','🐯','🐨'];
const VoiceRecognition = window.SpeechRecognition;
const offlineSpeech = !!(VoiceRecognition?.available && VoiceRecognition?.install && 'processLocally' in VoiceRecognition.prototype);
const englishPack = {langs:['en-US'],processLocally:true};
const escapeText = value => String(value).replace(/[&<>"']/g, character => ({
  '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'
})[character]);

function fresh() {
  return {
    active:0, muted:false, subtitles:false, customs:[], vocab:[],
    players:names.map((name,index) => ({avatar:index, pace:index ? 'extend' : 'guided', done:{}, approved:0}))
  };
}

let storageAvailable = true;
let data = fresh();
try {
  const prior = localStorage.getItem('english-adventure-kids-speaking-v1');
  if (prior) data = {...data,...JSON.parse(prior)};
} catch { storageAvailable = false; }

function save() {
  try { localStorage.setItem('english-adventure-kids-speaking-v1',JSON.stringify(data)); }
  catch { storageAvailable = false; }
}

let page = 'home';
let world = worlds[0];
let run = null;
let teacher = false;
let teacherPlayer = 0;
let teacherWorld = 'football';
let gate = [6,7];
let gateStatus = '';
let teacherNotice = '';
let audioGeneration = 0;
let coachAudio;
let speakingAudio = false;
let audioNotice = '';
let recognition = null;
let audioContext;
let lastTimer;
const player = () => data.players[data.active];
const missionsFor = worldId => {
  const original = worlds.find(item => item.id === worldId).missions.map((mission,index) => Object.assign({id:worldId+'-'+index},mission));
  const custom = data.customs.filter(mission => mission.worldId === worldId);
  const words = data.vocab.filter(item=>item.worldId===worldId);
  const vocabulary = words.length ? [{
    id:'vocab-'+worldId,title:'Vocabulary Practice',icon:'📚',intro:'Let’s practise your new words.',
    steps:words.map(item=>speak('Say the word “'+item.word+'”. Now try a sentence.',item.example,'Make another sentence with this word.'))
  }] : [];
  return [...original,...custom,...vocabulary];
};
const totalStars = profile => Object.keys(profile.done).length;
const countWorld = (profile,worldId) => missionsFor(worldId).filter(mission => profile.done[mission.id]).length;
const namesForWorld = (profile,worldId) => missionsFor(worldId).filter(mission => profile.done[mission.id]).map(mission=>mission.title);
const stepNow = () => run.mission.steps[run.index];

function soundEffect(success = true) {
  if (data.muted) return;
  try {
    const Audio = window.AudioContext || window.webkitAudioContext;
    audioContext ||= new Audio();
    if (audioContext.state === 'suspended') audioContext.resume().catch(()=>{});
    const now = audioContext.currentTime;
    (success ? [523,659,784] : [330,392]).forEach((frequency,index) => {
      const osc = audioContext.createOscillator();
      const gain = audioContext.createGain();
      osc.type = 'sine';
      osc.frequency.value = frequency;
      osc.connect(gain).connect(audioContext.destination);
      const start = now + index * .075;
      gain.gain.setValueAtTime(.0001,start);
      gain.gain.exponentialRampToValueAtTime(.075,start+.015);
      gain.gain.exponentialRampToValueAtTime(.0001,start+.18);
      osc.start(start);
      osc.stop(start+.19);
    });
  } catch { /* The visual response works independently of sound. */ }
}

function stopAudio() {
  audioGeneration++;
  clearTimeout(lastTimer);
  coachAudio?.pause();
  coachAudio = null;
  window.speechSynthesis?.cancel();
  speakingAudio = false;
}

function updateAudioUI() {
  const mic = $('[data-action="mic"]');
  if (mic) mic.disabled = speakingAudio || !!recognition;
  const notice = $('#audio-notice');
  if (notice) notice.textContent = audioNotice;
  if (audioNotice && page==='play') $('#prompt').textContent = currentLine();
  speakingPortfolio.sync();
}
function say(line, slow = false) {
  stopAudio();
  audioNotice = '';
  if (data.muted) { updateAudioUI();return; }
  const generation = audioGeneration;
  speakingAudio = true;
  updateAudioUI();
  const finish = (notice = '') => {
    if (audioGeneration !== generation) return;
    clearTimeout(lastTimer);
    speakingAudio = false;
    audioNotice = notice;
    updateAudioUI();
  };
  const failed = () => finish('Audio could not play. Tap Listen again or read the prompt.');
  let fallbackStarted = false;
  const synth = () => {
    if (audioGeneration !== generation || fallbackStarted) return;
    fallbackStarted = true;
    if (!window.speechSynthesis || !window.SpeechSynthesisUtterance) { failed(); return; }
    const utterance = new SpeechSynthesisUtterance(line);
    utterance.lang = 'en-US';
    const voices = window.speechSynthesis.getVoices();
    const voice = voices.find(voice => voice.lang === 'en-US' && voice.localService) ||
      voices.find(voice => voice.lang.startsWith('en') && voice.localService);
    if (voice) utterance.voice = voice;
    utterance.rate = slow ? .68 : .9;
    utterance.onend = () => finish();
    utterance.onerror = failed;
    window.speechSynthesis.speak(utterance);
  };
  lastTimer = setTimeout(failed,18000);
  if (Object.hasOwn(voiceClips,line)) {
    coachAudio = new Audio(voiceClips[line]);
    coachAudio.playbackRate = slow ? .8 : 1;
    coachAudio.onended = () => finish();
    coachAudio.onerror = synth;
    coachAudio.play().catch(synth);
  } else synth();
}

function cancelMic() {
  if (!recognition) return;
  const session = recognition;
  recognition = null;
  session.abort();
  if (run?.starterResult==='listening') {
    run.starterResult = '';
    run.micNotice = '';
    if (page==='play' && run.phase==='step') render();
  }
}

function move(destination) {
  stopAudio();
  cancelMic();
  speakingPortfolio.cancel();
  speakingPortfolio.clearReview();
  audioNotice = '';
  if (page==='teacher' && destination!=='teacher') teacher=false;
  page = destination;
  render(true);
}

function button(label, action, css = '', extra = '') {
  return '<button class="'+css+'" data-action="'+action+'" '+extra+'>'+label+'</button>';
}

function landscape(id, miniature = false, focus = '') {
  const orb = id === 'basketball' ? '<span class="orb">🏀</span>' : '<span class="orb">⚽</span>';
  let objects;
  if (id === 'football') {
    objects = '<i class="stand"></i><i class="field"></i><i class="mark"></i><span class="goal">🥅</span>';
    objects += ['blue','red','green','yellow'].map((color,index)=>{
      const tag = !miniature && focus === 'pass' && run.phase==='step' ? 'button' : 'span';
      return '<'+tag+' class="athlete '+color+'" '+(tag==='button'?' data-action="pick" data-value="'+index+'" aria-label="'+color+' player"':'')+'><i></i><b></b><em></em></'+tag+'>';
    }).join('')+orb;
  } else if (id === 'basketball') {
    objects = '<i class="stand"></i><i class="field"></i><i class="mark"></i><span class="hoop"><i></i></span><span class="athlete blue"><i></i><b></b><em></em></span>'+orb;
  } else if (id === 'swimming') {
    objects = focus === 'bag' ? '<span class="scene-item main-object">🎒</span><span class="waves"></span>' :
      focus === 'sea' ? '<span class="waves"></span><span class="scene-item turtle">🐢</span><span class="scene-item fish">🐠</span><span class="scene-item dolphin">🐬</span><span class="scene-item treasure">🪙</span>' :
      '<span class="waves"></span><span class="palm">🌴</span><span class="scene-item swimmer">🏊</span>';
    if (run && focus === 'bag' && !miniature) objects += '<div class="packed" aria-label="Packed items">'+run.packed.map(item=>'<span title="'+escapeText(item.label)+'">'+item.icon+'</span>').join('')+'</div>';
  } else {
    objects = '<i class="skyline"></i><i class="workbench"></i>';
    if (focus === 'robot' && !miniature) {
      const parts = run.parts;
      objects += '<span class="robot-build"><i>'+(parts.includes('eyes')?'● ● ●':'● ●')+'</i><b></b>'+(parts.includes('arms')?'<em class="robot-arms"></em>':'')+(parts.includes('legs')?'<em class="robot-legs"></em>':'')+'</span>';
    } else if (focus === 'car' && !miniature) {
      objects += '<span class="car-build">'+run.parts.map(part=>'<i class="part-'+part+'"></i>').join('')+'</span>';
    } else objects += '<span class="scene-item main-object">🤖</span><span class="scene-item toy-bricks">🟥 🟦 🟨</span>';
  }
  return '<div class="landscape '+id+' '+(miniature?'miniature':'scene')+'" '+(miniature?'aria-hidden="true"':'id="landscape"')+'><i class="sun"></i><i class="cloud cloud-a"></i><i class="cloud cloud-b"></i>'+objects+'</div>';
}

function mapCards() {
  return '<div class="world-grid">'+worlds.map(item=>button(
    landscape(item.id,true)+'<span class="world-info"><strong>'+item.name+'</strong><span>★ '+countWorld(player(),item.id)+' / '+missionsFor(item.id).length+'</span></span>',
    'world','world-card','data-value="'+item.id+'"')).join('')+'</div>';
}

function home() {
  return '<section class="hero"><div class="hero-copy"><h1>English<br>Adventure <span>Kids</span></h1><p>Listen. Speak. Play. Explore!</p><div class="actions">'+
    button('Start Adventure','start-map','primary')+button('Choose Your World','map','light')+'</div></div>'+
    '<div class="hero-art" aria-hidden="true"><div class="planet"></div><span class="orbit o1">⚽</span><span class="orbit o2">🏀</span><span class="orbit o3">🐬</span><span class="orbit o4">🧱</span><span class="orbit o5">✦</span><span class="orbit o6">✧</span></div></section>'+
    '<section class="profile-strip" aria-label="Player profiles">'+names.map((name,index)=>button(
    '<span class="avatar">'+avatars[data.players[index].avatar]+'</span><strong>'+name+'</strong>',
    'select-profile','profile-chip','data-value="'+index+'" aria-pressed="'+(index===data.active)+'"')).join('')+
    button('Change avatar','profiles','plain')+'</section>'+
    '<section><div class="section-head"><h2>Choose your world</h2><div class="actions small">'+button('★ My Stars','stars','light')+button('🏅 My Achievements','badges','light')+'</div></div>'+mapCards()+'</section>';
}

function profileView() {
  return '<section class="panel"><h1>Choose your player</h1><div class="profile-strip">'+names.map((name,index)=>button(
    '<span class="avatar">'+avatars[data.players[index].avatar]+'</span>'+name,'select-profile','profile-chip','data-value="'+index+'" aria-pressed="'+(index===data.active)+'"')).join('')+'</div>'+
    '<h2>Choose an avatar for '+names[data.active]+'</h2><div class="actions">'+avatars.map((avatar,index)=>button(
      avatar,'avatar','avatar-option','data-value="'+index+'" aria-label="'+['Fox','Panda','Lion','Frog','Tiger','Koala'][index]+'" aria-pressed="'+(player().avatar===index)+'"')).join('')+'</div>'+
      button('Play','map','primary')+'</section>';
}

function worldView() {
  return '<section class="panel world-panel"><div class="section-head"><h1>'+world.icon+' '+world.name+'</h1>'+button('All worlds','map','light')+'</div>'+
  landscape(world.id,true)+'<div class="mission-grid">'+missionsFor(world.id).map(mission=>button(
    '<span class="mission-icon">'+mission.icon+'</span><strong>'+escapeText(mission.title)+'</strong><span>'+ (player().done[mission.id]?'★ Replay':'Play')+'</span>',
    'mission','mission-card','data-value="'+escapeText(mission.id)+'"')).join('')+'</div></section>';
}

function host() { return run.mission.host || (world.id==='football' && run.mission.id==='football-2' ? 'Your Player' : world.coach); }
function focusForMission() {
  const id = run.mission.id;
  if (id==='football-1' && stepNow()?.line.toLowerCase().startsWith('pass')) return 'pass';
  if (id==='swimming-0') return 'bag';
  if (id==='swimming-2') return 'sea';
  if (id==='building-0') return 'car';
  if (id==='building-1' || id==='building-2') return 'robot';
  if (id==='building-3') return run.index===0?'car':'robot';
  return '';
}

function starterFeedback(step, micEnabled) {
  const result = run.starterResult;
  const headings = {
    correct:'✓ Correct!',
    retry:'↻ Try again',
    uncertain:'Couldn’t check',
    unchecked:'Answer wasn’t checked',
    listening:'Listening…'
  };
  const enabled = offlineSpeech && window.isSecureContext;
  const title = headings[result] || (micEnabled ? 'Say the whole sentence' : 'Speech check is off');
  const message = run.micNotice || (micEnabled ?
    'Tap Check my answer, then start with “'+step.starter+'”.' :
    enabled ? 'Ask a grown-up to turn on On-device answer check in Teacher Mode.' :
      'This browser can’t check your words aloud.');
  const sample = run.phase==='step' ? '<p class="speech-example"><strong>'+escapeText(step.sample)+'</strong> '+
      button('Hear example','example','plain')+'</p>' : '';
  return '<section class="speech-result" data-result="'+(result||'ready')+'">'+
    '<div id="speech-feedback" role="status" tabindex="-1"><h2>'+title+'</h2><p>'+
    escapeText(result==='correct'?run.feedback:message)+'</p></div>'+sample+'</section>';
}

function missionView() {
  const step = stepNow();
  const active = run.phase === 'step';
  const prompt = run.phase === 'intro' ? run.mission.intro : active ? step.line : run.feedback;
  const showLine = data.subtitles || data.muted || run.phase!=='step' || run.hint || !!audioNotice;
  const speaker = run.mission.host ? '🎙️' : host()==='Your Player' ? '🧑🏽' : world.face;
  const promptCopy = showLine ? escapeText(prompt) : step.sample ? 'Listen, then answer out loud.' : 'Listen, then choose.';
  const micEnabled = player().checkSpeech && offlineSpeech && window.isSecureContext;
  const micUI = micEnabled && active && (step.starter || step.actions || step.keywords?.length) ?
    button(recognition?'Listening…':step.starter&&run.starterResult?'Check again':'Check my answer',
      'mic',step.starter?'primary':'light',(speakingAudio||recognition?'disabled':'')) : '';
  let controls = '';
  if (run.phase==='intro') controls = button('Let’s play','step','primary');
  else if (run.phase==='feedback') controls = (step.starter?starterFeedback(step,micEnabled):'')+
    button(run.index===run.mission.steps.length-1?'Finish mission':'Next','next','primary');
  else if (step.options) {
    controls = '<div class="choice-grid">'+step.options.map((option,index)=>button(
      (focusForMission()==='pass'?'<i class="jersey '+['blue','red','green','yellow'][index]+'"></i>':'<span aria-hidden="true">'+option.icon+'</span>')+
      '<strong>'+escapeText(option.label)+'</strong>','pick','choice','data-value="'+index+'"')).join('')+'</div>';
    if (run.hint) controls += '<p class="hint">Look for <strong>'+escapeText(step.answer)+'</strong>.</p>';
  } else {
    const fallbackLabel = step.starter ? 'Continue without a check' : 'I said it!';
    controls = (step.starter?starterFeedback(step,micEnabled):'')+
      '<div class="actions">'+micUI+button(fallbackLabel,'said',step.starter&&micUI?'light':'primary')+button('Show help','hint','light')+
      (step.demo ? button('Watch again','demo','light') : '')+'</div>';
    if (!step.starter && (run.hint || player().pace==='guided')) controls += '<p class="hint">Try saying <strong>'+escapeText(step.sample)+'</strong> '+button('Hear example','example','plain')+'</p>';
    if (player().pace==='extend') controls += '<p class="hint">'+escapeText(step.extend)+'</p>';
    if (step.actions || run.hint) {
      const options = step.choices.length?step.choices.slice(0,step.actions?4:2):[step.sample,'I’d like to try again.'];
      controls += '<div class="spoken-choices">'+options.map((option,index)=>button(escapeText(option),'say-choice','light','data-value="'+index+'"')).join('')+'</div>';
      if (step.actions) controls += '<p class="microcopy">Say a command aloud, then tap it to move the player.</p>';
    }
    controls += speakingPortfolio.recordControls();
    if (!step.starter) {
      const speakInstruction = micUI ? '' : 'Say your answer aloud, then tap “I said it!”';
      controls += '<p class="microcopy" id="speech-feedback" role="status">'+escapeText(run.micNotice || speakInstruction)+'</p>';
    }
  }
  return '<section class="play-layout"><div class="section-head"><div><p class="eyebrow">'+world.name+'</p><h1>'+escapeText(run.mission.title)+'</h1></div>'+
    button('Missions','missions','light')+'</div><div class="track" role="progressbar" aria-label="Mission progress" aria-valuenow="'+(active?run.index:run.phase==='intro'?0:run.index+1)+'" aria-valuemin="0" aria-valuemax="'+run.mission.steps.length+'"><i style="width:'+((run.phase==='intro'?0:(run.index+(active?0:1)))/run.mission.steps.length*100)+'%"></i></div>'+
    landscape(world.id,false,focusForMission())+
    '<div class="dialogue"><button class="coach" data-action="repeat" aria-label="Hear '+escapeText(host())+'">'+speaker+'</button><div class="dialogue-body"><div class="speaker-name">'+escapeText(host())+'</div>'+
    '<p class="prompt" id="prompt">'+promptCopy+'</p><div class="actions small">'+button('🔊 Listen again','repeat','light')+button('🐢 Slow audio','slow','light')+button(data.subtitles?'Hide words':'Show words','subtitles','plain')+'</div>'+
    '<p class="audio-notice" id="audio-notice" aria-live="polite">'+escapeText(audioNotice)+'</p></div></div>'+
    '<div id="play-controls">'+controls+'</div></section>';
}

function resultView() {
  const done = player().done[run.mission.id];
  return '<section class="panel celebration"><span class="big-star" aria-hidden="true">★</span><h1>Mission complete!</h1><p>'+escapeText(run.mission.title)+'</p><p>'+(!run.replay?'You earned a star!':'You practised again! Your star is safe.')+'</p>'+
   '<div class="actions">'+button('Choose another mission','missions','primary')+button('Replay','mission','light','data-value="'+run.mission.id+'"')+'</div>'+
   (done.pending&&!done.approved?button('Teacher check','teacher','plain'):'')+'</section>';
}

function awards(badgePage) {
  const profile = player();
  const badges = [...worlds.map(item=>({label:item.badge,icon:item.icon,earned:item.missions.every((mission,index)=>profile.done[item.id+'-'+index])})),
    {label:'Brave Speaker',icon:'🎤',earned:Object.values(profile.done).some(item=>item.patterns.length)},
    {label:'Great Listener',icon:'🎧',earned:Object.values(profile.done).some(item=>item.listening)}];
  return '<section class="panel"><h1>'+ (badgePage?'My Achievements':'My Stars')+'</h1><p>'+names[data.active]+' · ★ '+totalStars(profile)+'</p>'+
    (badgePage?'<div class="mission-grid">'+badges.map(badge=>'<div class="award"><span>'+badge.icon+'</span><strong>'+badge.label+'</strong><span>'+(badge.earned?'Earned':'Keep exploring')+'</span></div>').join('')+'</div>':
    '<ul class="star-list">'+worlds.map(item=>'<li>'+item.icon+' <strong>'+item.name+'</strong> <span>★ '+countWorld(profile,item.id)+'</span></li>').join('')+'</ul>')+
    button('Choose a world','map','primary')+'</section>';
}

function teacherView() {
  if (!teacher) return '<section class="panel narrow"><h1>Teacher Mode</h1><p>Adult check. Solve the sum to open the controls.</p><form id="gate"><label>'+gate.join(' + ')+' = <input name="check" type="number" inputmode="numeric" required></label><p role="status">'+gateStatus+'</p><button class="primary">Open controls</button></form></section>';
  const profile = data.players[teacherPlayer];
  const items = missionsFor(teacherWorld);
  const completed = namesForWorld(profile,teacherWorld);
  const options = data.vocab.filter(item=>item.worldId===teacherWorld);
  const patterns = [...new Set(items.flatMap(item=>profile.done[item.id]?.patterns || []))];
  const selected = id => id===teacherWorld?' selected':'';
  return '<section class="panel teacher"><div class="section-head"><h1>Teacher Mode</h1>'+button('Lock and leave','lock','light')+'</div>'+
    '<p>Progress and lesson settings are saved in this browser. '+(storageAvailable?'':'Storage is unavailable on this device. ')+'The game saves progress and, when enabled, recordings in this browser.</p>'+
    '<p class="microcopy">The optional answer check uses on-device recognition to check target words and phrases. It does not grade pronunciation.</p>'+
    '<div class="teacher-settings"><label>Player<select id="teacher-player">'+names.map((name,index)=>'<option value="'+index+'" '+(index===teacherPlayer?'selected':'')+'>'+name+'</option>').join('')+'</select></label>'+
    '<label>World<select id="teacher-world">'+worlds.map(item=>'<option value="'+item.id+'"'+selected(item.id)+'>'+item.name+'</option>').join('')+'</select></label>'+
    '<label>Speaking prompts<select id="pace"><option value="guided" '+(profile.pace==='guided'?'selected':'')+'>Show a short example</option><option value="extend" '+(profile.pace==='extend'?'selected':'')+'>Ask for more detail</option></select></label>'+
    '<label class="check"><input id="mic-toggle" type="checkbox" '+(profile.checkSpeech?'checked':'')+' '+(offlineSpeech&&window.isSecureContext?'':'disabled')+'> Enable on-device answer check</label></div>'+
    (offlineSpeech&&window.isSecureContext?button('Set up English speech recognition','offline-setup','light'):'<p>On-device answer checking is unavailable in this browser. You can still record and review answers.</p>')+
    speakingPortfolio.teacherControls(profile)+
    '<p role="status">'+escapeText(teacherNotice)+'</p><h2>Lesson activities</h2><p>★ '+totalStars(profile)+' stars · '+completed.length+' completed in this world</p>'+
    '<div class="teacher-exercises">'+items.map(item=>{
      const done = profile.done[item.id];
      return '<div><strong>'+escapeText(item.title)+'</strong><span>'+(!done?'Ready':done.approved?'Speaking checked':done.pending?'Speaking check available':'Completed')+'</span>'+
      '<div class="actions small">'+button(done?'Replay':'Play','teacher-play','light','data-value="'+item.id+'"')+
      (done?.pending&&!done.approved?button('Approve speaking','approve','light','data-value="'+item.id+'"'):'')+
      (done?button('Reset','reset-mission','plain','data-value="'+item.id+'"'):'')+'</div></div>';
    }).join('')+'</div>'+
    '<details><summary>Speaking prompts practised</summary><ul>'+patterns.map(pattern=>'<li>'+escapeText(pattern)+'</li>').join('')+(patterns.length?'':'<li>No completed speaking activities in this world yet.</li>')+'</ul></details>'+
    '<div class="teacher-forms"><form id="custom-mission"><h2>Create a speaking mission</h2><label>Mission name<input name="title" maxlength="60" required></label>'+
    '<label>Questions, one per line<textarea name="questions" rows="3" maxlength="600" required></textarea></label><label>Example answer or sentence starter<input name="sample" maxlength="120" required></label><button class="primary">Add mission</button></form>'+
    '<form id="custom-vocab"><h2>Add vocabulary</h2><label>Word or phrase<input name="word" maxlength="45" required></label>'+
    '<label>Example sentence<input name="example" maxlength="120" required></label><button class="primary">Add word</button>'+
    '<p>'+options.map(item=>escapeText(item.word)).join(', ')+'</p>'+
    (options.length?button('Play vocabulary practice','teacher-play','light','data-value="vocab-'+teacherWorld+'"'):'')+'</form></div>'+
    button('Delete progress for '+names[teacherPlayer],'reset-profile','danger')+'</section>';
}

function render(focus = false) {
  $('#player').textContent = avatars[player().avatar]+' '+names[data.active];
  $('#sound').textContent = data.muted?'🔇':'🔊';
  $('#sound').setAttribute('aria-pressed',String(!data.muted));
  const views = {home,profiles:profileView,map:()=>'<section><h1>Choose your world</h1>'+mapCards()+'</section>',
    missions:worldView,play:missionView,result:resultView,stars:()=>awards(false),badges:()=>awards(true),teacher:teacherView};
  app.innerHTML = views[page]();
  if (focus) {
    const heading = app.querySelector('h1');
    heading.tabIndex = -1;
    heading.focus({preventScroll:true});
    window.scrollTo(0,0);
  }
  if (page==='play') updateAudioUI();
  else speakingPortfolio.sync();
  if (page==='teacher' && teacher) speakingPortfolio.showReview();
}

function playEffect(effect, item) {
  if (!effect) return;
  if (effect==='pack' && item && !run.packed.some(packed=>packed.label===item.label)) run.packed.push(item);
  if (world.id==='building' && !run.parts.includes(effect)) run.parts.push(effect);
  const scene = $('#landscape');
  if (scene) {
    scene.dataset.effect = '';
    void scene.offsetWidth;
    scene.dataset.effect = effect;
  }
}

function startMission(id) {
  const mission = missionsFor(world.id).find(item=>item.id===id);
  if (!mission) return;
  run = {mission,index:0,phase:'intro',feedback:'',hint:false,misses:0,micNotice:'',packed:[],parts:[],patterns:[],pending:false,listening:false};
  move('play');
  say(mission.intro);
}

function showStep() {
  run.phase = 'step';
  run.hint = false;
  run.misses = 0;
  run.micNotice = '';
  run.starterResult = '';
  run.recordNotice = '';
  audioNotice = '';
  const step = stepNow();
  if (world.id==='building' && run.mission.id==='building-2') run.parts = ['eyes','arms','legs'];
  if (world.id==='building' && run.mission.id==='building-3') run.parts = run.index===0?['red','wheels','blue']:['eyes','arms','legs'];
  render();
  if (step.demo) playEffect(step.demo);
  say(step.line,player().pace==='guided');
  $('#prompt').tabIndex=-1;
  $('#prompt').focus({preventScroll:true});
}

function sayResponse(response, effect, matched = false) {
  if (page!=='play' || run.phase!=='step') return;
  cancelMic();
  const step = stepNow();
  let feedback = 'Thanks for telling me!';
  if (step.options) {
    if (response?.label !== step.answer) {
      run.misses++;
      run.hint = run.misses > 1;
      $('#announce').textContent = 'Let’s try that again.';
      render();
      say('Let’s try that again.');
      soundEffect(false);
      return;
    }
    effect = response.effect;
    run.listening = true;
    feedback = 'Nice listening!';
  } else {
    run.patterns.push(step.line);
    run.pending = true;
    if (step.starter) {
      run.starterResult = matched ? 'correct' : 'unchecked';
      run.micNotice = matched ? '' : 'You can try the microphone next time.';
      feedback = matched ? 'Correct! You said “'+step.starter+'” and added your explorer name.' :
        'You continued without checking this answer.';
    }
    if (step.line==='Do you like football?' && typeof response==='string') {
      if (/\byes\b|\blove\b/i.test(response)) feedback = 'Great to meet another football fan!';
      if (/\bno\b|don.t|do not/i.test(response)) feedback = 'That’s okay. There are lots of sports to try!';
    }
    if (run.mission.id==='building-3' && typeof response==='string' && /car|green|three|wheel/i.test(response)) feedback = 'Oh! You’re right!';
    if (step.actions && effect) feedback = 'Thanks for giving the player a command!';
    if (matched && !step.actions && !step.starter) feedback = 'I heard the target word. Well done!';
  }
  run.phase = 'feedback';
  run.feedback = feedback;
  if (effect) playEffect(effect,typeof response==='object'?response:null);
  render();
  if (effect) playEffect(effect,typeof response==='object'?response:null);
  if (!step.starter) $('#announce').textContent = feedback;
  if (!step.starter || matched) soundEffect();
  say(feedback);
  if (step.starter) $('#speech-feedback')?.focus();
  else $('[data-action="next"]')?.focus({preventScroll:true});
}

function complete() {
  const previous = player().done[run.mission.id];
  run.replay = !!previous;
  player().done[run.mission.id] = {
    approved:!!previous?.approved,
    pending:run.pending||!!previous?.pending,
    listening:run.listening||!!previous?.listening,
    patterns:[...new Set([...(previous?.patterns||[]),...run.patterns])]
  };
  save();
  move('result');
  soundEffect();
  say(previous?'Great!':'Well done! You earned a star!');
}

function checkStarter(transcript, starter) {
  const words = transcript.toLowerCase().match(/[\p{L}\p{N}]+(?:['’-][\p{L}\p{N}]+)*/gu) || [];
  const target = starter.toLowerCase().split(' ');
  const fillers = new Set(['um','uh','er']);
  while (fillers.has(words[0])) words.shift();
  if (!words.length || words.every(word=>fillers.has(word))) return 'uncertain';
  const missingLastWord = target.slice(0,-1).every((word,index)=>words[index]===word) &&
    words[target.length-1]!==target.at(-1);
  if (missingLastWord) return 'missing-word';
  if (!target.every((word,index)=>words[index]===word)) return 'retry';
  return words.slice(target.length).some(word=>!fillers.has(word)) ? 'match' : 'finish';
}

function startMic() {
  if (!player().checkSpeech || !offlineSpeech || speakingAudio || recognition) return;
  const session = new VoiceRecognition();
  const step = stepNow();
  session.lang = 'en-US';
  session.processLocally = true;
  session.maxAlternatives = step.starter ? 1 : 3;
  session.interimResults = !!step.starter;
  recognition = session;
  if (step.starter) run.starterResult = 'listening';
  run.micNotice = 'Speak when you’re ready.';
  session.onresult = event => {
    if (recognition!==session) return;
    const result = event.results[event.resultIndex ?? 0];
    if (!result) return;
    if (result.isFinal===false) {
      const status = $('#speech-feedback p');
      if (status && status.textContent!=='I hear you. Finish your answer.') {
        status.textContent = 'I hear you. Finish your answer.';
      }
      return;
    }
    recognition = null;
    const alternatives = Array.from(result,item=>item.transcript);
    if (!alternatives.some(text=>text.trim())) {
      if (step.starter) run.starterResult = 'uncertain';
      run.micNotice = 'I didn’t catch any words. Tap the microphone and try again.';
      render();
      return;
    }
    if (step.starter) {
      const outcome = checkStarter(alternatives[0],step.starter);
      if (outcome==='match') {
        sayResponse(undefined,undefined,true);
        return;
      }
      run.starterResult = outcome==='uncertain' ? 'uncertain' : 'retry';
      const correction = {
        uncertain:'I didn’t catch any words. Tap the microphone and try again.',
        finish:'You said “'+step.starter+'”. Now add your explorer name.',
        'missing-word':'I didn’t hear “'+step.starter.split(' ').at(-1)+'”. Try saying: '+step.sample,
        retry:'Start with “'+step.starter+'”. Try saying: '+step.sample
      };
      run.micNotice = correction[outcome];
      run.hint = true;
      render();
      say(run.micNotice,true);
      $('#speech-feedback')?.focus();
      return;
    }
    if (step.actions) {
      for (const [label,effect] of Object.entries(step.actions)) {
        const word = new RegExp('\\b'+label+'\\b','i');
        if (alternatives.some(text=>word.test(text))) { sayResponse(alternatives[0],effect);return; }
      }
      run.micNotice = 'Try a command like “Kick” or say it aloud and tap a command.';
      run.hint = true;
      render();
      return;
    }
    const heard = alternatives[0].toLowerCase().match(/[a-z]+/g) || [];
    if (step.keywords?.some(word=>heard.includes(word))) {
      sayResponse(alternatives[0],undefined,true);
      return;
    }
    run.micNotice = 'I didn’t hear the target word. You can try again, ask for a hint, or keep playing.';
    run.hint = true;
    render();
  };
  session.onend = () => {
    if (recognition!==session) return;
    recognition = null;
    if (step.starter) run.starterResult = 'uncertain';
    run.micNotice = 'I didn’t catch any words. Tap the microphone and try again.';
    run.hint = true;
    render();
  };
  session.onerror = event => {
    if (recognition!==session) return;
    recognition = null;
    if (step.starter) run.starterResult = 'uncertain';
    run.micNotice = event?.error==='language-not-supported' ?
      'Ask a grown-up to set up English speech recognition in Teacher Mode.' :
      'I couldn’t use speech checking. You can still record an answer or keep playing.';
    render();
  };
  try { session.start(); } catch { session.onerror(); }
  render();
}

async function setupSpeech() {
  if (!offlineSpeech || page!=='teacher' || !teacher) return;
  let message = 'English speech checking is unavailable on this device.';
  try {
    const status = await VoiceRecognition.available(englishPack);
    if (status==='available' || (status==='downloadable' || status==='downloading') &&
      await VoiceRecognition.install(englishPack)) message = 'English speech checking is ready on this device.';
  } catch {
    message = 'Could not set up offline speech checking. Recording is still available.';
  }
  if (page==='teacher' && teacher) {
    teacherNotice = message;
    render();
  }
}

function teacherOpen() {
  teacherPlayer = data.active;
  teacherWorld = world.id;
  gate = [5+Math.floor(Math.random()*5),5+Math.floor(Math.random()*5)];
  gateStatus = '';
  teacherNotice = '';
  move('teacher');
}

function currentLine() {
  return run.phase==='intro'?run.mission.intro:run.phase==='feedback'?run.feedback:stepNow().line;
}

document.addEventListener('click', event => {
  const target = event.target.closest('button[data-action]');
  if (!target) return;
  event.preventDefault();
  const {action,value} = target.dataset;
  switch (action) {
    case 'home': move('home'); break;
    case 'profiles': move('profiles'); break;
    case 'select-profile': data.active=Number(value);save();render();break;
    case 'avatar': player().avatar=Number(value);save();render();break;
    case 'sound':
      data.muted=!data.muted;save();stopAudio();render();
      if (!data.muted && page==='play') say(currentLine());
      break;
    case 'stars': case 'badges': case 'map': case 'missions': move(action);break;
    case 'start-map': world=worlds[0];move('missions');break;
    case 'world': world=worlds.find(item=>item.id===value);move('missions');break;
    case 'mission': startMission(value);break;
    case 'step': showStep();break;
    case 'next':
      if (run.index===run.mission.steps.length-1) complete();
      else { run.index++;showStep(); }
      break;
    case 'pick': if (run.phase==='step') sayResponse(stepNow().options[Number(value)]);break;
    case 'said':
      if (stepNow().actions) { run.hint=true;run.micNotice='Choose the command you said to move the player.';render(); }
      else sayResponse();
      break;
    case 'say-choice': {
      const step=stepNow();
      const option=(step.choices.length?step.choices:[step.sample,'I’d like to try again.'])[Number(value)];
      if (option==='I’d like to try again.') { say(step.line,true);break; }
      if (step.actions) sayResponse(option,step.actions[option]);
      else { run.micNotice=step.starter?'Say the whole sentence, then check it with the microphone.':'Say it aloud, then tap “I said it!”';render();say(option,true); }
      break;
    }
    case 'repeat': case 'slow': cancelMic();say(currentLine(),action==='slow');break;
    case 'example': cancelMic();say(stepNow().sample,true);break;
    case 'demo': playEffect(stepNow().demo);break;
    case 'hint': run.hint=true;render();break;
    case 'subtitles': data.subtitles=!data.subtitles;save();render();break;
    case 'mic': startMic();break;
    case 'record': speakingPortfolio.toggle();break;
    case 'record-export': case 'record-delete': case 'record-delete-all':
      speakingPortfolio.teacherAction(action,value);break;
    case 'offline-setup': setupSpeech();break;
    case 'teacher': teacherOpen();break;
    case 'lock': teacher=false;move('home');break;
    case 'teacher-play':
      data.active=teacherPlayer;save();world=worlds.find(item=>item.id===teacherWorld);startMission(value);break;
    case 'approve':
      data.players[teacherPlayer].done[value].approved=true;save();teacherNotice='Speaking checked.';render();break;
    case 'reset-mission':
      if (!confirm('Reset progress for this activity?')) break;
      delete data.players[teacherPlayer].done[value];save();teacherNotice='Activity progress reset.';render();break;
    case 'reset-profile':
      if (!confirm('Delete all stars and mission history for '+names[teacherPlayer]+'?')) break;
      data.players[teacherPlayer].done={};save();teacherNotice='Player progress deleted.';render();break;
  }
});

document.addEventListener('change', event => {
  const input = event.target;
  if (input.id==='teacher-player') teacherPlayer=Number(input.value);
  else if (input.id==='teacher-world') teacherWorld=input.value;
  else if (input.id==='pace') data.players[teacherPlayer].pace=input.value;
  else if (input.id==='mic-toggle') data.players[teacherPlayer].checkSpeech=input.checked;
  else if (input.id==='record-toggle') data.players[teacherPlayer].recording=input.checked;
  else return;
  teacherNotice='';
  save();
  render();
});

document.addEventListener('submit', event => {
  const form = event.target;
  const values = new FormData(form);
  event.preventDefault();
  switch (form.id) {
    case 'gate':
      teacher = Number(values.get('check'))===gate[0]+gate[1];
      gateStatus = teacher?'':'Try again.';
      render();
      break;
    case 'custom-mission': {
      const title=values.get('title').trim();
      const lines=values.get('questions').split(/\r?\n/).map(line=>line.trim()).filter(Boolean).slice(0,10);
      const sample=values.get('sample').trim();
      if (!title||!lines.length||!sample) { teacherNotice='Fill in all three mission fields.';render();break; }
      data.customs.push({id:'custom-'+Date.now(),worldId:teacherWorld,title,icon:'💬',intro:'Let’s talk!',
        steps:lines.map(line=>speak(line,sample,'Try adding one more detail.'))});
      save();teacherNotice='Mission added to '+worlds.find(item=>item.id===teacherWorld).name+'.';render();break;
    }
    case 'custom-vocab': {
      const word=values.get('word').trim();
      const example=values.get('example').trim();
      if (!word||!example) { teacherNotice='Enter a word and an example sentence.';render();break; }
      data.vocab.push({word,example,worldId:teacherWorld});
      save();teacherNotice='Vocabulary added.';render();break;
    }
  }
});

render();
