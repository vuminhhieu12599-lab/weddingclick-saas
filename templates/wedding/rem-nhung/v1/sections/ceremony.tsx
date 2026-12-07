import type { ReactNode } from "react";

import { deriveCeremonyMonthGridV1 } from "../../../../../lib/invitation-rendering/ceremony-month-grid";
import {
  deriveEventDateTimePresentationV1,
  type EventDateTimePresentationV1,
} from "../../../../../lib/invitation-rendering/event-date-time-presentation";
import type { InvitationViewModel, ViewModelCeremonyCard } from "../../../../../lib/invitation-rendering/invitation-view-model-types";
import { REM_NHUNG_V1_COPY } from "../copy";
import styles from "../rem-nhung-v1.module.css";
import { Ornament } from "./decor";

const COPY = REM_NHUNG_V1_COPY;

function present(value: string | null): value is string {
  return value !== null && value.trim().length > 0;
}

type CalendarCell = { readonly kind: "blank"; readonly key: string } | { readonly kind: "day"; readonly key: string; readonly day: number; readonly marked: boolean };

/** Monday-first month cells from the shared month grid (the grid itself is Monday-first). */
function monthCells(ceremony: InvitationViewModel["ceremony"]): { month: number; year: number; cells: CalendarCell[] } {
  const grid = deriveCeremonyMonthGridV1({ ceremony });
  const firstInMonth = grid.cells.findIndex((cell) => cell.inCeremonyMonth);
  const blanks: CalendarCell[] = Array.from({ length: Math.max(0, firstInMonth) }, (_, index) => ({ kind: "blank", key: `b${String(index)}` }));
  const days: CalendarCell[] = grid.cells
    .filter((cell) => cell.inCeremonyMonth)
    .map((cell) => ({ kind: "day", key: `d${String(cell.day)}`, day: cell.day, marked: cell.isMarkedDay }));
  return { month: grid.month, year: grid.year, cells: [...blanks, ...days] };
}

function SubHeading({ children }: { children: ReactNode }) {
  return <p className={`${styles.sub} ${styles.reveal}`}>{children}</p>;
}

function Calendar({ ceremony }: { ceremony: InvitationViewModel["ceremony"] }) {
  const { month, year, cells } = monthCells(ceremony);
  return (
    <div className={`${styles.calendar} ${styles.reveal}`}>
      <p className={styles.calendarHead}>
        {COPY.calendar.monthPrefix} {month} · {year}
      </p>
      <div className={styles.calendarGrid} role="presentation">
        {COPY.calendar.weekdays.map((weekday) => (
          <span key={weekday} className={styles.calendarWeekday} aria-hidden="true">
            {weekday}
          </span>
        ))}
        {cells.map((cell) =>
          cell.kind === "blank" ? (
            <span key={cell.key} aria-hidden="true" />
          ) : cell.marked ? (
            <span key={cell.key} className={styles.calendarDay} data-ceremony-day="true">
              <span className={styles.srOnly}>{COPY.calendar.weddingDay} </span>
              {cell.day}
            </span>
          ) : (
            <span key={cell.key} className={styles.calendarDay} aria-hidden="true">
              {cell.day}
            </span>
          ),
        )}
      </div>
    </div>
  );
}

function ReceptionTicket({ card }: { card: ViewModelCeremonyCard }) {
  const { event } = card;
  const when = deriveEventDateTimePresentationV1(event);
  const label = COPY.families.labelBySide[card.side];
  return (
    <li className={`${styles.ticket} ${styles.reveal}`} data-side={card.side}>
      <p className={styles.ticketTitle}>
        {COPY.reception.titlePrefix} {card.title}
      </p>
      <p className={styles.ticketWhen}>
        {when.time} · {when.weekday}
      </p>
      <p className={styles.ticketDate}>
        {when.day}.{when.month}.{when.year}
      </p>
      <span className={styles.ticketRule} aria-hidden="true" />
      {present(event.venueName) ? <p className={styles.ticketVenue}>{event.venueName}</p> : null}
      {present(event.address) ? <p className={styles.ticketAddress}>{event.address}</p> : null}
      {event.mapUrl !== null ? (
        <a className={styles.outlineButton} href={event.mapUrl} target="_blank" rel="noopener noreferrer">
          {COPY.reception.mapLink}
          <span className={styles.srOnly}> · {label}</span>
        </a>
      ) : null}
    </li>
  );
}

interface CeremonyProps {
  ceremony: InvitationViewModel["ceremony"];
  ceremonyDate: EventDateTimePresentationV1;
  cards: readonly ViewModelCeremonyCard[];
  countdown: ReactNode;
}

/** "Ngày chung đôi": the big date block, the month calendar, the countdown and the reception tickets. */
export function Ceremony({ ceremony, ceremonyDate, cards, countdown }: CeremonyProps) {
  const lunar = ceremony.lunarDateDisplay;
  return (
    <section className={`${styles.act} ${styles.paper}`} aria-labelledby="rn-ceremony-heading">
      <div className={styles.reveal}>
        <h2 id="rn-ceremony-heading" className={styles.title}>
          {COPY.ceremony.heading}
        </h2>
        <Ornament className={styles.ornament} />
      </div>
      <div className={`${styles.when} ${styles.reveal}`}>
        <p className={styles.whenWeekday}>{ceremonyDate.weekday}</p>
        <p className={styles.whenRow}>
          <span className={styles.whenSide}>
            {COPY.ceremony.monthPrefix} {Number(ceremonyDate.month)}
          </span>
          <span className={styles.whenDay}>{ceremonyDate.day}</span>
          <span className={styles.whenSide}>
            {COPY.ceremony.yearPrefix} {ceremonyDate.year}
          </span>
        </p>
        <p className={styles.whenTime}>
          {COPY.ceremony.at} {ceremonyDate.time}
        </p>
      </div>
      {lunar !== null && lunar.trim().length > 0 ? (
        <p className={`${styles.lunar} ${styles.reveal}`}>
          {COPY.ceremony.lunarLabel} {lunar}
        </p>
      ) : null}
      <SubHeading>{COPY.calendar.heading}</SubHeading>
      <Calendar ceremony={ceremony} />
      {countdown}
      {cards.length > 0 ? (
        <>
          <SubHeading>{COPY.reception.heading}</SubHeading>
          <ol className={styles.tickets} aria-label={COPY.reception.heading}>
            {cards.map((card) => (
              <ReceptionTicket key={card.event.id} card={card} />
            ))}
          </ol>
        </>
      ) : null}
    </section>
  );
}
