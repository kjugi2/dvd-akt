import { useRef, useState } from "react";
import DatePicker from "react-datepicker";
import { format } from "date-fns";
import hr from "date-fns/locale/hr";
import "react-datepicker/dist/react-datepicker.css";
import "./EventDateTimePicker.css";
import { clockText, onCalendarDay, padTime, setClock, timeAnchor, validClockPart, stepClockPart, durationOffset, DURATION_SHORTCUTS } from "../pages/eventTimeUtils";

function ClockPart({id,label,value,setValue,max,autoFocus=false}){
  const valid=validClockPart(value,max);
  const step=delta=>setValue(prev=>stepClockPart(prev,max,delta));
  return <div className="etp-clock-part">
    <label htmlFor={id}>{label}</label>
    <div className="etp-stepper">
      <input id={id} autoFocus={autoFocus} type="text" inputMode="numeric" autoComplete="off" maxLength={2}
        role="spinbutton" aria-valuemin={0} aria-valuemax={max} aria-valuenow={valid?Number(value):undefined} aria-invalid={!valid}
        value={value} onChange={e=>{if(/^\d{0,2}$/.test(e.target.value))setValue(e.target.value);}}
        onFocus={e=>e.target.select()} onBlur={()=>{if(valid)setValue(padTime(Number(value)));}}
        onKeyDown={e=>{if(e.key==="ArrowUp"||e.key==="ArrowDown"){e.preventDefault();step(e.key==="ArrowUp"?1:-1);}}}/>
      <div className="etp-step-buttons">
        <button type="button" className="etp-step" aria-label={"Povećaj "+label.toLowerCase()} onClick={()=>step(1)}>▲</button>
        <button type="button" className="etp-step" aria-label={"Smanji "+label.toLowerCase()} onClick={()=>step(-1)}>▼</button>
      </div>
    </div>
  </div>;
}

function ClockPanel({ id, label, value, fallback, onApply, onClose, timeOnly = false, durationFrom }) {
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
        <ClockPart id={id+"-hour"} label="Sat" value={hour} setValue={setHour} max={23} autoFocus/>
        <span aria-hidden="true">:</span>
        <ClockPart id={id+"-minute"} label="Minuta" value={minute} setValue={setMinute} max={59}/>
      </div>
      {durationOffset(durationFrom,15)&&<div className="etp-shortcuts"><strong>Trajanje od početka</strong><div>{DURATION_SHORTCUTS.map(([minutes,label])=><button type="button" className="etp-now" key={minutes} onClick={()=>onApply(durationOffset(durationFrom,minutes))}>+ {label}</button>)}</div></div>}
      {!result && <p className="etp-error" role="alert">{!hourOk || !minuteOk ? "Unesi sat 00–23 i minutu 00–59." : "To vrijeme ne postoji na odabranom datumu."}</p>}
      <div className="etp-panel-actions">
        <button type="button" className="etp-cancel" onClick={onClose}>Odustani</button>
        <button type="button" className="etp-confirm" disabled={!result} onClick={() => result && onApply(result)}>Potvrdi vrijeme</button>
      </div>
    </div>
  );
}

export default function EventDateTimePicker({ id, label, value, onChange, fallback, minDate, open, onOpen, onClose, blocked, disabled, required = false, wide = false, durationFrom }) {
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
      {open && <ClockPanel id={id} label={label} value={value} fallback={fallback} durationFrom={durationFrom}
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
