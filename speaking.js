'use strict';

const speakingPortfolio = (() => {
  let database;
  let capture = null;
  let visit = 0;
  let urls = [];
  let review = [];

  function openDatabase() {
    if (!database) {
      database = new Promise((resolve, reject) => {
        const request = indexedDB.open('adventure-kids-speaking-v1', 1);
        request.onupgradeneeded = () => {
          const store = request.result.createObjectStore('answers', {keyPath:'id', autoIncrement:true});
          store.createIndex('player','player');
        };
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      }).catch(error => {
        database = null;
        throw error;
      });
    }
    return database;
  }

  async function transaction(mode, operation) {
    const db = await openDatabase();
    return new Promise((resolve, reject) => {
      const job = db.transaction('answers',mode);
      const request = operation(job.objectStore('answers'));
      job.oncomplete = () => resolve(request?.result);
      job.onabort = () => reject(job.error);
      job.onerror = () => reject(job.error);
    });
  }

  function canRecord() {
    return !!(window.isSecureContext && navigator.mediaDevices?.getUserMedia && window.MediaRecorder && window.indexedDB);
  }

  function recordControls() {
    if (!data.players[data.active].recording) return '';
    if (!canRecord()) return '<p class="microcopy">Recording is unavailable here. You can still answer out loud.</p>';
    return '<div class="record-controls">'+
      button(capture?.stage==='recording'?'Stop &amp; save':capture?.stage==='opening'?'Opening microphone…':
        capture?.stage==='saving'?'Saving…':'🎙️ Record answer','record','primary')+
      '<span id="record-status" role="status">'+escapeText(run.recordNotice||'Record your answer for your teacher, or say it out loud to keep playing.')+'</span></div>';
  }

  function sync() {
    const control = $('[data-action="record"]');
    if (control) control.disabled = speakingAudio || capture?.stage==='opening' || capture?.stage==='saving';
    const sound = $('#sound');
    if (sound) sound.disabled = !!capture;
    if (!capture) return;
    for (const action of ['mic','said','repeat','slow','example','sound','say-choice']) {
      document.querySelectorAll('[data-action="'+action+'"]').forEach(item=>{item.disabled=true;});
    }
  }

  function update(message, returnFocus = true) {
    if (page!=='play' || run.phase!=='step') return;
    run.recordNotice = message;
    render();
    if (returnFocus) $('[data-action="record"]')?.focus({preventScroll:true});
  }

  function release(session) {
    clearTimeout(session.timer);
    session.stream?.getTracks().forEach(track=>track.stop());
  }

  function cancel() {
    if (!capture) return;
    const session = capture;
    capture = null;
    if (session.recorder?.state==='recording') session.recorder.stop();
    release(session);
  }

  async function toggle() {
    if (capture?.stage==='recording') {
      capture.stage = 'saving';
      capture.recorder.stop();
      update('Saving your recording…');
      return;
    }
    if (capture || !canRecord() || speakingAudio || !data.players[data.active].recording) return;
    const step = stepNow();
    cancelMic();
    stopAudio();
    const session = {
      stage:'opening',
      metadata:{player:data.active, world:world.name, mission:run.mission.title, prompt:step.line}
    };
    capture = session;
    update('Allow microphone access when your browser asks.');
    try {
      session.stream = await navigator.mediaDevices.getUserMedia({audio:true});
      if (capture!==session) {
        release(session);
        return;
      }
      const mimeType = ['audio/webm;codecs=opus','audio/mp4','audio/ogg;codecs=opus']
        .find(type=>MediaRecorder.isTypeSupported?.(type));
      const recorder = new MediaRecorder(session.stream,mimeType?{mimeType}:undefined);
      session.recorder = recorder;
      const chunks = [];
      recorder.ondataavailable = event => { if (event.data.size) chunks.push(event.data); };
      recorder.onerror = () => {
        if (capture!==session) return;
        cancel();
        update('Recording stopped. Try again or keep playing.');
      };
      recorder.onstop = async () => {
        release(session);
        if (capture!==session) return;
        session.stage = 'saving';
        const audio = new Blob(chunks,{type:recorder.mimeType||chunks[0]?.type||'application/octet-stream'});
        try {
          if (!audio.size) throw new Error('Empty recording');
          await transaction('readwrite',store=>store.add({
            ...session.metadata, audio, recordedAt:new Date().toISOString(),
            seconds:Math.max(1,Math.round((Date.now()-session.started)/1000))
          }));
          if (capture!==session) return;
          capture = null;
          update('Answer saved on this device. Tap “I said it!” or record another try.');
        } catch {
          if (capture!==session) return;
          capture = null;
          update('Your answer could not be saved. Try again or keep playing.');
        }
      };
      recorder.start();
      session.started = Date.now();
      session.stage = 'recording';
      session.timer = setTimeout(()=>{if(capture===session && session.stage==='recording') toggle();},90000);
      update('Recording now. Say your answer, then tap Stop & save.');
    } catch {
      release(session);
      if (capture!==session) return;
      capture = null;
      update('Microphone access failed. Try again or keep playing.');
    }
  }

  function clearReview() {
    visit++;
    urls.forEach(url=>URL.revokeObjectURL(url));
    urls = [];
    review = [];
  }

  function teacherControls(profile) {
    return '<section class="speaking-review"><h2>Speaking recordings</h2>'+
      '<label class="check"><input id="record-toggle" type="checkbox" '+(profile.recording?'checked':'')+'> Allow answer recording for this player</label>'+
      '<p class="microcopy">Turn this on with a parent or guardian’s permission. Recordings stay in this browser. Download them here on the same device, then share privately with the teacher. The adult check is a convenience on a shared device.</p>'+
      '<div id="speaking-review" aria-live="polite">Loading recordings…</div></section>';
  }

  function filename(item) {
    const type = item.audio.type.split(';')[0];
    const extension = {'audio/webm':'webm','audio/mp4':'m4a','audio/ogg':'ogg','audio/wav':'wav'}[type]||'audio';
    return 'explorer-'+(item.player+1)+'-answer-'+String(item.id).padStart(3,'0')+'.'+extension;
  }

  async function showReview() {
    clearReview();
    const region = $('#speaking-review');
    if (!region) return;
    const currentVisit = visit;
    try {
      const entries = await transaction('readonly',store=>store.index('player').getAll(teacherPlayer));
      if (visit!==currentVisit) return;
      review = entries.reverse();
      if (!review.length) {
        region.textContent = 'No recordings for this player on this device.';
        return;
      }
      region.innerHTML = '<div class="actions">'+button('Download all with prompts','record-export','light')+
        button('Delete all for this player','record-delete-all','danger')+'</div><ul class="record-list">'+review.map(item=>{
          const url = URL.createObjectURL(item.audio);
          urls.push(url);
          return '<li><strong>'+escapeText(item.mission)+'</strong><p>'+escapeText(item.prompt)+'</p>'+
            '<p class="microcopy">'+escapeText(new Date(item.recordedAt).toLocaleString())+' · '+item.seconds+' sec</p>'+
            '<audio controls preload="none" src="'+url+'"></audio><div class="actions">'+
            '<a class="record-link" href="'+url+'" download="'+filename(item)+'">Download audio</a>'+
            button('Delete','record-delete','plain','data-value="'+item.id+'"')+'</div></li>';
        }).join('')+'</ul>';
    } catch {
      if (visit===currentVisit) region.textContent = 'Recording storage is unavailable in this browser.';
    }
  }

  function download(blob,name) {
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = name;
    document.body.append(anchor);
    anchor.click();
    anchor.remove();
    setTimeout(()=>URL.revokeObjectURL(url),60000);
  }

  function crc32(bytes) {
    let crc = -1;
    for (const byte of bytes) {
      crc ^= byte;
      for (let bit=0;bit<8;bit++) crc = (crc>>>1) ^ (-(crc&1)&0xedb88320);
    }
    return (crc^-1)>>>0;
  }

  async function zip(files) {
    const encode = new TextEncoder();
    const chunks = [];
    const directory = [];
    let offset = 0;
    for (const file of files) {
      const name = encode.encode(file.name);
      const bytes = new Uint8Array(await file.blob.arrayBuffer());
      const crc = crc32(bytes);
      const local = new DataView(new ArrayBuffer(30));
      local.setUint32(0,0x04034b50,true);
      local.setUint16(4,20,true);
      local.setUint16(12,33,true);
      local.setUint32(14,crc,true);
      local.setUint32(18,bytes.length,true);
      local.setUint32(22,bytes.length,true);
      local.setUint16(26,name.length,true);
      const central = new DataView(new ArrayBuffer(46));
      central.setUint32(0,0x02014b50,true);
      central.setUint16(4,20,true);
      central.setUint16(6,20,true);
      central.setUint16(14,33,true);
      central.setUint32(16,crc,true);
      central.setUint32(20,bytes.length,true);
      central.setUint32(24,bytes.length,true);
      central.setUint16(28,name.length,true);
      central.setUint32(42,offset,true);
      chunks.push(local.buffer,name,bytes);
      directory.push(central.buffer,name);
      offset += local.byteLength+name.length+bytes.length;
    }
    const end = new DataView(new ArrayBuffer(22));
    end.setUint32(0,0x06054b50,true);
    end.setUint16(8,files.length,true);
    end.setUint16(10,files.length,true);
    end.setUint32(12,directory.reduce((size,part)=>size+part.byteLength,0),true);
    end.setUint32(16,offset,true);
    return new Blob([...chunks,...directory,end.buffer],{type:'application/zip'});
  }

  async function teacherAction(action,id) {
    if (page!=='teacher' || !teacher) return;
    const selected = review.slice();
    const profile = teacherPlayer;
    try {
      if (action==='record-export') {
        if (!selected.length) return;
        const files = selected.map(item=>({name:filename(item),blob:item.audio}));
        const manifest = selected.map(item=>({
          file:filename(item), player:names[item.player], world:item.world, mission:item.mission,
          prompt:item.prompt, recordedAt:item.recordedAt, seconds:item.seconds
        }));
        files.push({name:'speaking-prompts.json',blob:new Blob([JSON.stringify(manifest,null,2)],{type:'application/json'})});
        const archive = await zip(files);
        if (page==='teacher' && teacher && teacherPlayer===profile) {
          download(archive,'explorer-'+(profile+1)+'-speaking-'+new Date().toISOString().slice(0,10)+'.zip');
        }
      } else {
        const all = action==='record-delete-all';
        const remove = all?selected:selected.filter(item=>item.id===Number(id));
        if (!remove.length || !confirm(all?'Delete these recordings from this device?':'Delete this recording from this device?')) return;
        await transaction('readwrite',store=>{remove.forEach(item=>store.delete(item.id));});
        if (page==='teacher' && teacher) showReview();
      }
    } catch {
      teacherNotice = 'The recording action failed. Try again.';
      if (page==='teacher' && teacher) render();
    }
  }

  return {recordControls,sync,cancel,toggle,clearReview,teacherControls,showReview,teacherAction};
})();
