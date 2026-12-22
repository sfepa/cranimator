/* ---------- keyboard ---------- */
document.addEventListener('keydown',e=>{
  if(!$('#splash').hidden){if(e.key==='Escape'&&!$('#spClose').hidden&&!document.querySelector('dialog[open]')){e.preventDefault();closeSplash()}return}
  if(document.querySelector('dialog[open]')||$('#busy').classList.contains('show'))return;
  if(anyMenu()){if(e.key==='Escape'){closeMenus();e.preventDefault()}return}
  if(S.markTool&&e.key==='Escape'){setMarkTool(false);e.preventDefault();return}
  if(S.markTool==='edit'&&(e.key==='Delete'||e.key==='Backspace')&&SC.stab&&SC.stab.marks[S.markSel]){SC.stab.marks.splice(S.markSel,1);S.markSel=-1;if(!SC.stab.marks.length)SC.stab.refId=null;SC.frames.forEach(f=>delete f.st);stChanged();e.preventDefault();return}
  if(vecOn()&&!e.ctrlKey&&!e.metaKey&&!(e.target.matches&&e.target.matches('input,textarea,select'))){if(e.key==='Enter'||e.key==='Escape'){finishCurve();setTool(drawTool);e.preventDefault();return}if((e.key==='Delete'||e.key==='Backspace')&&(deletePointSel()||deleteCurveSel())){e.preventDefault();return}}
  const t=e.target;if(t.matches&&t.matches('input[type=text],input[type=number],textarea,select'))return;
  const k=e.key,c=e.code,ctrl=e.ctrlKey||e.metaKey;
  if(ctrl){
    switch(c){case'KeyZ':e.shiftKey?redo():undo();break;case'KeyY':redo();break;case'KeyC':copySel();break;case'KeyX':cutSel();break;case'KeyV':paste();break;
      case'KeyD':dupSel();break;case'KeyA':selAll();break;case'KeyS':exportProject();break;case'ArrowLeft':step(-12);break;case'ArrowRight':step(12);break;case'Digit0':case'Numpad0':setZoomMode('fit');break;case'Digit1':case'Numpad1':setZoomMode('actual');break;case'Digit2':case'Numpad2':setZoomMode('project');break;default:return}
    e.preventDefault();return;
  }
  if(e.altKey){if(stNudge(e))e.preventDefault();return}
  switch(c){
    case'KeyI':setIn();break;case'KeyO':setOut();break;case'KeyU':clrIO();break;
    case'KeyG':setOpt('grid',SET.grid==='none'?'thirds':'none');break;
    case'KeyM':setOpt('mask',SET.mask==='none'?'1.7778':'none');break;
    case'KeyR':if(selLayer())setRef('on',!selLayer().on);else toast('No reference layer');break;
    case'KeyF':fullscreen();break;
    case'KeyK':toggleProof();break;
    case'KeyB':toggleMark();break;
    case'KeyS':setOpt('stabOn',!SET.stabOn);break;
    case'KeyP':togglePanel();break;
    case'KeyZ':if(!e.repeat){S.zoom=3;syncUI()}break;
    case'KeyL':setOpt('loop',!SET.loop);break;
    default:
      switch(k){
        case'Enter':if(!e.repeat)capture();break;
        case' ':case'0':if(!e.repeat)togglePlay(false,k===' '&&e.shiftKey);break;
        case'1':case'ArrowLeft':step(-1);break;
        case'2':case'ArrowRight':step(1);break;
        case'3':case'End':goLive();break;
        case'Home':goTo(0);break;
        case'4':S.auto=!S.auto;syncUI();break;
        case'5':if(!e.repeat){S.toggleHeld=true;tog.classList.add('on')}break;
        case'6':if(!e.repeat)togglePlay(true);break;
        case'7':setOpt('black',!SET.black);break;
        case'8':setOpt('loop',!SET.loop);break;
        case'*':setOpt('ping',!SET.ping);break;
        case'9':cutBack();break;
        case'+':case'=':nudgeOnion(10);break;
        case'-':case'_':nudgeOnion(-10);break;
        case'/':setOpt('mute',!SET.mute);if(SET.mute)stopAudio();break;
        case'.':case',':case'Decimal':setOpt('hires',!SET.hires);break;
        case'Delete':delSel();break;
        case'Backspace':delLast();break;
        case'[':holdSel(-1);break;case']':holdSel(1);break;
        case'?':$('#help').showModal();break;
        case'Escape':if(S.picking)$('#bPick').click();else if(drawTool)setTool(drawTool);else if(S.refMove)$('#bRefMove').click();else{S.sel.clear();updSel()}break;
        default:return;
      }
  }
  e.preventDefault();
});
document.addEventListener('keyup',e=>{if(e.key==='5'){S.toggleHeld=false;tog.classList.remove('on')}if(e.code==='KeyZ'&&!e.ctrlKey&&!e.metaKey){S.zoom=1;syncUI()}});
window.addEventListener('blur',()=>{S.toggleHeld=false;tog.classList.remove('on');if(S.zoom>1){S.zoom=1;syncUI()}});
window.addEventListener('beforeunload',()=>{if(saveT)flushSave()});

