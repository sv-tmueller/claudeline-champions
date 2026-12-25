import { make } from './hud-dom';
import { createOnlineFlow, type OnlineFlowOptions, type OnlineView } from './online-flow';

// The online screen under `#lobby`: it draws the flow's view and passes the clicks on. The panel is
// `data-lobby="panel"` with `data-step`, which decides in lobby.css whether the form or the room shows.
// Built once: a new view writes into it, so a `room` message never touches the fields or the focus.
// Names and codes are written as text, never as HTML.

/** Shows the online screen and runs its flow. It does not resolve: there is no way into a match yet. */
export function runOnline(root: HTMLElement, options: Omit<OnlineFlowOptions, 'show' | 'started'>): Promise<never> {
  const panel = make(root, 'div', { 'data-lobby': 'panel' });
  make(panel, 'div', { 'data-part': 'title' }, 'Play with friends');

  const form = make(panel, 'div', { 'data-part': 'form' });
  const nameRow = make(form, 'label', {}, 'Your name');
  const name = make(nameRow, 'input', { 'data-field': 'name', autocomplete: 'nickname' }) as HTMLInputElement;
  const create = make(form, 'button', { type: 'button', 'data-action': 'create' }, 'Create a room') as HTMLButtonElement;
  const codeRow = make(form, 'label', {}, 'Room code');
  const code = make(codeRow, 'input', { 'data-field': 'code', autocomplete: 'off' }) as HTMLInputElement;
  const join = make(form, 'button', { type: 'button', 'data-action': 'join' }, 'Join') as HTMLButtonElement;
  make(form, 'a', { 'data-action': 'back', href: '?' }, 'Back');

  const room = make(panel, 'div', { 'data-part': 'room' });
  const roomCode = make(room, 'div', { 'data-part': 'code' });
  const seats = make(room, 'div', { 'data-part': 'seats' });
  const leave = make(room, 'button', { type: 'button', 'data-action': 'leave' }, 'Leave');

  const message = make(panel, 'div', { 'data-part': 'message', role: 'status' });

  // What the flow last wrote into the code field: what is typed there since stays.
  let written = '';

  function show(view: OnlineView): void {
    panel.setAttribute('data-step', view.step);
    message.textContent = view.message;
    create.disabled = join.disabled = view.step === 'busy';
    if (view.code !== written) code.value = written = view.code;
    roomCode.textContent = view.room?.roomCode ?? '';
    seats.replaceChildren();
    for (const seat of view.room?.seats ?? []) {
      if (seat.kind !== 'human') continue;
      const you = seat.seat === view.seat ? ' (you)' : '';
      const host = seat.seat === view.room?.hostSeat ? ' (host)' : '';
      make(seats, 'div', { 'data-seat': String(seat.seat) }, `${seat.name}${you}${host}`);
    }
  }

  const flow = createOnlineFlow({ ...options, show, started: () => {} });
  create.addEventListener('click', () => flow.create(name.value));
  join.addEventListener('click', () => flow.join(name.value, code.value));
  leave.addEventListener('click', () => flow.leave());
  form.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter' || !(event.target instanceof HTMLInputElement)) return;
    if (code.value.trim() === '') flow.create(name.value);
    else flow.join(name.value, code.value);
  });
  if (options.code !== '') name.focus();
  window.setInterval(() => flow.tick(), 1000);
  return new Promise<never>(() => {});
}
