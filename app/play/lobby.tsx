import { useState } from "react";
import { MAX_PEOPLE, readCode } from "@/lib/net/protocol";
import type { Link } from "@/lib/net/link";
import type { door as theDoor } from "./door";
import { FanNotice } from "./hud";
import { typeClass } from "./type";
import "./play.css";
import "./lobby.css";

type Door = typeof theDoor;

export function Home({ door }: { door: Door }) {
  const [name, setName] = useState(door.name);
  const [code, setCode] = useState(door.code);
  /** Whether someone was sent here with a code. */
  const [invited] = useState(!!door.code);
  const named = name.trim();
  const wanted = readCode(code);
  return (
    <main className={`game deck ${typeClass}`}>
      <section className="home">
        <h1>Arknights <b>Tactics</b></h1>
        {door.problem ? <p className="problem" role="alert">{door.problem}</p> : null}
        <label className="field">
          <span>Name</span>
          <input value={name} maxLength={16} autoFocus={!name} autoComplete="nickname" spellCheck={false} onChange={(event) => setName(event.target.value)} />
        </label>
        <form
          className="join"
          onSubmit={(event) => {
            event.preventDefault();
            if (named && wanted) door.enter(wanted, named);
          }}
        >
          <label className="field">
            <span>Lobby code</span>
            <input
              className="code" value={code} maxLength={4} autoFocus={!!name} autoComplete="off" autoCapitalize="characters" spellCheck={false}
              onChange={(event) => setCode(event.target.value.toUpperCase())}
            />
          </label>
          <button className={invited ? "go" : "plain"} disabled={!named || !wanted}>Join</button>
        </form>
        <button className={invited ? "plain" : "go"} disabled={!named || door.opening} onClick={() => door.create(named)}>Create lobby</button>
      </section>
      <span className="doctor" aria-hidden="true" />
      <FanNotice />
    </main>
  );
}

export function LobbyScreen({ door, link, onReturn }: { door: Door; link: Link; onReturn: () => void }) {
  const { lobby, mirror } = link;
  if (!lobby)
    return (
      <main className={`game deck ${typeClass}`}>
        <section className="home">
          <p className="wait" role="status">{link.dropped ? "The match server cannot be reached. Trying again." : `Joining ${door.code}`}</p>
          <button className="plain" onClick={() => door.leave()}>Cancel</button>
        </section>
      </main>
    );
  const { people, you, host, playing } = lobby;
  const open = MAX_PEOPLE - people.length;
  const seated = playing && !!mirror && mirror.phase !== "over";
  return (
    <main className={`game deck ${typeClass}`}>
      <header className="lobby-code">
        <span>Lobby</span>
        <strong>{lobby.code}</strong>
        <CopyLink />
      </header>
      <ol className="crew" aria-label="Players">
        {Array.from({ length: MAX_PEOPLE }, (_, index) => {
          const person = people[index];
          return (
            <li key={index} data-you={index === you || undefined} data-away={(person && !person.here) || undefined} data-open={!person || undefined} aria-hidden={!person || undefined}>
              {person ? (
                <>
                  <span className="nameplate">{person.name}{index === host ? <em>Host</em> : null}{person.here ? null : <em>Away</em>}</span>
                  <span className="doctor" aria-hidden="true" />
                </>
              ) : null}
            </li>
          );
        })}
      </ol>
      <footer className="launch">
        <button className="plain" onClick={() => door.leave()}>Leave</button>
        <p role="status">
          {!link.live ? "Connection lost. Reconnecting."
            : seated ? "Your match is still going on."
            : playing ? "A match is on. You play in the next one."
            : open ? `${open} ${open === 1 ? "bot joins" : "bots join"} to make eight.` : "Everyone is here."}
        </p>
        {seated ? <button className="go" onClick={onReturn}>Return to match</button>
          : playing ? null
          : you === host ? <button className="go" disabled={!link.live} onClick={() => link.start()}>Start match</button>
          : <p className="starter">{people[host]?.name ?? "The host"} starts the match</p>}
      </footer>
    </main>
  );
}

function CopyLink() {
  const [copied, setCopied] = useState(false);
  return (
    <button
      className="plain"
      onClick={async () => {
        await navigator.clipboard.writeText(window.location.href);
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
      }}
    >
      {copied ? "Copied" : "Copy link"}
    </button>
  );
}
