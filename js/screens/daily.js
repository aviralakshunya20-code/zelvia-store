// js/screens/daily.js - Daily challenge: draw today's length by eye, with no ruler marks
import * as state from '../state.js';
import * as router from '../router.js';
import { dailyTarget, dailyTolerance, dailyOk, dayKey, keyOffset, applyDailySuccess } from '../daily.js';
import { fmtMm } from '../units.js';
import { currentScale } from '../calib.js';
import { $ } from '../ui.js';
import { SFX, haptic, confetti } from '../fx.js';
import { trackDailyDone } from '../analytics.js';
import { t } from '../strings.js';

const STAGE_MM = 125; // longest target is 110 mm

router.on('s-daily', render);

function render(){
  const s = state.get(), root = $('#s-daily');
  const now = new Date();
  const todayKey = dayKey(now), yesterdayKey = keyOffset(now, -1);
  const targetMm = dailyTarget(now), tolMm = dailyTolerance(targetMm);
  const done = s.daily.done[todayKey];

  const head = `
    <div class="daily-head">
      <h2 class="h2">${t('dailyTitle')}</h2>
      <span class="chip">${t('streak')} ${s.daily.streak}</span>
    </div>`;

  if (done && done.ok) {
    root.innerHTML = `
      ${head}
      <div class="tool-panel" style="text-align:center;">
        <div class="stamp leaf" style="margin-bottom:12px;">${t('dailyAlreadyDone')}</div>
        <div class="result-grid">
          <div><span>${t('dailyTargetLabel')}</span><b>${fmtMm(targetMm)}</b></div>
          <div><span>${t('dailyYoursLabel')}</span><b>${fmtMm(done.measuredMm)}</b></div>
          <div class="result-main"><span>${t('streak')}</span><b>${s.daily.streak}</b></div>
        </div>
        <p class="small" style="margin-top:12px;">${t('dailyComeBackTomorrow')}</p>
      </div>`;
    return;
  }

  const { pxPerMm, calibrated } = currentScale();
  const vertical = root.clientWidth < STAGE_MM * pxPerMm;
  const stagePx = STAGE_MM * pxPerMm;
  let mm = 10, tries = 0;

  root.innerHTML = `
    ${head}
    <div class="tool-panel">
      ${calibrated ? '' : `<p class="note-warn"><b>Approximate scale.</b> For a fair result, <a href="/ruler/?return=/daily/#calib">calibrate with a bank card</a> first (10 seconds).</p>`}
      <div class="daily-target">
        <span>${t('dailyTargetMsg')}</span>
        <b>${fmtMm(targetMm)}</b>
        <span class="small">${t('dailyAllowed', { tol: tolMm.toFixed(1) })}</span>
      </div>
      <div id="d-stage" class="daily-stage ${vertical ? 'is-vertical' : ''}" tabindex="0" role="slider"
           aria-label="${t('dailyDragHint')}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="8"
           style="${vertical ? 'height' : 'width'}:${stagePx}px">
        <div id="d-bar" class="daily-bar"><i></i></div>
      </div>
      <p class="small" style="text-align:center;">${t('dailyDragHint')}</p>
      <div class="daily-controls">
      <p id="d-msg" class="daily-msg" role="status"></p>
      <div class="ring-controls">
        <button type="button" class="btn alt" data-step="-1" aria-label="${t('dailyShorter')}">−</button>
        <button type="button" class="btn go" id="d-submit" style="flex:1;">${t('dailySubmitBtn')}</button>
        <button type="button" class="btn alt" data-step="1" aria-label="${t('dailyLonger')}">+</button>
      </div>
      </div>
    </div>`;

  const stage = $('#d-stage', root), bar = $('#d-bar', root), msg = $('#d-msg', root);

  function set(v){
    mm = Math.min(STAGE_MM, Math.max(1, Math.round(v * 2) / 2));
    bar.style[vertical ? 'height' : 'width'] = `${mm * pxPerMm}px`;
    stage.setAttribute('aria-valuenow', String(Math.round(mm / STAGE_MM * 100)));
  }
  const fromPointer = e => {
    const r = stage.getBoundingClientRect();
    set((vertical ? e.clientY - r.top : e.clientX - r.left) / pxPerMm);
  };
  stage.addEventListener('pointerdown', e => {
    try { stage.setPointerCapture(e.pointerId); } catch (_) {}
    fromPointer(e);
  });
  stage.addEventListener('pointermove', e => { if (e.buttons) fromPointer(e); });
  stage.addEventListener('keydown', e => {
    const d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
    if (d) { e.preventDefault(); set(mm + d * (e.shiftKey ? 10 : 1)); }
  });
  root.querySelectorAll('[data-step]').forEach(b => b.onclick = () => set(mm + Number(b.dataset.step)));

  $('#d-submit', root).onclick = () => {
    tries++;
    if (dailyOk(mm, targetMm)) {
      applyDailySuccess(s.daily, todayKey, yesterdayKey);
      s.daily.done[todayKey] = { measuredMm: mm, ok: true };
      state.save();
      trackDailyDone(mm, s.daily.streak);
      SFX.great(); haptic('great'); confetti(36);
      render();
    } else {
      SFX.bad(); haptic('bad');
      msg.textContent = t(mm > targetMm ? 'dailyTooLong' : 'dailyTooShort', { n: tries });
    }
  };

  set(mm);
}
