import { useRef, useState } from "react";
import DatePicker from "react-datepicker";
import { format } from "date-fns";
import hr from "date-fns/locale/hr";
import "react-datepicker/dist/react-datepicker.css";
import "./EventDateTimePicker.css";
import { clockText, onCalendarDay, padTime, setClock, timeAnchor, validClockPart } from "../pages/eventTimeUtils";

const hours = Array.from({ length: 24 }, (_, i) => padTime(i));
const minutes = Array.from({ length: 12 }, (_, i) => padTime(i * 5));

function ClockPanel({ id, label, value, fallback, onApply, onClose, timeOnly = false }) {
  // Keep the selected day fixed while editing a draft time.
  const [anchor] = useState(() => {
    const date = timeAnchor(value, fallback);
    if (!value) date.setSeconds(0, 0);
    if (timeOnly) date.setFullYear(2000, 0, 1);
    return date;
  });
  const [hour, setHour] = useState(() => padTime(anchor.getHours()));
  const [minute, setMinute] = useState(() => padTime(anchor.getMinutes()));
  const hourOk = validClockPart(hour, 23);
  const minuteOk = validClockPart(minute, 59);
  const result = setClock(anchor, hour, minute);
  const updatePart = setter => e => {
    const next = e.target.value;
    if (/^\d{0,2}$/.test(next)) setter(next);
  };
  const useCurrentTime = () => {
    const now = new Date();
    setHour(padTime(now.getHours()));
    setMinute(padTime(now.getMinutes()));
  };

  return (
    <div className="etp-panel" id={id + "-clock"} role="group" aria-label={label + " – odabir vremena"} onKeyDown={e => { if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); onClose(); } else if (e.key === "Enter" && e.target.tagName === "INPUT") { e.preventDefault(); e.stopPropagation(); if (result) onApply(result); } }}>
      <div className="etp-panel-header">
        <div><strong>Odaberi vrijeme</strong>{!timeOnly && <small>{format(anchor, "dd.MM.yyyy.")}</small>}</div>
        <button type="button" className="etp-now" onClick={useCurrentTime}>Sada</button>
      </div>
      <div className="etp-clock-inputs">
        <label htmlFor={id + "-hour"}>Sat
          <input id={id + "-hour"} autoFocus type="text" inputMode="numeric" autoComplete="off" maxLength={2}
            aria-invalid={!hourOk} value={hour} onChange={updatePart(setHour)} onFocus={e => e.target.select()} />
        </label>
        <span aria-hidden="true">:</span>
        <label htmlFor={id + "-minute"}>Minuta
          <input id={id + "-minute"} type="text" inputMode="numeric" autoComplete="off" maxLength={2}
            aria-invalid={!minuteOk} value={minute} onChange={updatePart(setMinute)} onFocus={e => e.target.select()} />
        </label>
      </div>
      <small className="etp-caption">Sati</small>
      <div className="etp-grid" role="group" aria-label="Sati">
        {hours.map(h => <button key={h} type="button" className="etp-chip" aria-pressed={hourOk && Number(h) === Number(hour)} onClick={() => setHour(h)}>{h}</button>)}
      </div>
      <small className="etp-caption">Minute</small>
      <div className="etp-grid" role="group" aria-label="Minute">
        {minutes.map(m => <button key={m} type="button" className="etp-chip" aria-pressed={minuteOk && Number(m) === Number(minute)} onClick={() => setMinute(m)}>{m}</button>)}
      </div>
      {!result && <p className="etp-error" role="alert">{!hourOk || !minuteOk ? "Unesi sat 00–23 i minutu 00–59." : "To vrijeme ne postoji na odabranom datumu."}</p>}
      <div className="etp-panel-actions">
        <button type="button" className="etp-cancel" onClick={onClose}>Odustani</button>
        <button type="button" className="etp-confirm" disabled={!result} onClick={() => result && onApply(result)}>Potvrdi vrijeme</button>
      </div>
    </div>
  );
}

export default function EventDateTimePicker({ id, label, value, onChange, fallback, minDate, open, onOpen, onClose, blocked, disabled, required = false, wide = false }) {
  const trigger = useRef(null);
  const unavailable = disabled || blocked;
  const close = () => {
    onClose();
    trigger.current?.focus();
  };
  return (
    <div className={"etp-field" + (wide ? " bk-wide" : "")}>
      <label className="etp-label" htmlFor={id}>{label}{required && <b> *</b>}</label>
      <div className="etp-controls">
        <DatePicker id={id}
          selected={value}
          onChange={d => onChange(onCalendarDay(d, value, fallback))}
          dateFormat="dd.MM.yyyy"
          placeholderText="Odaberi datum"
          locale={hr}
          className="input-like"
          minDate={minDate || undefined}
          disabled={unavailable || open}
          required={required}
        />
        <button ref={trigger} type="button" className="etp-trigger" aria-label={label + " – " + (clockText(value) || "odaberi vrijeme")}
          aria-expanded={open} aria-controls={open ? id + "-clock" : undefined} disabled={unavailable}
          onClick={() => open ? close() : onOpen()}>
          <span className="etp-clock-icon" aria-hidden="true" />
          <span>{clockText(value) || "Vrijeme"}</span>
          <span className="etp-chevron" aria-hidden="true">{open ? "▴" : "▾"}</span>
        </button>
      </div>
      {value && !open && <button type="button" className="etp-clear" disabled={unavailable} onClick={() => onChange(null)}>Obriši datum i vrijeme</button>}
      {open && <ClockPanel id={id} label={label} value={value} fallback={fallback}
        onApply={date => { onChange(date); close(); }} onClose={close} />}
    </div>
  );
}

// For records that store a wall-clock HH:mm string, keep that format instead of ISO.
export function ClockTimePicker({id,label,value,onChange,open,onOpen,onClose,blocked,disabled}) {
  const trigger=useRef(null);
  const unavailable=blocked||disabled;
  const close=()=>{onClose();trigger.current?.focus();};
  const match=/^([01]\d|2[0-3]):([0-5]\d)$/.exec(value||"");
  const anchor=match?new Date(2000,0,1,Number(match[1]),Number(match[2])):null;
  return <div className="etp-field etp-only">
    <label className="etp-label" htmlFor={id}>{label}</label>
    <button id={id} type="button" ref={trigger} className="etp-trigger" aria-expanded={open}
      aria-controls={open?id+"-clock":undefined} disabled={unavailable} onClick={()=>open?close():onOpen()}>
      <span className="etp-clock-icon" aria-hidden="true"/><span>{value||"Odaberi vrijeme"}</span><span className="etp-chevron" aria-hidden="true">{open?"▴":"▾"}</span>
    </button>
    {value&&!open&&<button type="button" className="etp-clear" disabled={unavailable} onClick={()=>onChange("")}>Obriši vrijeme</button>}
    {open&&<ClockPanel id={id} label={label} value={anchor} timeOnly onApply={date=>{onChange(clockText(date));close();}} onClose={close}/>}
  </div>;
}
