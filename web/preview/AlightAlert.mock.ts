/// <reference lib="dom" />
// Browser stand-in for the native AlightAlert: runs the same tracker on a
// simulated ride or on the browser's real GPS, and alerts with the Vibration
// and Speech APIs. Browsers can't tell whether earphones are connected, so
// the voice speaks whenever it is turned on.
import {
  AlightEvent,
  alertText,
  dueEvents,
  initialState,
  speechText,
  TrackerState,
  update,
} from '../../src/alight/tracker';
import { AlightStatus, TripPlan } from '../../src/types';

let plan: TripPlan | null = null;
let state: TrackerState = initialState();
let ended: AlightStatus['ended'];
let stopSource: (() => void) | null = null;

const $ = <T extends HTMLElement>(id: string) =>
  document.getElementById(id) as T | null;

function log(text: string) {
  const el = $('lab-log');
  if (el) {
    const time = new Date().toLocaleTimeString('ko-KR', { hour12: false });
    el.textContent = `${time} ${text}\n` + el.textContent;
  }
}

function handle(events: AlightEvent[]) {
  for (const e of events) {
    if (!plan) {
      return;
    }
    if (e.kind === 'arrived') {
      log('도착. 알림 종료');
      end('arrived');
      return;
    }
    log(`🔔 알림: ${alertText(plan, e.stopsLeft)}`);
    if (plan.vibrate) {
      navigator.vibrate?.([400, 200, 400]);
    }
    if (plan.voice && 'speechSynthesis' in window) {
      const u = new SpeechSynthesisUtterance(speechText(plan, e.stopsLeft));
      u.lang = 'ko-KR';
      speechSynthesis.speak(u);
    }
    const toast = $('lab-toast');
    if (toast) {
      toast.textContent = alertText(plan, e.stopsLeft);
      toast.hidden = false;
      setTimeout(() => (toast.hidden = true), 5000);
    }
  }
}

function fix(lat: number, lng: number, accuracy: number) {
  if (!plan || ended) {
    return;
  }
  const before = state.passed;
  const events = update(plan, state, lat, lng, accuracy);
  if (state.passed !== before) {
    log(
      `${plan.stops[state.passed].name} 통과 (남은 ${
        plan.stops.length - 1 - state.passed
      }정거장)`,
    );
  }
  handle(events);
}

function end(reason: NonNullable<AlightStatus['ended']>) {
  ended = reason;
  stopSource?.();
  stopSource = null;
}

/** Drives along the stops at ~10 m/s times the chosen speed, one fix every
 * 40 m with GPS noise, ending on the last stop. */
function simulate(p: TripPlan) {
  const speed = Number($<HTMLSelectElement>('lab-speed')?.value ?? 20);
  const points: [number, number][] = [];
  for (let i = 0; i + 1 < p.stops.length; i++) {
    const a = p.stops[i];
    const b = p.stops[i + 1];
    const len = Math.hypot((b.lat - a.lat) * 111320, (b.lng - a.lng) * 88000);
    const n = Math.max(1, Math.round(len / 40));
    for (let k = 0; k < n; k++) {
      points.push([
        a.lat + ((b.lat - a.lat) * k) / n,
        a.lng + ((b.lng - a.lng) * k) / n,
      ]);
    }
  }
  const last = p.stops[p.stops.length - 1];
  points.push([last.lat, last.lng]);
  const noise = 15 / 111320;
  let i = 0;
  const timer = setInterval(() => {
    const pt = points[i++];
    if (!pt) {
      clearInterval(timer);
      return;
    }
    fix(
      pt[0] + (Math.random() - 0.5) * 2 * noise,
      pt[1] + (Math.random() - 0.5) * 2 * noise,
      15,
    );
  }, 4000 / speed);
  return () => clearInterval(timer);
}

function realGps() {
  const id = navigator.geolocation.watchPosition(
    pos => fix(pos.coords.latitude, pos.coords.longitude, pos.coords.accuracy),
    err => log(`위치 오류: ${err.message}`),
    { enableHighAccuracy: true, maximumAge: 2000 },
  );
  return () => navigator.geolocation.clearWatch(id);
}

export default {
  start: async (json: string) => {
    stopSource?.();
    plan = JSON.parse(json) as TripPlan;
    state = initialState();
    ended = undefined;
    const source =
      document.querySelector<HTMLInputElement>('input[name=lab-src]:checked')
        ?.value ?? 'sim';
    log(
      `${plan.routeName}번 탑승, ${
        plan.stops[plan.stops.length - 1].name
      }까지 ${plan.stops.length - 1}정거장 (${
        source === 'gps' ? '실제 GPS' : '시뮬레이션'
      })`,
    );
    // Some browsers only allow speech after a tap; this start is one.
    if (plan.voice && 'speechSynthesis' in window) {
      speechSynthesis.speak(new SpeechSynthesisUtterance(''));
    }
    stopSource = source === 'gps' ? realGps() : simulate(plan);
    handle(dueEvents(plan, state));
  },
  stop: async () => {
    if (plan && !ended) {
      log('알림 끔');
      end('stopped');
    }
  },
  getStatus: async () =>
    plan ? JSON.stringify({ plan, passed: state.passed, ended }) : null,
  // A fixed test spot from the panel, or the browser's real position.
  getLocation: async () => {
    const spot = $<HTMLSelectElement>('lab-where')?.value ?? 'gps';
    if (spot !== 'gps') {
      const [lat, lng] = spot.split(',').map(Number);
      return JSON.stringify({ lat, lng, accuracy: 10 });
    }
    return new Promise<string | null>(resolve =>
      navigator.geolocation.getCurrentPosition(
        p =>
          resolve(
            JSON.stringify({
              lat: p.coords.latitude,
              lng: p.coords.longitude,
              accuracy: p.coords.accuracy,
            }),
          ),
        () => resolve(null),
        { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 },
      ),
    );
  },
};
